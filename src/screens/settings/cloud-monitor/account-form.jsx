import { EnabledField } from '@/components/features/settings/shared/switch-off';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createCloudAccountApi,
  getCloudRegionsApi,
  testCloudAccountApi,
  updateCloudAccountApi,
} from '@/networking/settings/monitor/cloud-accounts-apis';
import { useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const PROVIDERS = [{ value: 'aws', label: 'Amazon Web Services (AWS)' }];
const INTERVALS = [
  { value: 300, label: 'Every 5 minutes' },
  { value: 900, label: 'Every 15 minutes' },
  { value: 1800, label: 'Every 30 minutes' },
  { value: 3600, label: 'Every hour' },
];

/** account: null for a new one */
const mapAccountToForm = (account) => ({
  name: account?.name || '',
  provider: account?.provider || 'aws',
  access_key_id: account?.access_key_id || '',
  secret_key: '',
  regions: account?.regions || [],
  interval_seconds: account?.interval_seconds || 300,
  is_enabled: account?.is_enabled ?? true,
});

/** Window to add or change a cloud account */
export const AccountForm = ({ account, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapAccountToForm(account));
  const [regions, setRegions] = useState([]);
  const [touched, setTouched] = useState({});
  const { busy, run } = useRequest(); // busy: 'save' or 'test'
  const { showSuccess, showInfo, showError } = useToast();

  useEffect(() => {
    getCloudRegionsApi()
      .then(({ data }) => setRegions(data))
      .catch((error) =>
        showError(error?.detail || 'The list of regions could not be loaded.')
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accountId = account?.id;
  const accessKeyId = form.access_key_id.trim();
  // The stored secret belongs to its access key only
  const hasSavedSecret = !!account && account.access_key_id === accessKeyId;
  const errors = {
    name: !form.name.trim() && 'The name is required',
    access_key_id:
      !/^[A-Z0-9]{16,128}$/.test(accessKeyId) &&
      'Capital letters and digits, such as AKIAIOSFODNN7EXAMPLE',
    secret_key:
      !form.secret_key.trim() &&
      !hasSavedSecret &&
      'The secret access key is required',
    regions: !form.regions.length && 'Choose at least one region',
  };
  const isValid = !Object.values(errors).some(Boolean);
  const canTest = !errors.access_key_id && !errors.secret_key && !errors.regions;
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapAccountToForm(account));

  const updateField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const login = {
    provider: form.provider,
    access_key_id: accessKeyId,
    secret_key: form.secret_key.trim(),
    regions: form.regions,
  };

  const handleTest = async () => {
    const result = await run('test', () =>
      testCloudAccountApi({ ...login, cloud_account_id: accountId ?? null })
    );
    if (!result) return;
    const found = `AWS account ${result.account_number}: ${result.resources} resources found.`;
    if (result.problems.length)
      showInfo(`${found} Not read: ${result.problems.join('; ')}.`);
    else showSuccess(found);
  };

  const handleSave = async () => {
    const payload = {
      ...login,
      name: form.name.trim(),
      interval_seconds: form.interval_seconds,
      is_enabled: form.is_enabled,
    };
    const saved = await run('save', () =>
      accountId
        ? updateCloudAccountApi(accountId, payload)
        : createCloudAccountApi(payload)
    );
    if (!saved) return;
    showSuccess('Cloud account saved.');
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
      title={account ? 'Edit Cloud Account' : 'Add Cloud Account'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          {renderInput('name', {
            maxLength: 100,
            placeholder: 'e.g. Production AWS',
          })}
        </FormField>
        <EnabledField
          checked={form.is_enabled}
          onChange={(value) => updateField('is_enabled', value)}
          disabled={!!busy}
          effect="Its resources stay in the list with their last values and are not read again."
        />
        <FormField label="Provider" required>
          <SelectComponent
            value={form.provider}
            onChange={(e) => updateField('provider', e.target.value)}
            options={PROVIDERS}
            isSearchable={false}
            isClearable={false}
            isDisabled={!!busy}
          />
        </FormField>
        <FormField
          label="Interval"
          required
          helpText="AWS charges a small fee for each CloudWatch value that is read."
        >
          <SelectComponent
            value={form.interval_seconds}
            onChange={(e) => updateField('interval_seconds', e.target.value)}
            options={INTERVALS}
            isSearchable={false}
            isClearable={false}
            isDisabled={!!busy}
          />
        </FormField>
        <FormField
          label="Access Key ID"
          required
          helpText="Of an IAM user with the policy ReadOnlyAccess. The NMS changes nothing in the account."
        >
          {renderInput('access_key_id', { maxLength: 128, autoComplete: 'off' })}
        </FormField>
        <FormField label="Secret Access Key" required={!hasSavedSecret}>
          {renderInput('secret_key', {
            type: 'password',
            maxLength: 200,
            placeholder: hasSavedSecret ? 'Saved. Empty = no change' : '',
            autoComplete: 'new-password',
          })}
        </FormField>
        <div className={localStyles.wide}>
          <FormField label="Regions" required>
            <SelectComponent
              isMulti
              value={form.regions}
              onChange={(e) => updateField('regions', e.target.value)}
              options={regions.map(({ code, name }) => ({
                value: code,
                label: `${name} (${code})`,
              }))}
              placeholder="Choose the regions you use"
              isDisabled={!!busy}
            />
          </FormField>
        </div>
      </div>

      <div className={localStyles.buttons}>
        <Button
          variant="secondary"
          className={localStyles.testButton}
          onClick={handleTest}
          disabled={!!busy || !canTest}
        >
          {busy === 'test' ? 'Testing…' : 'Test Connection'}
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
