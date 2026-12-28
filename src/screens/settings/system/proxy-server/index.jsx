'use client';

import { Choice } from '@/components/features/settings/shared/choice';
import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError } from '@/components/features/settings/shared/load-error';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useFormValidation } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import {
  getProxyServerApi,
  resetProxyServerApi,
  saveProxyServerApi,
  testProxyServerApi,
} from '@/networking/settings/system/proxy-server/proxy-server-apis';
import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

// The same limits as on the server
const createRangeValidator = (min, max) => (value) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max ? null : `A number from ${min} to ${max}`;

/** The API never sends the password back, only whether it is saved */
const mapProxyToForm = (proxy) => ({
  proxy_server_enable: proxy.proxy_server_enable,
  proxy_server: proxy.proxy_server,
  proxy_server_port: String(proxy.proxy_server_port),
  timeout: String(proxy.timeout),
  proxy_type: proxy.proxy_type,
  authentication_requires: proxy.authentication_requires,
  username: proxy.username,
  password: '',
});

const describeProxy = (proxy) => [
  ['Use the proxy', proxy.proxy_server_enable ? 'On' : 'Off'],
  ['Proxy Server', proxy.proxy_server || 'Empty'],
  ['Proxy Server Port', proxy.proxy_server_port],
  ['Proxy Type', proxy.proxy_type],
  ['Timeout', `${proxy.timeout} seconds`],
  ['The proxy needs a login', proxy.authentication_requires ? 'On' : 'Off'],
  ['User Name', proxy.username || 'Empty'],
  ['Password', proxy.has_password ? 'Saved' : 'Empty'],
];

/** What a reset changes: [setting, value now, default value] */
const getResetChanges = (proxy) => {
  const defaults = describeProxy(proxy.defaults);
  return describeProxy(proxy)
    .map(([label, value], index) => [label, value, defaults[index][1]])
    .filter(([, value, defaultValue]) => value !== defaultValue);
};

