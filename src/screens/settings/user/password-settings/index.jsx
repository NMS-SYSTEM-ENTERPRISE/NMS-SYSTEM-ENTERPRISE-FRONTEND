'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useFormValidation } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import {
  getPasswordPolicyApi,
  resetPasswordPolicyApi,
  updatePasswordPolicyApi,
} from '@/networking/settings/user/password-settings/password-policy-apis';
import { useCallback, useEffect, useState } from 'react';
import shared from '../../shared-settings-styles.module.css';
import styles from './styles.module.css';

const RULES = [
  ['require_uppercase', 'Password Uppercase'],
  ['require_lowercase', 'Password Lowercase'],
  ['require_numbers', 'Password with Number'],
  ['require_special_chars', 'Password with Special Character'],
];

// The same limits as on the server
const wholeNumber = (min, max) => (value) =>
  /^\d+$/.test(value) && value >= min && value <= max ? null : `A number from ${min} to ${max}`;
const LIMITS = { min_length: wholeNumber(6, 64), expiry_days: wholeNumber(1, 365) };

const Row = ({ label, children }) => (
  <div className={shared.settingRow}>
    <span className={shared.settingLabel}>{label}</span>
    <div className={shared.settingControl}>{children}</div>
  </div>
);

const PasswordSettings = () => {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, LIMITS, { isActive: !!form });

  const show = useCallback((policy) => {
    setSaved(policy);
    setForm({ ...policy, min_length: String(policy.min_length), expiry_days: String(policy.expiry_days) });
  }, []);

  useEffect(() => {
    getPasswordPolicyApi()
      .then(({ data }) => show(data))
      .catch((error) => showError(error?.detail || 'The password settings could not be loaded.'));
  }, [show, showError]);

  if (!form) return null;

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const toggle = (key) => (
    <ToggleSwitch checked={form[key]} onChange={(value) => set(key, value)} disabled={!isAdmin} showInlineLabel />
  );

  const number = (key, unit) => (
    <div className={styles.number}>
      <Input
        type="number"
        className={shared.formNumberInput}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        onBlur={() => handleBlur(key)}
        error={getFieldError(key)}
        disabled={!isAdmin}
      />
      <span className={shared.fieldSuffix}>{unit}</span>
    </div>
  );

  const handleSave = async () => {
    if (!validateAll()) return;
    const policy = await run('save', () =>
      updatePasswordPolicyApi({ ...form, min_length: Number(form.min_length), expiry_days: Number(form.expiry_days) })
    );
    if (!policy) return;
    show(policy);
    showSuccess('Password settings saved.');
  };

  const handleReset = async () => {
    const policy = await run('reset', resetPasswordPolicyApi);
    if (!policy) return;
    show(policy);
    showSuccess('The default password settings are back.');
  };

  return (
    <div className={shared.mainContent}>
      <div className={`${shared.contentArea} ${shared.formPageContent}`}>
        <div className={shared.contentHeader}>
          <div>
            <h2 className={shared.pageTitle}>Password Settings</h2>
            <p className={shared.pageDescription}>
              Every new password must follow these rules. Passwords in use stay valid until they are changed or expire.
              Company accounts (LDAP, SSO) are not affected.
            </p>
          </div>
        </div>

        <div className={shared.settingsFormPanel}>
          <div className={shared.settingsSection}>
            <Row label="Password Expiry">
              {toggle('password_expiry')}
              {form.password_expiry && number('expiry_days', 'Days')}
            </Row>
            {form.password_expiry && (
              <p className={styles.note}>
                Counted from the last change of each password. After that, the next sign-in asks for a new password.
              </p>
            )}
            {RULES.map(([key, label]) => (
              <Row key={key} label={label}>
                {toggle(key)}
              </Row>
            ))}
            <Row label="Password Length">{number('min_length', 'Characters or more')}</Row>
          </div>
        </div>

        {isAdmin && (
          <div className={shared.actionButtons}>
            <Button variant="secondary" onClick={handleReset} disabled={!!busy}>
              Reset to default
            </Button>
            <Button variant="secondary" onClick={() => show(saved)} disabled={!!busy}>
              Undo changes
            </Button>
            <Button variant="cyan" onClick={handleSave} disabled={!!busy}>
              {busy === 'save' ? 'Saving…' : 'Save Password Settings'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PasswordSettings;
