import { Choice } from '@/components/features/settings/shared/choice';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  createStorageProfileApi,
  testStorageProfileApi,
  updateStorageProfileApi,
} from '@/networking/settings/system/storage-profile/storage-profile-apis';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const TYPE_NAMES = { folder: 'Folder', sftp: 'SFTP server' };

/** The API never sends the password back, only whether it is saved. profile: null for a new one */
const mapProfileToForm = (profile) => ({
  name: profile?.name || '',
  type: profile?.type || 'folder',
  is_enabled: profile?.is_enabled ?? true,
  folder: profile?.folder || '',
  host: profile?.host || '',
  port: String(profile?.port || 22),
  username: profile?.username || '',
  password: '',
  host_key: profile?.host_key || '',
  copy_history: !!profile?.copy_history,
  copy_keys: !!profile?.copy_keys,
});

// The same rules as on the server
const findErrors = (form, hasSavedPassword) => {
  const isFolder = form.type === 'folder';
  const errors = {
    name: !form.name.trim() && 'The name is required',
    folder:
      (!form.folder.trim() && 'The folder is required') ||
      (isFolder &&
        !form.folder.trim().startsWith('/') &&
        'A full path, such as /mnt/nas/nms'),
  };
  if (!isFolder) {
    errors.host =
      (!form.host.trim() && 'The host is required') ||
      (/[\s/@]/.test(form.host.trim()) &&
        'Only the name or IP address, without sftp://');
    errors.port =
      !(
        /^\d+$/.test(form.port) &&
        Number(form.port) >= 1 &&
        Number(form.port) <= 65535
      ) && 'A number from 1 to 65535';
    errors.username = !form.username.trim() && 'The user name is required';
    errors.password =
      !form.password && !hasSavedPassword && 'The password is required';
  }
  return errors;
};

/** The question before the first login. serverKey: { host_key, fingerprint } */
const NewServerKey = ({ serverKey, onAccept, disabled }) => (
  <div className={localStyles.key}>
    <p className={styles.pageDescription}>
      The server shows this key: <strong>{serverKey.fingerprint}</strong>
      <br />
      Accept it only if it is the key of your SFTP server. Its administrator can
      tell you the fingerprint.
    </p>
    <Button
      variant="secondary"
      onClick={() => onAccept(serverKey)}
      disabled={disabled}
    >
      Accept this key
    </Button>
  </div>
);

