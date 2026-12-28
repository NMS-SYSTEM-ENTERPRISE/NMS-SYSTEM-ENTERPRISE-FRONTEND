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
  getSmsServerApi,
  resetSmsServerApi,
  saveSmsServerApi,
  testSmsServerApi,
} from '@/networking/settings/system/sms-server/sms-server-apis';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const PLACEHOLDERS = ['$$number$$', '$$message$$'];
const TEST_MESSAGE = 'Test message from SNR NetMonitor';

// The same rules as on the server
const VALIDATION_RULES = {
  sms_gateway_url: (value) => {
    const url = (value || '').trim();
    if (!url) return 'The SMS gateway URL is required';
    if (!/^https?:\/\/[^\s/?#$]+[/?]\S*$/.test(url)) return 'It must start with http:// or https:// and have no spaces';
    const missing = PLACEHOLDERS.filter((name) => !url.includes(name));
    return missing.length ? `${missing.join(' and ')} missing in the URL` : null;
  },
};

/** Digits only, with a + in front if it was typed */
const cleanNumber = (value) => (value.trim().startsWith('+') ? '+' : '') + value.replace(/\D/g, '').slice(0, 15);
const validateNumber = (value) => (/^\+?\d{10,15}$/.test(value) ? null : 'A mobile number has 10 to 15 digits');

const mapServerToForm = ({ sms_gateway_url, http_method, use_proxy_server }) => ({
  sms_gateway_url,
  http_method,
  use_proxy_server,
});

const SMSServerSettings = () => {
  const [savedServer, setSavedServer] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [test, setTest] = useState({ mobile_number: '', message: TEST_MESSAGE });
  const [numberError, setNumberError] = useState(null);
  const [answer, setAnswer] = useState(null); // what the provider answered to the last test
  const [isResetOpen, setIsResetOpen] = useState(false);
  const { busy, run } = useRequest(); // busy: 'save', 'test' or 'reset'
  const { showSuccess, showError } = useToast();

  const applyServer = useCallback((server) => {
    setSavedServer(server);
    setForm(mapServerToForm(server));
  }, []);

  useEffect(() => {
    getSmsServerApi()
      .then(({ data }) => applyServer(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, [applyServer]);

  const { getFieldError, handleBlur, validateAll } = useFormValidation(form || {}, VALIDATION_RULES, { isActive: !!form });

  if (!form) return <LoadError text={loadError} />;

  const hasChanges = JSON.stringify(form) !== JSON.stringify(mapServerToForm(savedServer));
  const isDefault = JSON.stringify(mapServerToForm(savedServer)) === JSON.stringify(mapServerToForm(savedServer.defaults));
  const buildPayload = () => ({ ...form, sms_gateway_url: form.sms_gateway_url.trim() });

  const handleSave = async () => {
    if (!validateAll()) return;
    const server = await run('save', () => saveSmsServerApi(buildPayload()));
    if (!server) return;
    applyServer(server);
    showSuccess('SMS server saved.');
  };

  const handleTest = async () => {
    const problem = validateNumber(test.mobile_number);
    setNumberError(problem);
    if (!validateAll() || problem) return;
    if (!test.message.trim()) {
      showError('Enter the text of the test message.');
      return;
    }
    setAnswer(null);
    const result = await run('test', () =>
      testSmsServerApi({ ...buildPayload(), ...test, message: test.message.trim() })
    );
    if (!result) return;
    setAnswer(result.answer || 'No text');
    showSuccess(result.message);
  };

  const handleReset = async () => {
    setIsResetOpen(false);
    const server = await run('reset', resetSmsServerApi);
    if (!server) return;
    applyServer(server);
    showSuccess('The default SMS settings are back.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>SMS Server Settings</h2>
            <p className={styles.pageDescription}>
              The web address (URL) with which your SMS provider sends a message. The NMS does not send alerts by SMS yet.
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          <div className={`${styles.settingsSection} ${localStyles.fields}`}>
            <FormField
              label="SMS Gateway URL"
              required
              helpText="Copy it from your SMS provider. Put $$number$$ in place of the mobile number and $$message$$ in place of the text. The sender name comes from the provider: if the URL has a sender ID, keep it."
            >
              <Input
                type="text"
                placeholder="https://sms.provider.com/send?key=YOUR_KEY&to=$$number$$&text=$$message$$"
                autoComplete="off"
                value={form.sms_gateway_url}
                onChange={(e) => setForm({ ...form, sms_gateway_url: e.target.value })}
                onBlur={() => handleBlur('sms_gateway_url')}
                error={getFieldError('sms_gateway_url')}
              />
            </FormField>
            <FormField
              label="Method"
              required
              helpText="As in the guide of the provider. Twilio needs POST, with the login in the URL: https://KEY:SECRET@api.twilio.com/..."
            >
              <Choice
                options={['GET', 'POST']}
                value={form.http_method}
                onChange={(http_method) => setForm({ ...form, http_method })}
              />
            </FormField>
            <FormField
              label="Use Proxy Server"
              helpText="Only when this server reaches the SMS provider through a proxy. Set it up in Proxy Server Settings."
            >
              <ToggleSwitch
                checked={form.use_proxy_server}
                onChange={(use_proxy_server) => setForm({ ...form, use_proxy_server })}
                showInlineLabel
              />
            </FormField>
          </div>

          <div className={`${styles.settingsSection} ${localStyles.fields}`}>
            <div className={styles.formGrid}>
              <FormField label="Send a test SMS to" helpText="10 to 15 digits. Most providers want the country code first, 91 for India.">
                <Input
                  type="tel"
                  inputMode="numeric"
                  placeholder="919876543210"
                  value={test.mobile_number}
                  onChange={(e) => {
                    setTest({ ...test, mobile_number: cleanNumber(e.target.value) });
                    setNumberError(null);
                  }}
                  onBlur={() => test.mobile_number && setNumberError(validateNumber(test.mobile_number))}
                  error={numberError}
                />
              </FormField>
              <FormField label="Text" helpText="In India it must be the same as a text template approved for you (DLT).">
                <Input
                  type="text"
                  maxLength={500}
                  value={test.message}
                  onChange={(e) => setTest({ ...test, message: e.target.value })}
                />
              </FormField>
            </div>
            <Button variant="secondary" onClick={handleTest} disabled={!!busy}>
              {busy === 'test' ? 'Sending…' : 'Send test SMS'}
            </Button>
            {answer && (
              <p className={styles.pageDescription}>
                Answer of the provider: {answer}
                <br />
                If no SMS arrives, the reason is usually in this answer.
              </p>
            )}
          </div>
        </div>

        <div className={styles.actionButtons}>
          <Button variant="secondary" onClick={() => setIsResetOpen(true)} disabled={!!busy}>
            Reset to default
          </Button>
          <Button variant="secondary" onClick={() => applyServer(savedServer)} disabled={!!busy || !hasChanges}>
            Undo changes
          </Button>
          <Button variant="cyan" onClick={handleSave} disabled={!!busy || !hasChanges}>
            {busy === 'save' ? 'Saving…' : 'Save SMS Server Settings'}
          </Button>
        </div>
      </div>

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset SMS settings to default?"
        confirmText="Reset to default"
        onConfirm={handleReset}
        onClose={() => setIsResetOpen(false)}
      >
        {isDefault ? (
          <p>The saved settings are already the default ones, so nothing changes.</p>
        ) : (
          <p>The saved SMS gateway URL is removed and the proxy is not used. Undo changes cannot bring them back.</p>
        )}
        {hasChanges && <p>Your unsaved changes on this page are lost.</p>}
      </ConfirmModal>
    </div>
  );
};

export default SMSServerSettings;
