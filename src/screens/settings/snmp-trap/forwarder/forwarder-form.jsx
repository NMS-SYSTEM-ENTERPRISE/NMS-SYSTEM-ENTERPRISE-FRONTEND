import { EnabledField } from '@/components/features/settings/shared/switch-off';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { saveTrapForwarderApi } from '@/networking/settings/snmp-trap-apis';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../styles.module.css';

export const FORWARDER_OFF_EFFECT =
  'Its destination gets no more traps. Traps that arrive meanwhile are not sent later. This NMS still stores them.';

const isPort = (value) => /^\d+$/.test(value) && value >= 1 && value <= 65535;
const isHost = (value) => /^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/.test(value);

/** forwarder: null for a new one */
export const ForwarderForm = ({ forwarder, profiles, onSaved, onClose }) => {
  const [form, setForm] = useState({
    name: forwarder?.name || '',
    trap_oids: forwarder?.trap_oids || [],
    host: forwarder?.host || '',
    port: String(forwarder?.port || 162),
    is_enabled: forwarder?.is_enabled ?? true,
  });
  const [isHostTouched, setIsHostTouched] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  // Received traps first; a chosen one that is no longer listed stays chosen
  const listed = new Set(profiles.map(({ trap_oid }) => trap_oid));
  const trapOptions = [
    ...[...profiles]
      .sort((a, b) => b.received_count - a.received_count || a.name.localeCompare(b.name))
      .map(({ trap_oid, name }) => ({ value: trap_oid, label: `${name} (${trap_oid})` })),
    ...form.trap_oids
      .filter((oid) => !listed.has(oid))
      .map((oid) => ({ value: oid, label: oid })),
  ];

  const host = form.host.trim();
  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const answer = await run('save', () =>
      saveTrapForwarderApi(forwarder?.id, {
        ...form,
        name: form.name.trim(),
        host,
        port: Number(form.port),
      })
    );
    if (!answer) return;
    showSuccess(answer.message);
    onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={forwarder ? 'Edit SNMP Trap Forwarder' : 'Create SNMP Trap Forwarder'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Second monitoring system"
            disabled={!!busy}
          />
        </FormField>
        <EnabledField
          effect={FORWARDER_OFF_EFFECT}
          checked={form.is_enabled}
          onChange={(is_enabled) => setForm((prev) => ({ ...prev, is_enabled }))}
          disabled={!!busy}
        />
        <FormField label="Destination IP/Host" required>
          <Input
            type="text"
            value={form.host}
            onChange={updateField('host')}
            onBlur={() => setIsHostTouched(true)}
            error={isHostTouched && !isHost(host) && 'An IPv4 address or a host name'}
            maxLength={255}
            placeholder="e.g. 192.168.1.20"
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Port" required>
          <Input
            type="text"
            value={form.port}
            onChange={updateField('port')}
            error={!isPort(form.port) && 'A number from 1 to 65535'}
            disabled={!!busy}
          />
        </FormField>
        <div className={localStyles.wide}>
          <FormField label="Traps" helpText="Empty: every trap is sent on.">
            <SelectComponent
              isMulti
              value={form.trap_oids}
              onChange={updateField('trap_oids')}
              options={trapOptions}
              placeholder="All traps"
              isDisabled={!!busy}
            />
          </FormField>
        </div>
      </div>
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !form.name.trim() || !isHost(host) || !isPort(form.port)}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
