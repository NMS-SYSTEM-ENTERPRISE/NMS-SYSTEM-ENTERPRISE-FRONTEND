import { EnabledField } from '@/components/features/settings/shared/switch-off';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { saveLogForwarderApi } from '@/networking/settings/log-setting-apis';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';
import { LEVEL_OPTIONS } from '../severity-levels';

export const FORWARDER_OFF_EFFECT =
  'Its destination gets no more log messages. Messages that arrive meanwhile are not sent later. This NMS still stores them.';

const isPort = (value) => /^\d+$/.test(value) && value >= 1 && value <= 65535;
const isHost = (value) => /^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/.test(value);

/** forwarder: null for a new one */
export const ForwarderForm = ({ forwarder, onSaved, onClose }) => {
  const [form, setForm] = useState({
    name: forwarder?.name || '',
    host: forwarder?.host || '',
    port: String(forwarder?.port || 514),
    lowest_severity: forwarder?.lowest_severity || 'debug',
    is_enabled: forwarder?.is_enabled ?? true,
  });
  const [isHostTouched, setIsHostTouched] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const host = form.host.trim();
  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const answer = await run('save', () =>
      saveLogForwarderApi(forwarder?.id, {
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
      title={forwarder ? 'Edit Log Forwarder' : 'Create Log Forwarder'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Security log server"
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
        <FormField label="UDP Port" required>
          <Input
            type="text"
            value={form.port}
            onChange={updateField('port')}
            error={!isPort(form.port) && 'A number from 1 to 65535'}
            disabled={!!busy}
          />
        </FormField>
        <FormField label="Send" required>
          <SelectComponent
            value={form.lowest_severity}
            onChange={updateField('lowest_severity')}
            options={LEVEL_OPTIONS}
            isClearable={false}
            isSearchable={false}
            isDisabled={!!busy}
          />
        </FormField>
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
