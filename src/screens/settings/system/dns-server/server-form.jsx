import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createDnsServerApi,
  testDnsServerApi,
  updateDnsServerApi,
} from '@/networking/settings/system/dns-server/dns-server-apis';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

/** server: null for a new one */
const mapServerToForm = (server) => ({
  name: server?.name || '',
  description: server?.description || '',
  ip_address: server?.ip_address || '',
  port: String(server?.port || 53),
  timeout_seconds: String(server?.timeout_seconds || 2),
  is_enabled: server?.is_enabled ?? true,
});

const isIpAddress = (value) => {
  const ip = value.trim();
  if (ip.includes(':')) return /^[0-9a-f:.]+$/i.test(ip);
  const parts = ip.split('.');
  return (
    parts.length === 4 &&
    parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) < 256)
  );
};

const isNumberBetween = (value, lowest, highest) =>
  /^\d+$/.test(value) && Number(value) >= lowest && Number(value) <= highest;

// The same rules as on the server
const findErrors = (form) => ({
  name: !form.name.trim() && 'The name is required',
  ip_address:
    !isIpAddress(form.ip_address) && 'An IP address, such as 192.168.1.10',
  port: !isNumberBetween(form.port, 1, 65535) && 'A number from 1 to 65535',
  timeout_seconds:
    !isNumberBetween(form.timeout_seconds, 1, 10) && 'A number from 1 to 10',
});

/** Window to add or change a DNS server */
export const ServerForm = ({ server, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapServerToForm(server));
  const [testAddress, setTestAddress] = useState('');
  const [touched, setTouched] = useState({});
  const { busy, run } = useRequest(); // busy: 'save' or 'test'
  const { showSuccess } = useToast();

  const serverId = server?.id;
  const errors = findErrors(form);
  const isValid = !Object.values(errors).some(Boolean);
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapServerToForm(server));
  const canTest =
    isIpAddress(testAddress) &&
    !errors.ip_address &&
    !errors.port &&
    !errors.timeout_seconds;

  const touch = (key) => setTouched((prev) => ({ ...prev, [key]: true }));
  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const connection = {
    ip_address: form.ip_address.trim(),
    port: Number(form.port),
    timeout_seconds: Number(form.timeout_seconds),
  };

  const handleTest = async () => {
    const result = await run('test', () =>
      testDnsServerApi({ ...connection, address: testAddress.trim() })
    );
    if (result) showSuccess(result.message);
  };

  const handleSave = async () => {
    const payload = {
      ...connection,
      name: form.name.trim(),
      description: form.description.trim() || null,
      is_enabled: form.is_enabled,
    };
    const saved = await run('save', () =>
      serverId
        ? updateDnsServerApi(serverId, payload)
        : createDnsServerApi(payload)
    );
    if (!saved) return;
    showSuccess('DNS server saved.');
    onSaved();
  };

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => touch(key)}
      error={touched[key] && errors[key]}
      disabled={!!busy}
      {...props}
    />
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={server ? 'Edit DNS Server' : 'Add DNS Server'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          {renderInput('name', {
            maxLength: 100,
            placeholder: 'e.g. Office DNS',
          })}
        </FormField>
        <FormField label="Enabled">
          <ToggleSwitch
            checked={form.is_enabled}
            onChange={(value) => updateField('is_enabled', value)}
            disabled={!!busy}
            showInlineLabel
          />
        </FormField>
        <FormField label="IP Address" required>
          {renderInput('ip_address', { placeholder: 'e.g. 192.168.1.10' })}
        </FormField>
        <FormField label="Port" required>
          {renderInput('port')}
        </FormField>
        <FormField label="Timeout in Seconds" required>
          {renderInput('timeout_seconds')}
        </FormField>
        <FormField label="Description">
          {renderInput('description', { maxLength: 300 })}
        </FormField>
      </div>

      <div className={localStyles.test}>
        <FormField
          label="Test with this address"
          className={localStyles.testField}
        >
          <Input
            type="text"
            value={testAddress}
            onChange={(e) => setTestAddress(e.target.value)}
            onBlur={() => touch('test')}
            error={
              touched.test &&
              testAddress &&
              !isIpAddress(testAddress) &&
              'An IP address'
            }
            placeholder="IP address of a computer or server"
            disabled={!!busy}
          />
        </FormField>
        <Button
          variant="secondary"
          onClick={handleTest}
          disabled={!!busy || !canTest}
        >
          {busy === 'test' ? 'Testing…' : 'Test'}
        </Button>
      </div>

      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !hasChanges || !isValid}
        >
          {busy === 'save' ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