/** Window to add or change a storage profile */
export const ProfileForm = ({ profile, onSaved, onClose }) => {
  const [form, setForm] = useState(() => mapProfileToForm(profile));
  const [fingerprint, setFingerprint] = useState(profile?.fingerprint || '');
  const [newKey, setNewKey] = useState(null); // shown by a server that is not accepted yet
  const [touched, setTouched] = useState({});
  const { busy, run } = useRequest(); // busy: 'save' or 'test'
  const { showSuccess } = useToast();

  const closeForm = busy === 'save' ? undefined : onClose; // saving cannot be cancelled
  const profileId = profile?.id;
  const isFolder = form.type === 'folder';
  // A saved password belongs to the host and user it was typed for
  const hasSavedPassword =
    !!profile?.has_password &&
    profile?.host === form.host.trim() &&
    profile?.username === form.username.trim();
  const errors = findErrors(form, hasSavedPassword);
  const isValid = !Object.values(errors).some(Boolean);
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapProfileToForm(profile));

  const forgetKey = () => {
    setForm((prev) => ({ ...prev, host_key: '' }));
    setFingerprint('');
    setNewKey(null);
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'host' || key === 'port') forgetKey(); // it belongs to the other server
  };

  const buildPayload = (values) => {
    const payload = {
      ...values,
      name: values.name.trim(),
      folder: values.folder.trim(),
    };
    if (isFolder)
      return {
        ...payload,
        host: null,
        port: null,
        username: null,
        password: '',
        host_key: null,
      };
    return {
      ...payload,
      host: values.host.trim(),
      port: Number(values.port),
      username: values.username.trim(),
      host_key: values.host_key || null,
    };
  };

  const testProfile = async (values) => {
    const result = await run('test', () =>
      testStorageProfileApi({
        ...buildPayload(values),
        name: values.name.trim() || 'Test',
        id: profileId,
      })
    );
    if (!result) return;
    if (result.host_key) setNewKey(result);
    else showSuccess(result.message);
  };

  const acceptKey = (key) => {
    const values = { ...form, host_key: key.host_key };
    setForm(values);
    setFingerprint(key.fingerprint);
    setNewKey(null);
    testProfile(values);
  };

  const handleSave = async () => {
    const payload = buildPayload(form);
    const saved = await run('save', () =>
      profileId
        ? updateStorageProfileApi(profileId, payload)
        : createStorageProfileApi(payload)
    );
    if (!saved) return;
    showSuccess('Storage profile saved.');
    onSaved();
  };

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => setTouched((prev) => ({ ...prev, [key]: true }))}
      error={touched[key] && errors[key]}
      disabled={!!busy}
      {...props}
    />
  );

  const renderSwitch = (key) => (
    <ToggleSwitch
      checked={form[key]}
      onChange={(value) => updateField(key, value)}
      disabled={!!busy}
      showInlineLabel
    />
  );

  return (
    <Modal
      isOpen
      onClose={closeForm}
      title={profile ? 'Edit Storage Profile' : 'Add Storage Profile'}
      className={localStyles.form}
    >
      <div className={styles.formGrid}>
        <FormField label="Name" required>
          {renderInput('name', { maxLength: 100, placeholder: 'e.g. NAS' })}
        </FormField>
        <FormField label="Copy automatically">
          {renderSwitch('is_enabled')}
        </FormField>
        <FormField label="Type" required>
          <Choice
            options={Object.values(TYPE_NAMES)}
            value={TYPE_NAMES[form.type]}
            onChange={(name) =>
              updateField('type', name === TYPE_NAMES.sftp ? 'sftp' : 'folder')
            }
            disabled={!!busy}
          />
        </FormField>
        <FormField
          label="Folder"
          required
          helpText={
            isFolder
              ? 'Where a NAS share or USB disk is mounted on this server. The NMS does not mount it.'
              : 'It must exist on the SFTP server.'
          }
        >
          {renderInput('folder', {
            maxLength: 1000,
            placeholder: isFolder ? '/mnt/nas/nms' : '/backups/nms',
          })}
        </FormField>
        {!isFolder && (
          <>
            <FormField label="Host" required>
              {renderInput('host', { placeholder: 'e.g. 192.168.1.20' })}
            </FormField>
            <FormField label="Port" required>
              {renderInput('port')}
            </FormField>
            <FormField label="User Name" required>
              {renderInput('username', { autoComplete: 'off' })}
            </FormField>
            <FormField label="Password" required={!hasSavedPassword}>
              {renderInput('password', {
                type: 'password',
                placeholder: hasSavedPassword ? 'Saved. Empty = no change' : '',
                autoComplete: 'new-password',
              })}
            </FormField>
          </>
        )}
        <FormField
          label="Also copy backups with history"
          helpText="They are large, about the size of the weekly backup each."
        >
          {renderSwitch('copy_history')}
        </FormField>
        <FormField
          label="Also copy the keys"
          helpText="Without them, saved passwords cannot be read after this server is lost; with them, anyone who can read the folder can read the passwords."
        >
          {renderSwitch('copy_keys')}
        </FormField>
      </div>
      {profile?.copy_keys && !form.copy_keys && (
        <p className={styles.pageDescription}>
          Keys that were copied before stay there. Delete the .env files there
          yourself.
        </p>
      )}

      {!isFolder && newKey && (
        <NewServerKey
          serverKey={newKey}
          onAccept={acceptKey}
          disabled={!!busy}
        />
      )}
      {!isFolder && !newKey && (
        <div className={localStyles.key}>
          <p className={styles.pageDescription}>
            {fingerprint
              ? `Accepted key of the server: ${fingerprint}`
              : 'Test the connection to see and accept the key of the server.'}
          </p>
          {fingerprint && (
            <button
              type="button"
              className={styles.linkBlue}
              onClick={forgetKey}
              disabled={!!busy}
            >
              Forget this key
            </button>
          )}
        </div>
      )}

      <div className={localStyles.buttons}>
        <Button
          variant="secondary"
          onClick={closeForm}
          disabled={busy === 'save'}
        >
          Cancel
        </Button>
        <Button
          variant="secondary"
          onClick={() => testProfile(form)}
          disabled={
            !!busy || Object.keys(errors).some((k) => k !== 'name' && errors[k])
          }
        >
          {busy === 'test' ? 'Testing…' : 'Test'}
        </Button>
        <Button
          variant="cyan"
          onClick={handleSave}
          disabled={
            !!busy || !hasChanges || !isValid || (!isFolder && !form.host_key)
          }
        >
          {busy === 'save' ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Modal>
  );
};
