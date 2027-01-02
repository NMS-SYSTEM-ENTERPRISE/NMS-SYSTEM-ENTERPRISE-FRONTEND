'use client';

import { Choice } from '@/components/features/settings/shared/choice';
import { LoadError } from '@/components/features/settings/shared/load-error';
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

const DEFAULT_PORTS = { None: '25', TLS: '587', SSL: '465' }; // the usual port of each security type
const isEmail = (value) => /^[^@\s]+@[^@\s]+$/.test((value || '').trim());

/** An empty user name: the from address signs in */
const getLoginName = ({ user_name, from_email }) => (user_name || '').trim() || (from_email || '').trim();

/** The API never sends passwords back, only whether they are saved */
const mapServerToForm = (server) => ({
  smtp_server: server.smtp_server || '',
  smtp_server_port: String(server.smtp_server_port || DEFAULT_PORTS[server.security_type]),
  security_type: server.security_type,
  authentication_requires: server.authentication_requires,
  authentication_type: server.authentication_type,
  from_email: server.from_email || '',
  user_name: server.user_name || '',
  password: '',
  oauth2_tenant_id: server.oauth2_tenant_id || '',
  oauth2_client_id: server.oauth2_client_id || '',
  oauth2_client_secret: '',
  use_proxy_server: server.use_proxy_server,
  verify_certificate: server.verify_certificate,
});

