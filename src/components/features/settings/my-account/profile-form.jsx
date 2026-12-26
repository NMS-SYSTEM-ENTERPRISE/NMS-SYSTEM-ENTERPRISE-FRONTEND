import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { useRequest } from '@/hooks/settings/useRequest';
import { useAuthContext } from '@/hooks/useauth';
import { required, useFormValidation } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import { updateMyProfileApi } from '@/networking/settings/user/users/my-account-apis';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import { DATE_FORMAT_OPTIONS, TIME_FORMAT_OPTIONS } from '@/utils/constants/settings/my-account';
import { useMemo, useState } from 'react';
import styles from './styles.module.css';

const mapAccountToForm = (account) => ({
  first_name: account.first_name || '',
  last_name: account.last_name || '',
  email: account.email || '',
  mobile_number: account.mobile_number || '',
  date_format: account.date_format,
  time_format: account.time_format,
  current_password: '',
});

export const ProfileForm = ({ account, onSaved }) => {
  const [form, setForm] = useState(() => mapAccountToForm(account));
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();
  const { updateUserData } = useAuthContext();

  const isEmailChanged = form.email.trim() !== account.email;
  const rules = useMemo(
    () => ({
      first_name: required('The first name is required'),
      last_name: required('The last name is required'),
      email: (value) => (/^[^@\s]+@[^@\s]+$/.test(value.trim()) ? null : 'Enter an e-mail address'),
      current_password: (value) => (isEmailChanged && !value ? 'Type your current password to change the e-mail address' : null),
    }),
    [isEmailChanged]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form, rules);

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => handleBlur(key)}
      error={getFieldError(key)}
      {...props}
    />
  );

  const renderSelect = (key, options) => (
    <SelectComponent
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      options={options}
      isClearable={false}
      isSearchable={false}
    />
  );

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateAll()) return;
    const updatedAccount = await run('save', () => updateMyProfileApi(form));
    if (!updatedAccount) return;
    setForm(mapAccountToForm(updatedAccount));
    onSaved(updatedAccount);
    updateUserData(updatedAccount);
    showSuccess('Profile saved.');
  };

  return (
    <form className={sharedStyles.settingsSection} onSubmit={handleSave}>
      <h3 className={sharedStyles.sectionTitle}>Profile Information</h3>
      <div className={sharedStyles.formGrid}>
        <FormField label="First Name" required>
          {renderInput('first_name', { autoComplete: 'given-name' })}
        </FormField>
        <FormField label="Last Name" required>
          {renderInput('last_name', { autoComplete: 'family-name' })}
        </FormField>
        <FormField
          label="Email Address"
          required
          helpText={account.auth_source === 'sso' ? 'Comes from your company account.' : undefined}
        >
          {renderInput('email', {
            type: 'email',
            ...(account.auth_source === 'sso' && { disabled: true, className: styles.readOnly }),
          })}
        </FormField>
        <FormField label="Mobile Number">{renderInput('mobile_number', { type: 'tel', autoComplete: 'tel' })}</FormField>
        {isEmailChanged && (
          <FormField label="Current Password" required helpText="Needed because password reset codes go to this address.">
            {renderInput('current_password', { type: 'password', autoComplete: 'current-password' })}
          </FormField>
        )}
      </div>

      <div className={`${sharedStyles.formGrid} ${styles.part}`}>
        <FormField label="Username">
          <Input type="text" value={account.username} disabled className={styles.readOnly} />
        </FormField>
        <FormField label="Role">
          <Input type="text" value={account.role?.name || 'No role'} disabled className={styles.readOnly} />
        </FormField>
        <FormField label="Groups" helpText="Username, role and groups are changed by an administrator.">
          <Input type="text" value={account.groups.map((group) => group.name).join(', ') || 'No group'} disabled className={styles.readOnly} />
        </FormField>
      </div>

      <div className={`${sharedStyles.formGrid} ${styles.part}`}>
        <FormField label="Date Format">{renderSelect('date_format', DATE_FORMAT_OPTIONS)}</FormField>
        <FormField label="Time Format" helpText={`All times are in the time zone ${account.timezone}.`}>
          {renderSelect('time_format', TIME_FORMAT_OPTIONS)}
        </FormField>
      </div>

      <div className={styles.part}>
        <div className={sharedStyles.actionButtons}>
          <Button type="button" variant="secondary" onClick={() => setForm(mapAccountToForm(account))} disabled={!!busy}>
            Reset
          </Button>
          <Button type="submit" variant="cyan" disabled={!!busy}>
            {busy ? 'Saving…' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </form>
  );
};
