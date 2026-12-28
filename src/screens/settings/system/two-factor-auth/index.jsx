'use client';

import { Choice } from '@/components/features/settings/shared/choice';
import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError } from '@/components/features/settings/shared/load-error';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { getTwoFactorApi, resetTwoFactorApi, saveTwoFactorApi } from '@/networking/settings/system/system-apis';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const MODE_DESCRIPTIONS = {
  'Authenticator App':
    'The code comes from an app on the phone, such as Google Authenticator. At the first sign in each user scans a QR code to connect the app.',
  Email: 'The code is sent to the e-mail address of the user. This needs a working mail server.',
};

const mapSettingToForm = ({ is_enabled, mode }) => ({ is_enabled, mode });

/** What a reset changes: [setting, value now, default value] */
const getResetChanges = ({ is_enabled, mode, defaults }) =>
  [
    ['Two Factor Authentication', is_enabled ? 'On' : 'Off', defaults.is_enabled ? 'On' : 'Off'],
    ['Mode of Authentication', mode, defaults.mode],
  ].filter(([, value, defaultValue]) => value !== defaultValue);

const TwoFactorAuth = () => {
  const [savedSetting, setSavedSetting] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const applySetting = useCallback((setting) => {
    setSavedSetting(setting);
    setForm(mapSettingToForm(setting));
  }, []);

  useEffect(() => {
    getTwoFactorApi()
      .then(({ data }) => applySetting(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, [applySetting]);

  if (!form) return <LoadError text={loadError} />;

  const hasChanges = form.is_enabled !== savedSetting.is_enabled || form.mode !== savedSetting.mode;
  const resetChanges = getResetChanges(savedSetting);

  const saveSetting = async () => {
    setIsConfirmOpen(false);
    const setting = await run('save', () => saveTwoFactorApi(form));
    if (!setting) return;
    applySetting(setting);
    showSuccess(setting.is_enabled ? 'Two factor authentication is on.' : 'Two factor authentication is off.');
  };

  const handleReset = async () => {
    setIsResetOpen(false);
    const setting = await run('reset', resetTwoFactorApi);
    if (!setting) return;
    applySetting(setting);
    showSuccess('The default two factor settings are back.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Two Factor Authentication</h2>
            <p className={styles.pageDescription}>
              Users type a 6 digit code after their password. This is one setting for all users. Users who sign in with
              Single Sign-On are not asked here: their company account does that.
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <div className={styles.formGrid}>
              <FormField label="Two Factor Authentication">
                <ToggleSwitch
                  checked={form.is_enabled}
                  onChange={(is_enabled) => setForm({ ...form, is_enabled })}
                  disabled={!isAdmin}
                  showInlineLabel
                />
              </FormField>
              <FormField label="Mode of Authentication" helpText={MODE_DESCRIPTIONS[form.mode]}>
                <Choice
                  options={Object.keys(MODE_DESCRIPTIONS)}
                  value={form.mode}
                  onChange={(mode) => setForm({ ...form, mode })}
                  disabled={!isAdmin}
                />
              </FormField>
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className={styles.actionButtons}>
            <Button variant="secondary" onClick={() => setIsResetOpen(true)} disabled={!!busy}>
              Reset to default
            </Button>
            <Button variant="secondary" onClick={() => applySetting(savedSetting)} disabled={!!busy || !hasChanges}>
              Undo changes
            </Button>
            <Button
              variant="cyan"
              onClick={() => (form.is_enabled ? setIsConfirmOpen(true) : saveSetting())}
              disabled={!!busy || !hasChanges}
            >
              {busy === 'save' ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={isConfirmOpen}
        title="Ask every user for a code?"
        confirmText="Turn on"
        onConfirm={saveSetting}
        onClose={() => setIsConfirmOpen(false)}
      >
        <p>From the next sign in, every user needs a code, administrators too. Only Single Sign-On stays as it is.</p>
        <p>
          {form.mode === 'Email'
            ? 'Check first with "Send test message" in Mail Server Settings that mail arrives, and that every user has the right e-mail address. Otherwise nobody can sign in.'
            : 'Have an authenticator app ready on your phone before you sign out. Someone who loses the phone gets a new QR code with a code by e-mail, or an administrator disconnects the phone in User Settings > User. Keep two administrators, so one can help the other.'}
        </p>
      </ConfirmModal>

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset two factor authentication to default?"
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
            <p>Phones that are already connected stay connected.</p>
          </>
        ) : (
          <p>The saved settings are already the default ones, so nothing changes.</p>
        )}
        {hasChanges && <p>Your unsaved changes on this page are lost.</p>}
      </ConfirmModal>
    </div>
  );
};

export default TwoFactorAuth;
