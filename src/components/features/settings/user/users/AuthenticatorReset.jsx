import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { resetAuthenticatorApi } from '@/networking/settings/user/users/user-apis';
import { useState } from 'react';

/** For a user who lost the phone with the authenticator app. */
export const AuthenticatorReset = ({ user, onReset }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const handleReset = async () => {
    setIsOpen(false);
    if (!(await run('reset', () => resetAuthenticatorApi(user.id)))) return;
    showSuccess(`The phone of ${user.username} is disconnected.`);
    onReset();
  };

  return (
    <FormField label="Authenticator App">
      <Button variant="secondary" onClick={() => setIsOpen(true)} disabled={!!busy}>
        Disconnect Phone
      </Button>

      <ConfirmModal
        isOpen={isOpen}
        title={`Disconnect the phone of ${user.username}?`}
        confirmText="Disconnect Phone"
        onConfirm={handleReset}
        onClose={() => setIsOpen(false)}
      >
        <p>The codes of this phone stop working now. The next sign-in shows a QR code to connect a new phone.</p>
        <p>Do this only when you are sure that the user asked for it.</p>
      </ConfirmModal>
    </FormField>
  );
};
