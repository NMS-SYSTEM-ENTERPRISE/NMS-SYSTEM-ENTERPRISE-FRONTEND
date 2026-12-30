import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createServiceCheckApi,
  getServiceCheckDevicesApi,
  testServiceCheckApi,
  updateServiceCheckApi,
} from '@/networking/settings/monitor/service-checks-apis';
import { formatTimesInText } from '@/utils/time';
import { useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import { CHECK_KINDS } from './check-kinds';
import localStyles from './styles.module.css';

const KIND_OPTIONS = Object.entries(CHECK_KINDS).map(([value, { label }]) => ({
  value,
  label,
}));
const INTERVALS = [
  { value: 60, label: 'Every minute' },
  { value: 300, label: 'Every 5 minutes' },
  { value: 900, label: 'Every 15 minutes' },
  { value: 1800, label: 'Every 30 minutes' },
  { value: 3600, label: 'Every hour' },
  { value: 21600, label: 'Every 6 hours' },
  { value: 86400, label: 'Every day' },
];

/** check: null for a new one */
const mapCheckToForm = (check) => ({
  name: check?.name || '',
  kind: check?.kind || 'ping',
  target: check?.target || '',
  port: String(check?.port || ''),
  path: check?.path || '/',
  expected_status: String(check?.expected_status || ''),
  dns_server: check?.dns_server || '',
  verify_certificate: check?.verify_certificate ?? true,
  warn_days: String(check?.warn_days || 30),
  device_id: check?.device_id || '',
  interval_seconds: check?.interval_seconds || 300,
  timeout_seconds: String(check?.timeout_seconds || 5),
  failures_for_alert: String(check?.failures_for_alert || 3),
  is_enabled: check?.is_enabled ?? true,
});

const isNumberBetween = (value, lowest, highest) =>
  /^\d+$/.test(value) && Number(value) >= lowest && Number(value) <= highest;

const isIpAddress = (value) =>
  value.includes(':')
    ? /^[0-9a-f:.]+$/i.test(value)
    : /^\d{1,3}(\.\d{1,3}){3}$/.test(value);

const isHost = (value) =>
  isIpAddress(value) || /^\w([\w-]*\w)?(\.\w([\w-]*\w)?)*\.?$/.test(value);

// The same rules as on the server, for the fields that the type needs
const findErrors = (form) => {
  const { fields } = CHECK_KINDS[form.kind];
  const target = form.target.trim();
  const isNameOnly = form.kind === 'dns';
  return {
    name: !form.name.trim() && 'The name is required',
    target:
      (!isHost(target) || (isNameOnly && isIpAddress(target))) &&
      (isNameOnly
        ? 'A name, such as portal.example.com'
        : 'A name or IP address, without https:// and path'),
    port:
      fields.includes('port') &&
      !isNumberBetween(form.port, 1, 65535) &&
      'A number from 1 to 65535',
    path:
      fields.includes('path') &&
      !/^\/[!-~]*$/.test(form.path.trim()) &&
      'It starts with / and has no spaces',
    expected_status:
      fields.includes('expected_status') &&
      form.expected_status !== '' &&
      !isNumberBetween(form.expected_status, 200, 599) &&
      'A number from 200 to 599, or empty',
    dns_server:
      fields.includes('dns_server') &&
      !isIpAddress(form.dns_server.trim()) &&
      'An IP address, such as 192.168.1.10',
    warn_days:
      fields.includes('warn_days') &&
      !isNumberBetween(form.warn_days, 1, 365) &&
      'A number from 1 to 365',
    timeout_seconds:
      form.kind !== 'ping' &&
      !isNumberBetween(form.timeout_seconds, 1, 10) &&
      'A number from 1 to 10',
    failures_for_alert:
      !isNumberBetween(form.failures_for_alert, 1, 10) &&
      'A number from 1 to 10',
  };
};

/** What the test needs; the server ignores the fields of the other types */
const mapFormToTest = (form) => {
  const { fields } = CHECK_KINDS[form.kind];
  const pick = (key, value) => (fields.includes(key) ? value : null);
  return {
    kind: form.kind,
    target: form.target.trim(),
    port: pick('port', Number(form.port)),
    path: pick('path', form.path.trim()),
    expected_status: pick(
      'expected_status',
      form.expected_status ? Number(form.expected_status) : null
    ),
    dns_server: pick('dns_server', form.dns_server.trim()),
    warn_days: pick('warn_days', Number(form.warn_days)),
    verify_certificate: form.verify_certificate,
    timeout_seconds: form.kind === 'ping' ? 5 : Number(form.timeout_seconds),
  };
};

/** Window to add or change a service check */
export const CheckForm = ({ check, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapCheckToForm(check));
  const [devices, setDevices] = useState([]);
  const [touched, setTouched] = useState({});
  const { busy, run } = useRequest(); // busy: 'save' or 'test'
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    getServiceCheckDevicesApi()
      .then(({ data }) => setDevices(data))
      .catch((error) =>
        showError(error?.detail || 'The list of devices could not be loaded.')
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkId = check?.id;
  const { fields } = CHECK_KINDS[form.kind];
  const errors = findErrors(form);
  const isValid = !Object.values(errors).some(Boolean);
  const canTest = !Object.entries(errors).some(
    ([key, error]) => error && !['name', 'failures_for_alert'].includes(key)
  );
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapCheckToForm(check));

  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleKindChange = (kind) =>
    setForm((prev) => ({
      ...prev,
      kind,
      // A port typed by hand stays
      port:
        prev.port === (CHECK_KINDS[prev.kind].defaultPort || '')
          ? CHECK_KINDS[kind].defaultPort || ''
          : prev.port,
    }));

  const handleDeviceChange = (id) => {
    const device = devices.find((item) => item.id === id);
    setForm((prev) => ({
      ...prev,
      device_id: id,
      target:
        prev.target || prev.kind === 'dns'
          ? prev.target
          : device?.ip_address || '',
    }));
  };

  const handleTest = async () => {
    const result = await run('test', () =>
      testServiceCheckApi(mapFormToTest(form))
    );
    if (!result) return;
    const time =
      result.response_ms === null ? '' : ` (${result.response_ms} ms)`;
    showSuccess(`${formatTimesInText(result.message)}${time}`);
  };

  const handleSave = async () => {
    const payload = {
      ...mapFormToTest(form),
      name: form.name.trim(),
      device_id: form.device_id || null,
      interval_seconds: form.interval_seconds,
      failures_for_alert: Number(form.failures_for_alert),
      is_enabled: form.is_enabled,
    };
    const saved = await run('save', () =>
      checkId
        ? updateServiceCheckApi(checkId, payload)
        : createServiceCheckApi(payload)
    );
    if (!saved) return;
    showSuccess('Service check saved.');
    onSaved();
  };

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => setTouched((prev) => ({ ...prev, [key]: true }))}
      error={touched[key] && errors[key]}
      disabled={!!busy}
      {...props}
    />
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={check ? 'Edit Service Check' : 'Add Service Check'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          {renderInput('name', {
            maxLength: 100,
            placeholder: 'e.g. Office portal',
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
        <FormField label="Type" required>
          <SelectComponent
            value={form.kind}
            onChange={(e) => handleKindChange(e.target.value)}
            options={KIND_OPTIONS}
            isSearchable={false}
            isClearable={false}
            isDisabled={!!busy}
          />
        </FormField>
        <FormField
          label="Host"
          helpText="The device it belongs to. Users who may see the device see the alerts too."
        >
          <SelectComponent
            value={form.device_id}
            onChange={(e) => handleDeviceChange(e.target.value)}
            options={devices.map(({ id, name, ip_address }) => ({
              value: id,
              label: name === ip_address ? name : `${name} (${ip_address})`,
            }))}
            placeholder="No device"
            isDisabled={!!busy}
          />
        </FormField>
        <FormField
          label={form.kind === 'dns' ? 'Name to look up' : 'Target'}
          required
        >
          {renderInput('target', {
            maxLength: 253,
            placeholder:
              form.kind === 'dns'
                ? 'e.g. portal.example.com'
                : 'Name or IP address',
          })}
        </FormField>
        {fields.includes('dns_server') && (
          <FormField label="DNS Server" required>
            {renderInput('dns_server', { placeholder: 'e.g. 192.168.1.10' })}
          </FormField>
        )}
        {fields.includes('port') && (
          <FormField label="Port" required>
            {renderInput('port')}
          </FormField>
        )}
        {fields.includes('path') && (
          <FormField label="Path" required>
            {renderInput('path', { maxLength: 500 })}
          </FormField>
        )}
        {fields.includes('expected_status') && (
          <FormField
            label="Expected Status"
            helpText="Empty: every status from 200 to 399 is good."
          >
            {renderInput('expected_status', { placeholder: 'e.g. 200' })}
          </FormField>
        )}
        {fields.includes('warn_days') && (
          <FormField label="Warn before the end (days)" required>
            {renderInput('warn_days')}
          </FormField>
        )}
        {fields.includes('verify_certificate') && (
          <FormField
            label="Verify the certificate"
            helpText="Switch it off for a certificate that the device or your company issued itself."
          >
            <ToggleSwitch
              checked={form.verify_certificate}
              onChange={(value) => updateField('verify_certificate', value)}
              disabled={!!busy}
              showInlineLabel
            />
          </FormField>
        )}
        <FormField label="Interval" required>
          <SelectComponent
            value={form.interval_seconds}
            onChange={(e) => updateField('interval_seconds', e.target.value)}
            options={INTERVALS}
            isSearchable={false}
            isClearable={false}
            isDisabled={!!busy}
          />
        </FormField>
        {form.kind !== 'ping' && (
          <FormField label="Timeout in Seconds" required>
            {renderInput('timeout_seconds')}
          </FormField>
        )}
        <FormField label="Failures in a row for an alert" required>
          {renderInput('failures_for_alert')}
        </FormField>
      </div>

      <div className={localStyles.buttons}>
        <Button
          variant="secondary"
          className={localStyles.testButton}
          onClick={handleTest}
          disabled={!!busy || !canTest}
        >
          {busy === 'test' ? 'Testing…' : 'Test'}
        </Button>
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
