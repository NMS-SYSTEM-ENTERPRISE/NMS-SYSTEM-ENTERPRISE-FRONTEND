'use client';

import { Choice } from '@/components/features/settings/shared/choice';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { required, useFormValidation } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import {
  getMailServerApi,
  removeMailServerApi,
  saveMailServerApi,
  testMailServerApi,
} from '@/networking/settings/system/mail-server/mail-server-apis';
import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const PORTS = { None: '25', TLS: '587', SSL: '465' }; // the usual port of each security type
const isEmail = (value) => /^[^@\s]+@[^@\s]+$/.test((value || '').trim());

/** The API never sends passwords back, only whether they are saved */
const toForm = (server) => ({
  smtp_server: server.smtp_server || '',
  smtp_server_port: String(server.smtp_server_port || PORTS[server.security_type]),
  security_type: server.security_type,
  authentication_requires: server.authentication_requires,
  authentication_type: server.authentication_type,
  from_email: server.from_email || '',
  user_name: server.user_name || '',
  password: '',
  oauth2_tenant_id: server.oauth2_tenant_id || '',
  oauth2_client_id: server.oauth2_client_id || '',
  oauth2_client_secret: '',
});

const MailServerSettings = () => {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [testAddress, setTestAddress] = useState('');
  const [showRemove, setShowRemove] = useState(false);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest(); // busy: 'save', 'test' or 'remove'
  const { showSuccess, showError } = useToast();

  const show = useCallback((server) => {
    setSaved(server);
    setForm(toForm(server));
  }, []);

  useEffect(() => {
    getMailServerApi()
      .then(({ data }) => show(data))
      .catch((error) => showError(error?.detail || 'The mail server settings could not be loaded.'));
  }, [show, showError]);

  const oauth = form?.authentication_requires && form.authentication_type === 'OAuth2.0';
  const basic = form?.authentication_requires && !oauth;
  // A saved password belongs to the server and user it was typed for
  const sameLogin =
    !!saved &&
    ['smtp_server', 'user_name', 'oauth2_tenant_id', 'oauth2_client_id'].every(
      (key) => (saved[key] || '') === form[key].trim()
    );
  const keepsPassword = sameLogin && saved.has_password;
  const keepsSecret = sameLogin && saved.has_oauth2_client_secret;

  const rules = useMemo(
    () => ({
      smtp_server: required('The SMTP server is required'),
      smtp_server_port: (value) => (Number(value) >= 1 && Number(value) <= 65535 ? null : 'A number from 1 to 65535'),
      from_email: (value) => (isEmail(value) ? null : 'Enter an e-mail address'),
      password: (value) => (basic && !keepsPassword && !value ? 'The password is required' : null),
      oauth2_tenant_id: (value) => (oauth && !value?.trim() ? 'The tenant ID is required' : null),
      oauth2_client_id: (value) => (oauth && !value?.trim() ? 'The client ID is required' : null),
      oauth2_client_secret: (value) => (oauth && !keepsSecret && !value ? 'The client secret is required' : null),
    }),
    [basic, oauth, keepsPassword, keepsSecret]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, rules, { isActive: !!form });

  if (!form) return null;

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const field = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => set(key, e.target.value)}
      onBlur={() => handleBlur(key)}
      error={getFieldError(key)}
      {...props}
    />
  );

  const values = () => ({
    ...form,
    smtp_server: form.smtp_server.trim(),
    smtp_server_port: Number(form.smtp_server_port),
    from_email: form.from_email.trim(),
  });

  const handleSave = async () => {
    if (!validateAll()) return;
    const server = await run('save', () => saveMailServerApi(values()));
    if (!server) return;
    show(server);
    showSuccess('Mail server saved.');
  };

  const handleTest = async () => {
    if (!validateAll()) return;
    if (!isEmail(testAddress)) {
      showError('Enter the e-mail address that gets the test message.');
      return;
    }
    const answer = await run('test', () => testMailServerApi({ ...values(), send_to: testAddress.trim() }));
    if (answer) showSuccess(answer.message);
  };

  const handleRemove = async () => {
    setShowRemove(false);
    const server = await run('remove', removeMailServerApi);
    if (!server) return;
    show(server);
    showSuccess('Mail server removed.');
  };

  const changeSecurity = (security) =>
    setForm((prev) => ({
      ...prev,
      security_type: security,
      // The usual port of the choice, unless another one was typed
      smtp_server_port: Object.values(PORTS).includes(prev.smtp_server_port) ? PORTS[security] : prev.smtp_server_port,
    }));

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Mail Server Settings</h2>
            <p className={styles.pageDescription}>
              The NMS sends sign-in codes, password reset codes and license requests with this server.
              {!saved.smtp_server &&
                (saved.uses_env_account
                  ? ' Nothing is set up here yet: until then the account in the .env file of this server is used.'
                  : ' No mail server is set up yet, so nothing can be sent.')}
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <div className={styles.formGrid}>
              <FormField label="SMTP Server" required>
                {field('smtp_server', { placeholder: 'e.g. smtp.gmail.com' })}
              </FormField>
              <FormField label="From Email" required>
                {field('from_email', { type: 'email', placeholder: 'e.g. nms@company.com' })}
              </FormField>
              <FormField label="Security Type" required>
                <Choice options={['None', 'SSL', 'TLS']} value={form.security_type} onChange={changeSecurity} />
              </FormField>
              <FormField label="SMTP Server Port" required>
                {field('smtp_server_port')}
              </FormField>
              <FormField label="The server needs a login">
                <ToggleSwitch
                  checked={form.authentication_requires}
                  onChange={(value) => set('authentication_requires', value)}
                  showInlineLabel
                />
              </FormField>
              {form.authentication_requires && (
                <>
                  <FormField label="Authentication Type" helpText="OAuth2.0 is for Microsoft 365.">
                    <Choice
                      options={['Basic', 'OAuth2.0']}
                      value={form.authentication_type}
                      onChange={(value) => set('authentication_type', value)}
                    />
                  </FormField>
                  <FormField label="User Name">
                    {field('user_name', { placeholder: 'Empty = the from email', autoComplete: 'off' })}
                  </FormField>
                </>
              )}
              {basic && (
                <FormField label="Password" required={!keepsPassword}>
                  {field('password', {
                    type: 'password',
                    placeholder: keepsPassword ? 'Saved. Empty = no change' : '',
                    autoComplete: 'new-password',
                  })}
                </FormField>
              )}
              {oauth && (
                <>
                  <FormField label="Tenant ID" required>
                    {field('oauth2_tenant_id')}
                  </FormField>
                  <FormField label="Client ID" required>
                    {field('oauth2_client_id')}
                  </FormField>
                  <FormField label="Client Secret" required={!keepsSecret}>
                    {field('oauth2_client_secret', {
                      type: 'password',
                      placeholder: keepsSecret ? 'Saved. Empty = no change' : '',
                      autoComplete: 'new-password',
                    })}
                  </FormField>
                </>
              )}
            </div>
          </div>

          {isAdmin && (
            <div className={styles.settingsSection}>
              <div className={styles.formGrid}>
                <FormField
                  label="Send a test message to"
                  helpText="Uses the values above. You can test before you save."
                >
                  <Input
                    type="email"
                    placeholder="e.g. you@company.com"
                    value={testAddress}
                    onChange={(e) => setTestAddress(e.target.value)}
                  />
                </FormField>
                <FormField label={'\u00a0'}>
                  <Button variant="secondary" onClick={handleTest} disabled={!!busy}>
                    {busy === 'test' ? 'Sending…' : 'Send test message'}
                  </Button>
                </FormField>
              </div>
            </div>
          )}
        </div>

        {isAdmin && (
          <div className={styles.actionButtons}>
            {saved.smtp_server && (
              <Button variant="danger" onClick={() => setShowRemove(true)} disabled={!!busy}>
                Remove mail server
              </Button>
            )}
            <Button variant="secondary" onClick={() => setForm(toForm(saved))} disabled={!!busy}>
              Reset
            </Button>
            <Button variant="cyan" onClick={handleSave} disabled={!!busy}>
              {busy === 'save' ? 'Saving…' : 'Save Mail Server Settings'}
            </Button>
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        isOpen={showRemove}
        onClose={() => setShowRemove(false)}
        onConfirm={handleRemove}
        itemName={saved.smtp_server || ''}
        itemType="Mail Server"
        warningText="Without a mail server no sign-in or password reset codes can be sent."
      />
    </div>
  );
};

export default MailServerSettings;
