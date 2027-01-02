'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError } from '@/components/features/settings/shared/load-error';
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

const mapPolicyToForm = (policy) => ({
  ...policy,
  min_length: String(policy.min_length),
  expiry_days: String(policy.expiry_days),
});

const describePolicy = (policy) => [
  ['Password Expiry', policy.password_expiry ? `after ${policy.expiry_days} days` : 'Off'],
  ...RULE_FIELDS.map(([key, label]) => [label, policy[key] ? 'On' : 'Off']),
  ['Password Length', `${policy.min_length} or more`],
];

/** What a reset changes: [setting, value now, default value] */
const getResetChanges = (policy) => {
  const defaults = describePolicy(policy.defaults);
  return describePolicy(policy)
    .map(([label, value], index) => [label, value, defaults[index][1]])
    .filter(([, value, defaultValue]) => value !== defaultValue);
};

const SettingRow = ({ label, children }) => (
  <div className={sharedStyles.settingRow}>
    <span className={sharedStyles.settingLabel}>{label}</span>
    <div className={sharedStyles.settingControl}>{children}</div>
  </div>
);

const PasswordSettings = () => {
  const [savedPolicy, setSavedPolicy] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isResetOpen, setIsResetOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, VALIDATION_RULES, { isActive: !!form });

  const applyPolicy = useCallback((policy) => {
    setSavedPolicy(policy);
    setForm(mapPolicyToForm(policy));
  }, []);

  useEffect(() => {
    getPasswordPolicyApi()
      .then(({ data }) => applyPolicy(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, [applyPolicy]);

  if (!form) return <LoadError text={loadError} />;

  const hasChanges = JSON.stringify(form) !== JSON.stringify(mapPolicyToForm(savedPolicy));
  const resetChanges = getResetChanges(savedPolicy);

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleToggle = (key, value) => {
    updateField(key, value);
    // The days are hidden while the expiry is off: a wrong number there would block the save
    if (key === 'password_expiry' && !value) updateField('expiry_days', String(savedPolicy.expiry_days));
  };

  const renderToggle = (key) => (
    <ToggleSwitch checked={form[key]} onChange={(value) => handleToggle(key, value)} disabled={!isAdmin} showInlineLabel />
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

  const handleUndo = () => {
    applyPolicy(savedPolicy);
    showSuccess('Your changes were undone. The saved settings are shown again.');
  };

  const handleReset = async () => {
    setIsResetOpen(false);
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
            {hasChanges && <span className={styles.unsaved}>You have unsaved changes.</span>}
            <Button variant="secondary" onClick={() => setIsResetOpen(true)} disabled={!!busy}>
              Reset to default
            </Button>
            <Button variant="secondary" onClick={handleUndo} disabled={!!busy || !hasChanges}>
              Undo changes
            </Button>
            <Button variant="cyan" onClick={handleSave} disabled={!!busy || !hasChanges}>
              {busy === 'save' ? 'Saving…' : 'Save Password Settings'}
            </Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset password settings to default?"
        confirmText="Reset to default"
        onConfirm={handleReset}
        onClose={() => setIsResetOpen(false)}
      >
        {resetChanges.length ? (
          <>
            <p>These settings change at once:</p>
            <ul>
              {resetChanges.map(([label, value, defaultValue]) => (
                <li key={label}>
                  {label}: {value} now, {defaultValue} after the reset
                </li>
              ))}
            </ul>
            <p>Undo changes cannot bring the old settings back. Passwords in use keep working.</p>
          </>
        ) : (
          <p>The saved settings are already the default ones, so nothing changes.</p>
        )}
        {hasChanges && <p>Your unsaved changes on this page are lost.</p>}
      </ConfirmModal>
    </div>
  );
};

export default PasswordSettings;