const ProxyServerSettings = () => {
  const [savedProxy, setSavedProxy] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isResetOpen, setIsResetOpen] = useState(false);
  const { busy, run } = useRequest(); // busy: 'save', 'test' or 'reset'
  const { showSuccess } = useToast();

  const applyProxy = useCallback((proxy) => {
    setSavedProxy(proxy);
    setForm(mapProxyToForm(proxy));
  }, []);

  useEffect(() => {
    getProxyServerApi()
      .then(({ data }) => applyProxy(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, [applyProxy]);

  const needsPassword = form?.authentication_requires && form.proxy_type !== 'Socks4'; // Socks4 has a user name only
  // A saved password belongs to the server and user it was typed for
  const hasSavedPassword =
    !!savedProxy?.has_password &&
    ['proxy_server', 'username'].every((key) => savedProxy[key] === form[key].trim());

  const rules = useMemo(
    () => ({
      proxy_server: (value) => {
        if (!value?.trim()) return 'The proxy server is required';
        return /[\s/@]/.test(value.trim()) ? 'Only the name or IP address, without http://' : null;
      },
      proxy_server_port: createRangeValidator(1, 65535),
      timeout: createRangeValidator(1, 120),
      username: (value) => (form?.authentication_requires && !value?.trim() ? 'The user name is required' : null),
      password: (value) => (needsPassword && !hasSavedPassword && !value ? 'The password is required' : null),
    }),
    [form?.authentication_requires, needsPassword, hasSavedPassword]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, rules, { isActive: !!form });

  if (!form) return <LoadError text={loadError} />;

  const hasChanges = JSON.stringify(form) !== JSON.stringify(mapProxyToForm(savedProxy));
  const resetChanges = getResetChanges(savedProxy);
  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const renderInput = (key, props = {}) => (
    <Input
      type="text"
      value={form[key]}
      onChange={(e) => updateField(key, e.target.value)}
      onBlur={() => handleBlur(key)}
      error={getFieldError(key)}
      {...props}
    />
  );

  const buildPayload = () => ({
    ...form,
    proxy_server: form.proxy_server.trim(),
    proxy_server_port: Number(form.proxy_server_port),
    timeout: Number(form.timeout),
    username: form.username.trim(),
  });

  const handleSave = async () => {
    if (!validateAll()) return;
    const proxy = await run('save', () => saveProxyServerApi(buildPayload()));
    if (!proxy) return;
    applyProxy(proxy);
    showSuccess(proxy.proxy_server_enable ? 'Proxy saved. It is on.' : 'Proxy saved. It is off.');
  };

  const handleTest = async () => {
    if (!validateAll()) return;
    const answer = await run('test', () => testProxyServerApi(buildPayload()));
    if (answer) showSuccess(answer.message);
  };

  const handleReset = async () => {
    setIsResetOpen(false);
    const proxy = await run('reset', resetProxyServerApi);
    if (!proxy) return;
    applyProxy(proxy);
    showSuccess('The default proxy settings are back.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Proxy Server Settings</h2>
            <p className={styles.pageDescription}>
              For a server that reaches the internet only through a proxy. Mail and SMS use it when &quot;Use Proxy
              Server&quot; is on in their settings. Devices, vCenters and LDAP servers are always reached directly.
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <div className={styles.formGrid}>
              <FormField label="Use the proxy">
                <ToggleSwitch
                  checked={form.proxy_server_enable}
                  onChange={(value) => updateField('proxy_server_enable', value)}
                  showInlineLabel
                />
              </FormField>
              <FormField label="Proxy Type" required helpText="Ask the network administrator. Most proxies are HTTP.">
                <Choice
                  options={['HTTP', 'Socks4', 'Socks5']}
                  value={form.proxy_type}
                  onChange={(value) => updateField('proxy_type', value)}
                />
              </FormField>
              <FormField label="Proxy Server" required>
                {renderInput('proxy_server', { placeholder: 'e.g. proxy.company.com' })}
              </FormField>
              <FormField label="Proxy Server Port" required>
                {renderInput('proxy_server_port')}
              </FormField>
              <FormField label="Timeout (seconds)" required>
                {renderInput('timeout')}
              </FormField>
              <FormField label="The proxy needs a login">
                <ToggleSwitch
                  checked={form.authentication_requires}
                  onChange={(value) => updateField('authentication_requires', value)}
                  showInlineLabel
                />
              </FormField>
              {form.authentication_requires && (
                <FormField label="User Name" required>
                  {renderInput('username', { autoComplete: 'off' })}
                </FormField>
              )}
              {needsPassword && (
                <FormField label="Password" required={!hasSavedPassword}>
                  {renderInput('password', {
                    type: 'password',
                    placeholder: hasSavedPassword ? 'Saved. Empty = no change' : '',
                    autoComplete: 'new-password',
                  })}
                </FormField>
              )}
            </div>
          </div>
        </div>

        <div className={styles.actionButtons}>
          <Button variant="secondary" onClick={handleTest} disabled={!!busy}>
            {busy === 'test' ? 'Testing…' : 'Test proxy'}
          </Button>
          <Button variant="secondary" onClick={() => setIsResetOpen(true)} disabled={!!busy}>
            Reset to default
          </Button>
          <Button variant="secondary" onClick={() => applyProxy(savedProxy)} disabled={!!busy || !hasChanges}>
            Undo changes
          </Button>
          <Button variant="cyan" onClick={handleSave} disabled={!!busy || !hasChanges}>
            {busy === 'save' ? 'Saving…' : 'Save Proxy Server Settings'}
          </Button>
        </div>
      </div>

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset proxy settings to default?"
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
            <p>Mail and SMS then connect without a proxy.</p>
          </>
        ) : (
          <p>The saved settings are already the default ones, so nothing changes.</p>
        )}
        {hasChanges && <p>Your unsaved changes on this page are lost.</p>}
      </ConfirmModal>
    </div>
  );
};

export default ProxyServerSettings;
