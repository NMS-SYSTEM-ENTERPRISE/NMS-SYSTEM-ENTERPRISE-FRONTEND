import { PasswordRules, passwordError, usePasswordRules } from '@/components/features/settings/shared/password-rules';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useRequest } from '@/hooks/settings/useRequest';
import { required, useFormValidation } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import { changeMyPasswordApi } from '@/networking/settings/user/users/my-account-apis';
import shared from '@/screens/settings/shared-settings-styles.module.css';
import { formatDay } from '@/utils/time';
import { useMemo, useState } from 'react';
import styles from './styles.module.css';

const EMPTY = { current_password: '', new_password: '', confirm_password: '' };

/** `expiresAt`: null when passwords do not expire */
export const PasswordForm = ({ expiresAt, onChanged }) => {
  const [form, setForm] = useState(EMPTY);
  const policyRules = usePasswordRules();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const rules = useMemo(
    () => ({
      current_password: required('Type your current password'),
      new_password: (value) => (value ? passwordError(policyRules, value) : 'Type a new password'),
      confirm_password: (value, all) => (value === all.new_password ? null : 'The passwords are not the same'),
    }),
    [policyRules]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form, rules);

  const field = (key, autoComplete) => (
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
    const answer = await run('change', () => changeMyPasswordApi({ current_password, new_password }));
    if (!answer) return;
    showSuccess(answer.message);
    onChanged();
  };

  return (
    <form className={shared.settingsSection} onSubmit={handleChange}>
      <h3 className={shared.sectionTitle}>Change Password</h3>
      {expiresAt && (
        <p className={`${shared.pageDescription} ${styles.note}`}>Your password expires on {formatDay(expiresAt)}.</p>
      )}
      <div className={shared.formGrid}>
        <FormField label="Current Password" required>
          {field('current_password', 'current-password')}
        </FormField>
        <div />
        <FormField label="New Password" required>
          {field('new_password', 'new-password')}
        </FormField>
        <FormField label="Confirm New Password" required>
          {field('confirm_password', 'new-password')}
        </FormField>
      </div>
      <PasswordRules rules={policyRules} password={form.new_password} />
      <div className={styles.part}>
        <div className={shared.actionButtons}>
          <Button type="submit" variant="cyan" disabled={!!busy}>
            {busy ? 'Changing…' : 'Change Password'}
          </Button>
        </div>
      </div>
    </form>
  );
};
