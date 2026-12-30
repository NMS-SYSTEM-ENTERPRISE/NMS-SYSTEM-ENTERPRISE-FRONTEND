import { EnabledField } from '@/components/features/settings/shared/switch-off';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { saveWebhookApi } from '@/networking/settings/integration-apis';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from '../snmp-trap/styles.module.css';

export const WEBHOOK_OFF_EFFECT =
  'The other system gets no more alerts. Alerts that open meanwhile are not sent later. This NMS still shows them.';

export const FORMAT_OPTIONS = [
  { value: 'json', label: 'JSON (any system)' },
  { value: 'teams', label: 'Microsoft Teams' },
  { value: 'slack', label: 'Slack' },
];
export const SEVERITY_OPTIONS = [
  { value: 'warning', label: 'Every alert' },
  { value: 'major', label: 'Major or worse' },
  { value: 'critical', label: 'Critical and down only' },
];
const FORMAT_HELP = {
  json: 'The address of the other system that receives the alerts.',
  teams: 'From Teams: Workflows, "When a Teams webhook request is received".',
  slack: 'From Slack: Incoming Webhooks of your Slack app.',
};

const isUrl = (value) => /^https?:\/\/[^\s/?#]+\S*$/i.test(value);

/** webhook: null for a new one */
export const WebhookForm = ({ webhook, onSaved, onClose }) => {
  const [form, setForm] = useState({
    name: webhook?.name || '',
    secret_url: '',
    format: webhook?.format || 'json',
    lowest_severity: webhook?.lowest_severity || 'major',
    use_proxy_server: webhook?.use_proxy_server ?? false,
    is_enabled: webhook?.is_enabled ?? true,
  });
  const [isUrlTouched, setIsUrlTouched] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const url = form.secret_url.trim();
  const isUrlValid = url ? isUrl(url) : !!webhook?.address;
  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const answer = await run('save', () =>
      saveWebhookApi(webhook?.id, {
        ...form,
        name: form.name.trim(),
        secret_url: url,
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
      title={webhook ? 'Edit Webhook' : 'Create Webhook'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          <Input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            maxLength={100}
            placeholder="e.g. Network team channel"
            disabled={!!busy}
          />
        </FormField>
        <EnabledField
          effect={WEBHOOK_OFF_EFFECT}
          checked={form.is_enabled}
          onChange={(is_enabled) => setForm((prev) => ({ ...prev, is_enabled }))}
          disabled={!!busy}
        />
        <FormField label="Send to" required>
          <SelectComponent
            value={form.format}
            onChange={updateField('format')}
            options={FORMAT_OPTIONS}
            isClearable={false}
            isSearchable={false}
            isDisabled={!!busy}
          />
        </FormField>
        <FormField label="Alerts" required>
          <SelectComponent
            value={form.lowest_severity}
            onChange={updateField('lowest_severity')}
            options={SEVERITY_OPTIONS}
            isClearable={false}
            isSearchable={false}
            isDisabled={!!busy}
          />
        </FormField>
        <div className={localStyles.wide}>
          <FormField
            label="Address (URL)"
            required
            helpText={
              webhook?.address
                ? `Saved: ${webhook.address} Leave it empty to keep it.`
                : FORMAT_HELP[form.format]
            }
          >
            <Input
              type="text"
              value={form.secret_url}
              onChange={updateField('secret_url')}
              onBlur={() => setIsUrlTouched(true)}
              error={
                isUrlTouched &&
                !isUrlValid &&
                'An address that starts with http:// or https://'
              }
              maxLength={2000}
              placeholder="https://"
              autoComplete="off"
              disabled={!!busy}
            />
          </FormField>
        </div>
        <div className={localStyles.wide}>
          <FormField
            label="Use Proxy Server"
            helpText="With the proxy of Settings > Proxy Server, while that is on."
          >
            <ToggleSwitch
              checked={form.use_proxy_server}
              onChange={(use_proxy_server) =>
                setForm((prev) => ({ ...prev, use_proxy_server }))
              }
              disabled={!!busy}
              showInlineLabel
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
          disabled={!!busy || !form.name.trim() || !isUrlValid}
        >
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
