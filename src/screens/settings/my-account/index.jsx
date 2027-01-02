'use client';

import { PasswordForm } from '@/components/features/settings/my-account/password-form';
import { ProfileForm } from '@/components/features/settings/my-account/profile-form';
import { SignedInDevices } from '@/components/features/settings/my-account/signed-in-devices';
import { LoadError } from '@/components/features/settings/shared/load-error';
import { TwoFactorStatus } from '@/components/features/settings/my-account/two-factor-status';
import { useToast } from '@/hooks/useToast';
import { getMyAccountApi } from '@/networking/settings/user/users/my-account-apis';
import { useEffect, useState } from 'react';
import styles from '../shared-settings-styles.module.css';

const MyAccount = () => {
  const [account, setAccount] = useState(null);
  const [passwordChanges, setPasswordChanges] = useState(0); // a new password empties the form and reloads the rest
  const [loadError, setLoadError] = useState('');
  const { showError } = useToast();

  useEffect(() => {
    getMyAccountApi()
      .then(({ data }) => setAccount(data))
      .catch((error) => {
        setLoadError(error?.detail || error?.message || 'Please try again.');
        showError(error?.detail || 'Your account could not be loaded.');
      });
  }, [showError, passwordChanges]);

  if (!account) return <LoadError text={loadError} />;

  // The dates below are written again after a new password or a new date or time format
  const version = `${passwordChanges} ${account.date_format} ${account.time_format}`;

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>My Account</h2>
            <p className={styles.pageDescription}>Your profile, your password and where you are signed in</p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          <ProfileForm account={account} onSaved={setAccount} />
          {account.auth_source === 'local' ? (
            <PasswordForm
              key={`password ${version}`}
              expiresAt={account.password_expires_at}
              onChanged={() => setPasswordChanges((count) => count + 1)}
            />
          ) : (
            <div className={styles.settingsSection}>
              <h3 className={styles.sectionTitle}>Password</h3>
              <p className={styles.pageDescription}>
                You sign in with your company account. Change the password there, not in the NMS.
              </p>
            </div>
          )}
          <TwoFactorStatus account={account} onSaved={setAccount} />
          <SignedInDevices key={`devices ${version}`} />
        </div>
      </div>
    </div>
  );
};

export default MyAccount;
