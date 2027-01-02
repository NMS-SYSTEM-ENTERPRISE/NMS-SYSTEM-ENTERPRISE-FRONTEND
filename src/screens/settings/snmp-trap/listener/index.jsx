'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getTrapListenerApi,
  updateTrapListenerApi,
} from '@/networking/settings/snmp-trap-apis';
import { formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../styles.module.css';

const REFRESH_MS = 30000;
const SECURITY_LEVELS = [
  { value: 'noAuthNoPriv', label: 'No Auth, No Priv' },
  { value: 'authNoPriv', label: 'Auth, No Priv' },
  { value: 'authPriv', label: 'Auth, Priv' },
];
const toOptions = (values) => values.map((value) => ({ value, label: value }));
const AUTH_PROTOCOLS = toOptions(['MD5', 'SHA', 'SHA-224', 'SHA-256', 'SHA-384', 'SHA-512']);
const PRIV_PROTOCOLS = toOptions(['DES', 'AES']);
const splitCommunities = (text) => text.split(/[\s,]+/).filter(Boolean);

/** The API never sends a community or password back, only whether one is saved */
const mapListenerToForm = (listener) => ({
  is_v1_v2c_enabled: listener.is_v1_v2c_enabled,
  checks_community: listener.checks_community,
  community_strings: '',
  is_v3_enabled: listener.is_v3_enabled,
  v3_user: listener.v3_user,
  v3_level: listener.v3_level,
  v3_auth_protocol: listener.v3_auth_protocol,
  v3_auth_password: '',
  v3_priv_protocol: listener.v3_priv_protocol,
  v3_priv_password: '',
});

/** What is no longer accepted after the save, for the question before it */
const getLosses = (listener, form) =>
  [
    listener.is_v1_v2c_enabled &&
      !form.is_v1_v2c_enabled &&
      'SNMP v1/v2c is switched off: traps of these versions are refused. Most devices send them.',
    form.is_v1_v2c_enabled &&
      form.checks_community &&
      (!listener.checks_community || form.community_strings.trim()) &&
      'Traps with another community than yours are refused.',
    listener.is_v3_enabled &&
      !form.is_v3_enabled &&
      'SNMP v3 is switched off: SNMPv3 traps are refused.',
  ].filter(Boolean);

const SNMPTrapListener = () => {
  const [listener, setListener] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadListener = useCallback(
    () =>
      getTrapListenerApi()
        .then(({ data }) => {
          setLoadError('');
          setListener(data);
          setForm((prev) => prev || mapListenerToForm(data)); // a refresh keeps what is being typed
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadListener();
    const timer = setInterval(loadListener, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadListener]);

  if (!form) return <LoadError text={loadError} />;

  const needsAuth = form.v3_level !== 'noAuthNoPriv';
  const needsPriv = form.v3_level === 'authPriv';
  const getPasswordError = (value, isSaved) => {
    if (value) return value.length < 8 ? 'At least 8 characters' : '';
    return isSaved ? '' : 'Required';
  };
  const errors = {
    community_strings:
      form.is_v1_v2c_enabled &&
      form.checks_community &&
      !listener.community_count &&
      !splitCommunities(form.community_strings).length &&
      'Type at least one community',
    v3_user: form.is_v3_enabled && !form.v3_user.trim() && 'Required',
    v3_auth_password:
      form.is_v3_enabled &&
      needsAuth &&
      getPasswordError(form.v3_auth_password, listener.has_v3_auth_password),
    v3_priv_password:
      form.is_v3_enabled &&
      needsPriv &&
      getPasswordError(form.v3_priv_password, listener.has_v3_priv_password),
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapListenerToForm(listener));
  const losses = getLosses(listener, form);

  const setField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  /** A switched-off part must not stop the save: what is incomplete there is left out, and the saved values stay */
  const buildPayload = () => {
    const communities = splitCommunities(form.community_strings);
    const isCommunityMissing = !communities.length && !listener.community_count;
    const getPassword = (value, isShown) => (!isShown && value.length < 8 ? '' : value);
    return {
      ...form,
      checks_community: form.checks_community && (form.is_v1_v2c_enabled || !isCommunityMissing),
      community_strings: communities,
      v3_user: form.v3_user.trim(),
      v3_auth_password: getPassword(form.v3_auth_password, form.is_v3_enabled && needsAuth),
      v3_priv_password: getPassword(form.v3_priv_password, form.is_v3_enabled && needsPriv),
    };
  };

  const handleSave = async () => {
    setIsConfirming(false);
    const saved = await run('save', () => updateTrapListenerApi(buildPayload()));
    if (!saved) return;
    setListener(saved);
    setForm(mapListenerToForm(saved));
    showSuccess('Listener settings saved. They work within a few seconds.');
  };

  const renderInput = (key, label, isOff, props = {}) => (
    <FormField label={label} required>
      <Input
        type="text"
        value={form[key]}
        onChange={(e) => setField(key, e.target.value)}
        error={!isOff && errors[key]}
        disabled={!!busy || isOff}
        {...props}
      />
    </FormField>
  );
  const renderPassword = (key, label, isSaved, isOff) =>
    renderInput(key, label, isOff, {
      type: 'password',
      placeholder: isSaved ? 'Saved. Empty = no change' : 'At least 8 characters',
      autoComplete: 'new-password',
      maxLength: 128,
    });
  const renderSelect = (key, label, options, isOff) => (
    <FormField label={label} required>
      <SelectComponent
        value={form[key]}
        onChange={(e) => setField(key, e.target.value)}
        options={options}
        isClearable={false}
        isSearchable={false}
        isDisabled={!!busy || isOff}
      />
    </FormField>
  );
  const renderSwitch = (key, label, isOff) => (
    <FormField label={label}>
      <ToggleSwitch
        checked={form[key]}
        onChange={(value) => setField(key, value)}
        disabled={!!busy || isOff}
        showInlineLabel
      />
    </FormField>
  );

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>SNMP Trap Listener</h2>
            <p className={styles.pageDescription}>
              Which traps this NMS accepts. The devices must send them to this
              server, UDP port 162.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <h3 className={localStyles.sectionTitle}>Now</h3>
            <div className={localStyles.status}>
              <div>
                {listener.is_running ? (
                  <Badge variant="success">Listening</Badge>
                ) : (
                  <Badge variant="warning">No report</Badge>
                )}
                <p className={styles.pageDescription}>
                  {listener.is_running
                    ? `UDP port ${listener.ports.join(' and ')}`
                    : 'The trap receiver does not report. Restart the NMS worker.'}
                </p>
              </div>
              <div>
                <strong>Last trap received</strong>
                <p className={styles.pageDescription}>
                  {listener.last_received_at
                    ? formatDayTime(listener.last_received_at, { seconds: true })
                    : 'None yet'}
                </p>
              </div>
              <div>
                <strong>Refused traps: {listener.refused_count.toLocaleString()}</strong>
                {listener.last_refused_at && (
                  <p className={styles.pageDescription}>
                    Last: {listener.last_refused_ip},{' '}
                    {formatDayTime(listener.last_refused_at)}. {listener.last_refused_reason}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className={styles.settingsSection}>
            <h3 className={localStyles.sectionTitle}>SNMP v1/v2c</h3>
            <div className={styles.formGrid}>
              {renderSwitch('is_v1_v2c_enabled', 'Accept v1/v2c traps')}
              {renderSwitch('checks_community', 'Check the community', !form.is_v1_v2c_enabled)}
              {form.checks_community &&
                renderInput('community_strings', 'Communities', !form.is_v1_v2c_enabled, {
                  type: 'password',
                  autoComplete: 'new-password',
                  placeholder: listener.community_count
                    ? `Saved: ${listener.community_count}. Empty = no change`
                    : 'Several: with a comma between them',
                })}
            </div>
          </div>

          <div className={styles.settingsSection}>
            <h3 className={localStyles.sectionTitle}>SNMP v3</h3>
            <div className={styles.formGrid}>
              {renderSwitch('is_v3_enabled', 'Accept v3 traps')}
              {form.is_v3_enabled && (
                <>
                  {renderInput('v3_user', 'Security User Name', false, {
                    maxLength: 32,
                    autoComplete: 'off',
                  })}
                  {renderSelect('v3_level', 'Security Level', SECURITY_LEVELS)}
                  {needsAuth && renderSelect('v3_auth_protocol', 'Authentication Protocol', AUTH_PROTOCOLS)}
                  {needsAuth &&
                    renderPassword('v3_auth_password', 'Authentication Password', listener.has_v3_auth_password)}
                  {needsPriv && renderSelect('v3_priv_protocol', 'Privacy Protocol', PRIV_PROTOCOLS)}
                  {needsPriv && renderPassword('v3_priv_password', 'Privacy Password', listener.has_v3_priv_password)}
                </>
              )}
            </div>
            <p className={`${styles.pageDescription} ${localStyles.note}`}>
              All devices use the same port, whatever their version. Every device
              that sends v3 traps must have this user, level and passwords.
            </p>
          </div>
        </div>

        <div className={styles.actionButtons}>
          <Button
            variant="secondary"
            onClick={() => setForm(mapListenerToForm(listener))}
            disabled={!!busy || !hasChanges}
          >
            Undo changes
          </Button>
          <Button
            variant="cyan"
            onClick={() => (losses.length ? setIsConfirming(true) : handleSave())}
            disabled={!!busy || !hasChanges || hasErrors}
          >
            {busy ? 'Saving…' : 'Save Listener Settings'}
          </Button>
        </div>
      </div>

      <ConfirmModal
        isOpen={isConfirming}
        title="Accept fewer traps?"
        confirmText="Save"
        danger
        onConfirm={handleSave}
        onClose={() => setIsConfirming(false)}
      >
        <ul>
          {losses.map((loss) => (
            <li key={loss} className={localStyles.warning}>
              {loss}
            </li>
          ))}
        </ul>
        <p>
          Refused traps are not stored and open no alert. This page shows how
          many were refused, and the last sender.
        </p>
      </ConfirmModal>
    </div>
  );
};

export default SNMPTrapListener;
