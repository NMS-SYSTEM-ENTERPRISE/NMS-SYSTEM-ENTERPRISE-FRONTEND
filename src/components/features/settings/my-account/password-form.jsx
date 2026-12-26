import { PasswordRules, validatePassword, usePasswordRules } from '@/components/features/settings/shared/password-rules';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useRequest } from '@/hooks/settings/useRequest';
import { required, useFormValidation } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import { changeMyPasswordApi } from '@/networking/settings/user/users/my-account-apis';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import { formatDay } from '@/utils/time';
import { useMemo, useState } from 'react';
import styles from './styles.module.css';

const EMPTY_FORM = { current_password: '', new_password: '', confirm_password: '' };

/** `expiresAt`: null when passwords do not expire */
export const PasswordForm = ({ expiresAt, onChanged }) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const policyRules = usePasswordRules();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const rules = useMemo(
    () => ({
      current_password: required('Type your current password'),
      new_password: (value) => (value ? validatePassword(policyRules, value) : 'Type a new password'),
      confirm_password: (value, all) => (value === all.new_password ? null : 'The passwords are not the same'),
    }),
    [policyRules]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form, rules);

  const renderPasswordField = (key, autoComplete) => (
    <Input
      type="password"
      value={form[key]}
      onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
      onBlur={() => form[key] && handleBlur(key)}
      error={getFieldError(key)}
      autoComplete={autoComplete}
    />
  );

  const handleChange = async (e) => {
    e.preventDefault();
    if (!validateAll()) return;
    const { current_password, new_password } = form;
    const response = await run('change', () => changeMyPasswordApi({ current_password, new_password }));
    if (!response) return;
    showSuccess(response.message);
    onChanged();
  };

  return (
    <form className={sharedStyles.settingsSection} onSubmit={handleChange}>
      <h3 className={sharedStyles.sectionTitle}>Change Password</h3>
      {expiresAt && (
        <p className={`${sharedStyles.pageDescription} ${styles.note}`}>Your password expires on {formatDay(expiresAt)}.</p>
      )}
      <div className={sharedStyles.formGrid}>
        <FormField label="Current Password" required>
          {renderPasswordField('current_password', 'current-password')}
        </FormField>
        <div />
        <FormField label="New Password" required>
          {renderPasswordField('new_password', 'new-password')}
        </FormField>
        <FormField label="Confirm New Password" required>
          {renderPasswordField('confirm_password', 'new-password')}
        </FormField>
      </div>
      <PasswordRules rules={policyRules} password={form.new_password} />
      <div className={styles.part}>
        <div className={sharedStyles.actionButtons}>
          <Button type="submit" variant="cyan" disabled={!!busy}>
            {busy ? 'Changing…' : 'Change Password'}
          </Button>
        </div>
      </div>
    </form>
  );
};
