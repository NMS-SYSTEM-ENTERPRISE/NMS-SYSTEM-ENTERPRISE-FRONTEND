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
import sharedStyles from '../../shared-settings-styles.module.css';
import styles from './styles.module.css';

const RULE_FIELDS = [
  ['require_uppercase', 'Password Uppercase'],
  ['require_lowercase', 'Password Lowercase'],
  ['require_numbers', 'Password with Number'],
  ['require_special_chars', 'Password with Special Character'],
];

// The same limits as on the server
const createRangeValidator = (min, max) => (value) =>
  /^\d+$/.test(value) && value >= min && value <= max ? null : `A number from ${min} to ${max}`;
const VALIDATION_RULES = { min_length: createRangeValidator(1, 64), expiry_days: createRangeValidator(1, 365) };

const SettingRow = ({ label, children }) => (
  <div className={sharedStyles.settingRow}>
    <span className={sharedStyles.settingLabel}>{label}</span>
    <div className={sharedStyles.settingControl}>{children}</div>
  </div>
);

const PasswordSettings = () => {
  const [savedPolicy, setSavedPolicy] = useState(null);
  const [form, setForm] = useState(null);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, VALIDATION_RULES, { isActive: !!form });

  const applyPolicy = useCallback((policy) => {
    setSavedPolicy(policy);
    setForm({ ...policy, min_length: String(policy.min_length), expiry_days: String(policy.expiry_days) });
  }, []);

  useEffect(() => {
    getPasswordPolicyApi()
      .then(({ data }) => applyPolicy(data))
      .catch((error) => showError(error?.detail || 'The password settings could not be loaded.'));
  }, [applyPolicy, showError]);

  if (!form) return null;

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const renderToggle = (key) => (
    <ToggleSwitch checked={form[key]} onChange={(value) => updateField(key, value)} disabled={!isAdmin} showInlineLabel />
  );

  const renderNumberInput = (key, unit) => (
    <div className={styles.number}>
      <Input
        type="number"
        className={sharedStyles.formNumberInput}
        value={form[key]}
        onChange={(e) => updateField(key, e.target.value)}
        onBlur={() => handleBlur(key)}
        error={getFieldError(key)}
        disabled={!isAdmin}
      />
      <span className={sharedStyles.fieldSuffix}>{unit}</span>
    </div>
  );

  const handleSave = async () => {
    if (!validateAll()) return;
    const policy = await run('save', () =>
      updatePasswordPolicyApi({ ...form, min_length: Number(form.min_length), expiry_days: Number(form.expiry_days) })
    );
    if (!policy) return;
    applyPolicy(policy);
    showSuccess('Password settings saved.');
  };

  const handleReset = async () => {
    const policy = await run('reset', resetPasswordPolicyApi);
    if (!policy) return;
    applyPolicy(policy);
    showSuccess('The default password settings are back.');
  };

  return (
    <div className={sharedStyles.mainContent}>
      <div className={`${sharedStyles.contentArea} ${sharedStyles.formPageContent}`}>
        <div className={sharedStyles.contentHeader}>
          <div>
            <h2 className={sharedStyles.pageTitle}>Password Settings</h2>
            <p className={sharedStyles.pageDescription}>
              Every new password must follow these rules. Passwords in use stay valid until they are changed or expire.
              Company accounts (LDAP, SSO) are not affected.
            </p>
          </div>
        </div>

        <div className={sharedStyles.settingsFormPanel}>
          <div className={sharedStyles.settingsSection}>
            <SettingRow label="Password Expiry">
              {renderToggle('password_expiry')}
              {form.password_expiry && renderNumberInput('expiry_days', 'Days')}
            </SettingRow>
            {form.password_expiry && (
              <p className={styles.note}>
                Counted from the last change of each password. After that, the next sign-in asks for a new password.
              </p>
            )}
            {RULE_FIELDS.map(([key, label]) => (
              <SettingRow key={key} label={label}>
                {renderToggle(key)}
              </SettingRow>
            ))}
            <SettingRow label="Password Length">{renderNumberInput('min_length', 'Characters or more')}</SettingRow>
          </div>
        </div>

        {isAdmin && (
          <div className={sharedStyles.actionButtons}>
            <Button variant="secondary" onClick={handleReset} disabled={!!busy}>
              Reset to default
            </Button>
            <Button variant="secondary" onClick={() => applyPolicy(savedPolicy)} disabled={!!busy}>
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