const MailServerSettings = () => {
  const [savedServer, setSavedServer] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [testAddress, setTestAddress] = useState('');
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest(); // busy: 'save', 'test' or 'remove'
  const { showSuccess, showError } = useToast();

  const applyServer = useCallback((server) => {
    setSavedServer(server);
    setForm(mapServerToForm(server));
  }, []);

  useEffect(() => {
    getMailServerApi()
      .then(({ data }) => applyServer(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, [applyServer]);

  const usesOAuth = form?.authentication_requires && form.authentication_type === 'OAuth2.0';
  const usesPassword = form?.authentication_requires && !usesOAuth;
  // A saved password belongs to the server and user it was typed for
  const isSameLogin =
    !!savedServer &&
    getLoginName(savedServer) === getLoginName(form) &&
    ['smtp_server', 'oauth2_tenant_id', 'oauth2_client_id'].every(
      (key) => (savedServer[key] || '') === form[key].trim()
    );
  const hasSavedPassword = isSameLogin && savedServer.has_password;
  const hasSavedSecret = isSameLogin && savedServer.has_oauth2_client_secret;

  const rules = useMemo(
    () => ({
      smtp_server: required('The SMTP server is required'),
      smtp_server_port: (value) => (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535 ? null : 'A number from 1 to 65535'),
      from_email: (value) => (isEmail(value) ? null : 'Enter an e-mail address'),
      password: (value) => (usesPassword && !hasSavedPassword && !value ? 'The password is required' : null),
      oauth2_tenant_id: (value) => (usesOAuth && !value?.trim() ? 'The tenant ID is required' : null),
      oauth2_client_id: (value) => (usesOAuth && !value?.trim() ? 'The client ID is required' : null),
      oauth2_client_secret: (value) => (usesOAuth && !hasSavedSecret && !value ? 'The client secret is required' : null),
    }),
    [usesPassword, usesOAuth, hasSavedPassword, hasSavedSecret]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, rules, { isActive: !!form });

  if (!form) return <LoadError text={loadError} />;

  const hasChanges = JSON.stringify(form) !== JSON.stringify(mapServerToForm(savedServer));
  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => handleBlur(key)}
      error={getFieldError(key)}
      disabled={!isAdmin}
      {...props}
    />
  );

  const buildPayload = () => ({
    ...form,
    smtp_server: form.smtp_server.trim(),
    smtp_server_port: Number(form.smtp_server_port),
    from_email: form.from_email.trim(),
  });

  const handleSave = async () => {
    if (!validateAll()) return;
    const server = await run('save', () => saveMailServerApi(buildPayload()));
    if (!server) return;
    applyServer(server);
    showSuccess('Mail server saved.');
  };

  const handleTest = async () => {
    if (!validateAll()) return;
    if (!isEmail(testAddress)) {
      showError('Enter the e-mail address that gets the test message.');
      return;
    }
    const response = await run('test', () => testMailServerApi({ ...buildPayload(), send_to: testAddress.trim() }));
    if (response) showSuccess(response.message);
  };

  const handleRemove = async () => {
    setShowRemoveModal(false);
    const server = await run('remove', removeMailServerApi);
    if (!server) return;
    applyServer(server);
    showSuccess('Mail server removed.');
  };

  const handleSecurityChange = (security) =>
    setForm((prev) => ({
      ...prev,
      security_type: security,
      // The usual port of the choice, unless another one was typed
      smtp_server_port: Object.values(DEFAULT_PORTS).includes(prev.smtp_server_port) ? DEFAULT_PORTS[security] : prev.smtp_server_port,
    }));

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Mail Server Settings</h2>
            <p className={styles.pageDescription}>
              The NMS sends sign-in codes, password reset codes and license requests with this server.
              {!savedServer.smtp_server &&
                (savedServer.uses_env_account
                  ? ' Nothing is set up here yet: until then the account in the .env file of this server is used.'
                  : ' No mail server is set up yet, so nothing can be sent.')}
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <div className={styles.formGrid}>
              <FormField label="SMTP Server" required>
                {renderInput('smtp_server', { placeholder: 'e.g. smtp.gmail.com' })}
              </FormField>
              <FormField label="From Email" required>
                {renderInput('from_email', { type: 'email', placeholder: 'e.g. nms@company.com' })}
              </FormField>
              <FormField label="Security Type" required>
                <Choice
                  options={['None', 'SSL', 'TLS']}
                  value={form.security_type}
                  onChange={handleSecurityChange}
                  disabled={!isAdmin}
                />
              </FormField>
              <FormField label="SMTP Server Port" required>
                {renderInput('smtp_server_port')}
              </FormField>
              <FormField
                label="Use Proxy Server"
                helpText="Only when this server reaches the mail server through a proxy. Set it up in Proxy Server Settings."
              >
                <ToggleSwitch
                  checked={form.use_proxy_server}
                  onChange={(value) => updateField('use_proxy_server', value)}
                  disabled={!isAdmin}
                  showInlineLabel
                />
              </FormField>
              {form.security_type !== 'None' && (
                <FormField
                  label="Check Certificate"
                  helpText="Keep it on. Switch it off only for a mail server with its own (self-signed) certificate."
                >
                  <ToggleSwitch
                    checked={form.verify_certificate}
                    onChange={(value) => updateField('verify_certificate', value)}
                    disabled={!isAdmin}
                    showInlineLabel
                  />
                </FormField>
              )}
              <FormField label="The server needs a login">
                <ToggleSwitch
                  checked={form.authentication_requires}
                  onChange={(value) => updateField('authentication_requires', value)}
                  disabled={!isAdmin}
                  showInlineLabel
                />
              </FormField>
              {form.authentication_requires && (
                <>
                  <FormField label="Authentication Type" helpText="OAuth2.0 is for Microsoft 365.">
                    <Choice
                      options={['Basic', 'OAuth2.0']}
                      value={form.authentication_type}
                      onChange={(value) => updateField('authentication_type', value)}
                      disabled={!isAdmin}
                    />
                  </FormField>
                  <FormField label="User Name">
                    {renderInput('user_name', { placeholder: 'Empty = the from email', autoComplete: 'off' })}
                  </FormField>
                </>
              )}
              {usesPassword && (
                <FormField label="Password" required={!hasSavedPassword}>
                  {renderInput('password', {
                    type: 'password',
                    placeholder: hasSavedPassword ? 'Saved. Empty = no change' : '',
                    autoComplete: 'new-password',
                  })}
                </FormField>
              )}
              {usesOAuth && (
                <>
                  <FormField label="Tenant ID" required>
                    {renderInput('oauth2_tenant_id')}
                  </FormField>
                  <FormField label="Client ID" required>
                    {renderInput('oauth2_client_id')}
                  </FormField>
                  <FormField label="Client Secret" required={!hasSavedSecret}>
                    {renderInput('oauth2_client_secret', {
                      type: 'password',
                      placeholder: hasSavedSecret ? 'Saved. Empty = no change' : '',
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
            {savedServer.smtp_server && (
              <Button variant="danger" onClick={() => setShowRemoveModal(true)} disabled={!!busy}>
                Remove mail server
              </Button>
            )}
            <Button variant="secondary" onClick={() => setForm(mapServerToForm(savedServer))} disabled={!!busy || !hasChanges}>
              Undo changes
            </Button>
            <Button variant="cyan" onClick={handleSave} disabled={!!busy || !hasChanges}>
              {busy === 'save' ? 'Saving…' : 'Save Mail Server Settings'}
            </Button>
          </div>
        )}
      </div>

      <DeleteConfirmationModal
        isOpen={showRemoveModal}
        onClose={() => setShowRemoveModal(false)}
        onConfirm={handleRemove}
        itemName={savedServer.smtp_server || ''}
        itemType="Mail Server"
        warningText="Without a mail server no sign-in or password reset codes can be sent."
      />
    </div>
  );
};

export default MailServerSettings;
