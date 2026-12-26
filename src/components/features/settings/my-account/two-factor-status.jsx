import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { resetMyAuthenticatorApi } from '@/networking/settings/user/users/my-account-apis';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import { useState } from 'react';
import styles from './styles.module.css';

/** What this user sees at the next sign-in */
const getTwoFactorStatus = (account) => {
  if (!account.two_factor_on)
    return ['neutral', 'Off', 'You sign in with your password only. An administrator can switch it on for everybody.'];
  if (account.two_factor_mode !== 'Authenticator App')
    return ['success', 'On', `A code is sent to ${account.email} when you sign in.`];
  if (account.authenticator_connected)
    return ['success', 'App connected', 'You type the code of your authenticator app when you sign in.'];
  return ['warning', 'App not connected', 'Your next sign-in shows a QR code to connect your authenticator app.'];
};

export const TwoFactorStatus = ({ account, onSaved }) => {
  const [password, setPassword] = useState(null); // null: the window is closed
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();
  const [variant, label, text] = getTwoFactorStatus(account);

  const handleReset = async () => {
    if (!password || busy) return;
    const updatedAccount = await run('reset', () => resetMyAuthenticatorApi({ current_password: password }));
    if (!updatedAccount) return;
    setPassword(null);
    onSaved(updatedAccount);
    showSuccess('The old phone is disconnected.');
  };

  return (
    <div className={sharedStyles.settingsSection}>
      <h3 className={sharedStyles.sectionTitle}>Two Factor Authentication</h3>
      <div className={styles.row}>
        <div className={styles.status}>
          <Badge variant={variant}>{label}</Badge>
          <span>{text}</span>
        </div>
        {account.authenticator_connected && (
          <Button variant="secondary" onClick={() => setPassword('')}>
            Set up on a new phone
          </Button>
        )}
      </div>

      <ConfirmModal
        isOpen={password !== null}
        title="Set up on a new phone"
        confirmText="Disconnect old phone"
        onConfirm={handleReset}
        onClose={() => setPassword(null)}
      >
        <p>
          The codes of your old phone stop working now. Your next sign-in with two factor authentication shows a QR code
          to scan with the new phone.
        </p>
        <FormField label="Current Password" required>
          <Input
            type="password"
            value={password || ''}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleReset()}
            autoComplete="current-password"
            autoFocus
          />
        </FormField>
      </ConfirmModal>
    </div>
  );
};
