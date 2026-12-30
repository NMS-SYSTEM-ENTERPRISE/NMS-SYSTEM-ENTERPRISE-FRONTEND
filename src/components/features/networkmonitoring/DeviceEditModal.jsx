'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { getDeviceSettings, updateDeviceSettings } from '@/networking/network-monitoring/network-monitoring-apis';
import { isValidTag, TAG_RULE_TEXT } from '@/utils/constants/device-tags';

const getErrorText = (err) => {
  const detail = err?.detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ');
  return detail || err?.message || 'Request failed';
};

const formatInterval = (seconds) => {
  const s = Number(seconds);
  if (!s) return '';
  if (s % 3600 === 0) return `every ${s / 3600} h`;
  if (s % 60 === 0) return `every ${s / 60} min`;
  return `every ${s} s`;
};

/**
 * Edit one monitored device: name, type, group, tags, custom fields and (SNMP devices) polling interval.
 * Values and choices come from GET /network-monitoring/devices/{ip}/settings; only changed
 * fields are sent. Rediscovery keeps what is set here.
 */
export const DeviceEditModal = ({ deviceIp, isOpen, onClose, onSaved }) => {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({});
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !deviceIp) return;
    let active = true;
    setSettings(null);
    setLoadError('');
    getDeviceSettings(deviceIp)
      .then((data) => {
        if (!active) return;
        setSettings(data);
        setForm({
          display_name: data.display_name || '',
          device_type: data.device_type || '',
          device_group: data.device_group || '',
          tags: data.tags,
          custom_values: Object.fromEntries(data.custom_fields.map(({ id, value }) => [id, value])),
          polling_interval: data.polling_interval ?? '',
        });
      })
      .catch((err) => active && setLoadError(getErrorText(err)));
    return () => {
      active = false;
    };
  }, [isOpen, deviceIp]);

  const handleChange = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e?.target ? e.target.value : e }));

  const limits = settings?.options?.polling_interval;
  const interval = form.polling_interval === '' ? null : Number(form.polling_interval);
  const intervalError =
    settings?.snmp && limits && (interval === null || !Number.isInteger(interval) || interval < limits.min || interval > limits.max)
      ? `${limits.min} to ${limits.max} seconds`
      : '';
  const tagError = form.tags?.every(isValidTag) === false ? TAG_RULE_TEXT : '';

  // Only what differs from the stored values
  const changes = {};
  if (settings) {
    if (form.display_name.trim() !== (settings.display_name || '')) changes.display_name = form.display_name.trim();
    if (form.device_type && form.device_type !== (settings.device_type || '')) changes.device_type = form.device_type;
    if (form.device_group.trim() !== (settings.device_group || '')) changes.device_group = form.device_group.trim();
    if (JSON.stringify(form.tags) !== JSON.stringify(settings.tags)) changes.tags = form.tags;
    const customValues = settings.custom_fields
      .filter(({ id, value }) => form.custom_values[id].trim() !== value)
      .map(({ id }) => [id, form.custom_values[id].trim()]);
    if (customValues.length > 0) changes.custom_values = Object.fromEntries(customValues);
    if (settings.snmp && interval !== null && interval !== settings.polling_interval) changes.polling_interval = interval;
  }
  const hasChanges = Object.keys(changes).length > 0;

  const handleSave = async () => {
    if (!hasChanges || intervalError || tagError) return;
    setIsSaving(true);
    try {
      await updateDeviceSettings(deviceIp, changes);
      toast.success(`Device ${deviceIp} updated`);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(`Not saved: ${getErrorText(err)}`);
    } finally {
      setIsSaving(false);
    }
  };

  const typeOptions = (settings?.options?.device_types || []).map((t) => ({ value: t, label: t }));
  const groupOptions = (settings?.options?.device_groups || []).map((g) => ({ value: g, label: g }));
  if (form.device_group && !groupOptions.some((o) => o.value === form.device_group)) {
    groupOptions.unshift({ value: form.device_group, label: form.device_group });
  }

  const tagOptions = [...new Set([...(form.tags || []), ...(settings?.options?.tags || [])])].map((t) => ({ value: t, label: t }));

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Edit device ${deviceIp || ''}`}>
      {loadError ? (
        <p style={{ color: 'var(--color-danger)' }}>Could not load the device: {loadError}</p>
      ) : !settings ? (
        <p style={{ color: 'var(--color-text-secondary)' }}>Loading…</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--padding-lg, 16px)' }}>
          <FormField label="Name" helpText={`Empty: shown as ${settings.hostname || settings.ip_address}`}>
            <Input value={form.display_name} onChange={handleChange('display_name')} maxLength={255}
              placeholder={settings.hostname || settings.ip_address} />
          </FormField>

          <FormField label="Type" helpText="Decides the monitoring tab (Network, CCTV, UPS, Server & Apps)">
            <SelectComponent options={typeOptions} value={form.device_type} onChange={handleChange('device_type')}
              isClearable={false} placeholder="Select a type" />
          </FormField>

          <FormField label="Group" helpText="Pick a group or type a new name; empty: Ungrouped">
            <SelectComponent options={groupOptions} value={form.device_group} onChange={handleChange('device_group')}
              isCreatable placeholder="Ungrouped" />
          </FormField>

          <FormField label="Tags" helpText={settings.rule_tags.length
            ? `From the rules in Settings: ${settings.rule_tags.join(', ')}` : 'Pick a tag or type a new one'}>
            <SelectComponent options={tagOptions} value={form.tags} onChange={handleChange('tags')}
              isMulti isCreatable placeholder="No tags" error={tagError} />
          </FormField>

          {settings.custom_fields.map(({ id, name, description }) => (
            <FormField key={id} label={name} helpText={description}>
              <Input value={form.custom_values[id]} maxLength={255} onChange={(e) =>
                handleChange('custom_values')({ ...form.custom_values, [id]: e.target.value })} />
            </FormField>
          ))}

          {settings.snmp ? (
            <FormField label="SNMP polling interval (seconds)"
              helpText={intervalError ? undefined : `${formatInterval(interval)} · default ${limits.default} s`}>
              <Input type="number" min={limits.min} max={limits.max} step={1} value={form.polling_interval}
                onChange={handleChange('polling_interval')} error={intervalError} />
            </FormField>
          ) : (
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '13px', margin: 0 }}>
              This device is monitored by ping only (no SNMP), so it has no polling interval.
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>Cancel</Button>
            <Button onClick={handleSave} disabled={!hasChanges || !!intervalError || !!tagError || isSaving}>
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
