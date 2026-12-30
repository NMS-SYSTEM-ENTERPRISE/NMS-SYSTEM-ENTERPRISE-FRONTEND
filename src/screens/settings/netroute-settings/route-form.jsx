import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createNetRouteApi,
  updateNetRouteApi,
} from '@/networking/settings/monitor/netroutes-apis';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

/** route: null for a new one */
const mapRouteToForm = (route) => ({
  name: route?.name || '',
  target: route?.target || '',
  interval_minutes: String(route?.interval_minutes || 5),
  max_hops: String(route?.max_hops || 30),
  failures_for_alert: String(route?.failures_for_alert || 3),
  is_enabled: route?.is_enabled ?? true,
});

const isNumberBetween = (value, lowest, highest) =>
  /^\d+$/.test(value) && Number(value) >= lowest && Number(value) <= highest;

// The server checks more, such as addresses that cannot be traced
const isTarget = (value) => /^[a-z0-9_][a-z0-9_.-]*$/i.test(value.trim());

const findErrors = (form) => ({
  name: !form.name.trim() && 'The name is required',
  target:
    !isTarget(form.target) &&
    'An IP address or host name, without http:// or a port',
  interval_minutes:
    !isNumberBetween(form.interval_minutes, 5, 1440) &&
    'A number from 5 to 1440',
  max_hops: !isNumberBetween(form.max_hops, 1, 30) && 'A number from 1 to 30',
  failures_for_alert:
    !isNumberBetween(form.failures_for_alert, 1, 10) &&
    'A number from 1 to 10',
});

/** Window to add or change a route */
export const RouteForm = ({ route, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapRouteToForm(route));
  const [touched, setTouched] = useState({});
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const routeId = route?.id;
  const errors = findErrors(form);
  const isValid = !Object.values(errors).some(Boolean);
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapRouteToForm(route));

  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    const payload = {
      name: form.name.trim(),
      target: form.target.trim(),
      interval_minutes: Number(form.interval_minutes),
      max_hops: Number(form.max_hops),
      failures_for_alert: Number(form.failures_for_alert),
      is_enabled: form.is_enabled,
    };
    const saved = await run('save', () =>
      routeId ? updateNetRouteApi(routeId, payload) : createNetRouteApi(payload)
    );
    if (!saved) return;
    showSuccess('NetRoute saved.');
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
      title={route ? 'Edit NetRoute' : 'Create NetRoute'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Route Name" required>
          {renderInput('name', {
            maxLength: 100,
            placeholder: 'e.g. Head office',
          })}
        </FormField>
        <FormField label="Destination IP/Host" required>
          {renderInput('target', {
            maxLength: 253,
            placeholder: 'e.g. 192.168.1.10',
          })}
        </FormField>
        <FormField label="Interval Time in Minutes" required>
          {renderInput('interval_minutes')}
        </FormField>
        <FormField
          label="Maximum Hops"
          required
          helpText="The check ends after so many devices on the way."
        >
          {renderInput('max_hops')}
        </FormField>
        <FormField
          label="Alert After"
          required
          helpText="So many checks in a row that do not reach the destination."
        >
          {renderInput('failures_for_alert')}
        </FormField>
        <FormField label="Enabled">
          <ToggleSwitch
            checked={form.is_enabled}
            onChange={(value) => updateField('is_enabled', value)}
            disabled={!!busy}
            showInlineLabel
          />
        </FormField>
      </div>
      <div className={localStyles.buttons}>
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Cancel
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={!!busy || !hasChanges || !isValid}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
