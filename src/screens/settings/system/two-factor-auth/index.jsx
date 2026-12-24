'use client';

import { Choice } from '@/components/features/settings/shared/choice';
import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { getTwoFactorApi, saveTwoFactorApi } from '@/networking/settings/system/system-apis';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const HOW_IT_WORKS = {
  'Authenticator App':
    'The code comes from an app on the phone, such as Google Authenticator. At the first sign in each user scans a QR code to connect the app.',
  Email: 'The code is sent to the e-mail address of the user. This needs a working mail server.',
};

const toForm = ({ is_enabled, mode }) => ({ is_enabled, mode });

const TwoFactorAuth = () => {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [askFirst, setAskFirst] = useState(false);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    getTwoFactorApi()
      .then(({ data }) => {
        setSaved(toForm(data));
        setForm(toForm(data));
      })
      .catch((error) => showError(error?.detail || 'The two factor settings could not be loaded.'));
  }, [showError]);

  if (!form) return null;

  const changed = form.is_enabled !== saved.is_enabled || form.mode !== saved.mode;

  const save = async () => {
    setAskFirst(false);
    const setting = await run('save', () => saveTwoFactorApi(form));
    if (!setting) return;
    setSaved(toForm(setting));
    setForm(toForm(setting));
    showSuccess(setting.is_enabled ? 'Two factor authentication is on.' : 'Two factor authentication is off.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Two Factor Authentication</h2>
            <p className={styles.pageDescription}>
              Users type a 6 digit code after their password. This is one setting for all users.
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
              <FormField label="Mode of Authentication" helpText={HOW_IT_WORKS[form.mode]}>
                <Choice
                  options={Object.keys(HOW_IT_WORKS)}
                  value={form.mode}
                  onChange={(mode) => isAdmin && setForm({ ...form, mode })}
                />
              </FormField>
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className={styles.actionButtons}>
            <Button variant="secondary" onClick={() => setForm(saved)} disabled={!!busy || !changed}>
              Reset
            </Button>
            <Button
              variant="cyan"
              onClick={() => (form.is_enabled ? setAskFirst(true) : save())}
              disabled={!!busy || !changed}
            >
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={askFirst}
        title="Ask every user for a code?"
        confirmText="Turn on"
        onConfirm={save}
        onClose={() => setAskFirst(false)}
      >
        <p>From the next sign in, every user needs a code, administrators too.</p>
        <p>
          {form.mode === 'Email'
            ? 'Check first with "Send test message" in Mail Server Settings that mail arrives, and that every user has the right e-mail address. Otherwise nobody can sign in.'
            : 'Have an authenticator app ready on your phone before you sign out. Someone who loses the phone gets a new QR code from the login page with a code by e-mail, so set up the mail server too.'}
        </p>
      </ConfirmModal>
    </div>
  );
};

export default TwoFactorAuth;
