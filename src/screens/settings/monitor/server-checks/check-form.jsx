import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createServerCheckApi,
  getCheckServersApi,
  getCheckTargetsApi,
  testServerCheckApi,
  updateServerCheckApi,
} from '@/networking/settings/monitor/server-checks-apis';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import {
  CHECK_BADGES,
  KIND_LABELS,
  LIMIT_FIELDS,
  mapCheckToBody,
} from './check-values';
import localStyles from './styles.module.css';

/** check: null for a new one */
const mapCheckToForm = (check, kind) => ({
  device_id: check?.device_id ?? null,
  kind: check?.kind || kind,
  target: check?.target || '',
  min_count: String(check?.min_count || 1),
  max_size_mb: String(check?.max_size_mb || ''),
  max_entries: String(check?.max_entries || ''),
  max_age_minutes: String(check?.max_age_minutes || ''),
  alert_on_change: check?.alert_on_change ?? false,
  is_enabled: check?.is_enabled ?? true,
});

const findLimitError = (value, { min = 1, max, isRequired }) => {
  if (!value && !isRequired) return '';
  const isValid =
    /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;
  return isValid ? '' : `A number from ${min} to ${max}`;
};

/** Window to add or change what is watched */
export const CheckForm = ({
  check,
  kinds,
  itemType,
  targetLabel,
  note,
  onSaved,
  onClose,
}) => {
  const [form, setForm] = useState(() => mapCheckToForm(check, kinds[0]));
  const [servers, setServers] = useState(null);
  const [targets, setTargets] = useState(null); // { deviceId, items, error }
  const [loadError, setLoadError] = useState('');
  const [result, setResult] = useState(null); // of the test
  const { busy, run } = useRequest(); // busy: 'save' or 'test'
  const { showSuccess } = useToast();

  const checkId = check?.id;
  const { device_id: deviceId, kind } = form;
  const isPath = kind === 'file' || kind === 'directory';

  useEffect(() => {
    getCheckServersApi()
      .then(({ data }) => {
        const readable = data.servers.filter((server) =>
          server.kinds.includes(kinds[0])
        );
        setServers(readable);
        // The NMS server comes first
        setForm((prev) => ({
          ...prev,
          device_id: prev.device_id ?? readable[0]?.id ?? null,
        }));
      })
      .catch((error) =>
        setLoadError(error?.detail || error?.message || 'Please try again.')
      );
  }, [kinds]);

  useEffect(() => {
    if (!deviceId || isPath) return undefined;
    let isOld = false;
    const show = (items, error) => {
      if (!isOld) setTargets({ deviceId, items, error });
    };
    getCheckTargetsApi(deviceId, kind)
      .then(({ data }) => show(data.items, data.error))
      .catch((error) =>
        show([], error?.detail || error?.message || 'The list was not loaded.')
      );
    return () => {
      isOld = true;
    };
  }, [deviceId, kind, isPath]);

  const shownTargets = targets?.deviceId === deviceId ? targets : null;
  const targetOptions = (shownTargets?.items || []).map(({ name, note }) => ({
    value: name,
    label: name,
    subLabel: note,
  }));
  if (form.target && !targetOptions.some(({ value }) => value === form.target))
    targetOptions.unshift({ value: form.target, label: form.target });

  const limitFields = LIMIT_FIELDS[kind];
  const isAgeAndChange = form.alert_on_change && !!form.max_age_minutes;
  const isValid =
    !!deviceId &&
    !!form.target.trim() &&
    !isAgeAndChange &&
    limitFields.every((field) => !findLimitError(form[field.key], field));
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapCheckToForm(check, kinds[0]));

  const updateField = (key, value) => {
    setResult(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // The limits of a file do not fit a directory
  const handleKindChange = (value) => {
    setResult(null);
    setForm((prev) => ({
      ...prev,
      kind: value,
      max_size_mb: '',
      max_entries: '',
    }));
  };

  const handleTest = async () => {
    setResult(null);
    const answer = await run('test', () =>
      testServerCheckApi(mapCheckToBody(form))
    );
    if (answer) setResult(answer);
  };

  const handleSave = async () => {
    const body = mapCheckToBody(form);
    const answer = await run('save', () =>
      checkId ? updateServerCheckApi(checkId, body) : createServerCheckApi(body)
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${check ? 'Edit' : 'Add'} ${itemType}`}
      className={localStyles.form}
    >
      {loadError && <p className={localStyles.error}>{loadError}</p>}
      <div className={styles.formGrid}>
        <FormField label="Device" required helpText={note}>
          <SelectComponent
            value={deviceId}
            onChange={(e) => updateField('device_id', e.target.value)}
            options={(servers || []).map(({ id, name, ip_address }) => ({
              value: id,
              label: name,
              subLabel: ip_address,
            }))}
            isClearable={false}
            isDisabled={!!busy}
            isLoading={!servers && !loadError}
            noOptionsMessage={() => 'No server can be read'}
          />
        </FormField>
        <FormField label="Enabled">
          <ToggleSwitch
            checked={form.is_enabled}
            onChange={(value) => updateField('is_enabled', value)}
            disabled={!!busy}
            showInlineLabel
          />
        </FormField>

        {kinds.length > 1 && (
          <FormField label="Type" required>
            <SelectComponent
              value={kind}
              onChange={(e) => handleKindChange(e.target.value)}
              options={kinds.map((value) => ({
                value,
                label: KIND_LABELS[value],
              }))}
              isSearchable={false}
              isClearable={false}
              isDisabled={!!busy}
            />
          </FormField>
        )}
        <FormField
          label={targetLabel}
          required
          helpText={
            isPath ? undefined : 'Choose one of the list, or type its name.'
          }
        >
          {isPath ? (
            <Input
              type="text"
              value={form.target}
              onChange={(e) => updateField('target', e.target.value)}
              maxLength={200}
              placeholder={
                kind === 'file' ? 'e.g. /var/log/syslog' : 'e.g. /var/log'
              }
              disabled={!!busy}
            />
          ) : (
            <SelectComponent
              isCreatable
              formatCreateLabel={(value) => `Use "${value}"`}
              value={form.target}
              onChange={(e) => updateField('target', e.target.value)}
              options={targetOptions}
              isClearable={false}
              isDisabled={!!busy}
              isLoading={!!deviceId && !shownTargets}
              error={shownTargets?.error}
            />
          )}
        </FormField>

        {limitFields.map((field) => (
          <FormField
            key={field.key}
            label={field.label}
            required={field.isRequired}
          >
            <Input
              type="text"
              inputMode="numeric"
              value={form[field.key]}
              onChange={(e) => updateField(field.key, e.target.value.trim())}
              error={findLimitError(form[field.key], field)}
              placeholder="No limit"
              disabled={!!busy}
            />
          </FormField>
        ))}
        {kind !== 'process' && (
          <FormField
            label={
              kind === 'service' ? 'Warn when it restarts' : 'Warn when it changes'
            }
            helpText="The warning stays for one hour."
          >
            <ToggleSwitch
              checked={form.alert_on_change}
              onChange={(value) => updateField('alert_on_change', value)}
              disabled={!!busy}
              showInlineLabel
            />
          </FormField>
        )}
      </div>
      {isAgeAndChange && (
        <p className={localStyles.error}>
          Choose one: a warning when it changes, or when it does not change.
        </p>
      )}

      {result && (
        <p className={localStyles.result}>
          <Badge variant={CHECK_BADGES[result.status].variant}>
            {CHECK_BADGES[result.status].label}
          </Badge>
          {result.message}
        </p>
      )}

      <div className={localStyles.buttons}>
        <Button
          variant="secondary"
          onClick={handleTest}
          disabled={!!busy || !isValid}
        >
          {busy === 'test' ? 'Testing…' : 'Test'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !isValid || !hasChanges}
        >
          {busy === 'save' ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
