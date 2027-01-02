'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { enrollDevicesApi, testConnectionApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminOnly, FormRow } from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';

/** Enroll or test-connection modal: login profile or direct credentials. */
export const EnrollModal = ({ request, profileOptions, onClose, onDone }) => {
  const [mode, setMode] = useState('profile');
  const [form, setForm] = useState({
    credential_profile_id: '',
    connection_method: '',
    port: '',
    username: '',
    password: '',
    secret: '',
    auto_enroll: false,
  });
  const [running, setRunning] = useState(false);
  // Enrolling changes NCM state: list exactly what will change before it runs
  const [review, setReview] = useState(null);
  const isTest = request.mode === 'test';
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const enrollChanges = () => {
    const profileLabel = profileOptions.find(
      (o) => String(o.value) === String(form.credential_profile_id)
    )?.label;
    const using =
      mode === 'direct'
        ? `direct credentials (user ${form.username}, ${form.connection_method || 'protocol from vendor'}${form.port ? `:${form.port}` : ''})`
        : profileLabel
          ? `login profile ${profileLabel}`
          : 'the credentials already stored for each device';
    return [
      isTest
        ? `Test ${request.label} with ${using}; every device that passes is enrolled`
        : `Enroll ${request.label} with ${using}`,
      'Each device that logs in: NCM status → ACTIVE, and its running configuration is stored as a backup version (a new version only if it differs from the latest stored one)',
      mode === 'direct'
        ? 'Each enrolled device stores these credentials (password encrypted) and uses them for scheduled backups'
        : profileLabel
          ? `Each enrolled device is linked to ${profileLabel}; that protocol and port are used for its backups`
          : null,
      'A device that fails: NCM status → ERROR; the tried credentials are not linked to it',
      'Devices that are already active are left unchanged',
      'Nothing is changed on the devices themselves (read-only: login + show running-config)',
    ];
  };

  const submit = async () => {
    const body = { device_ids: request.deviceIds };
    if (mode === 'profile') {
      if (!form.credential_profile_id && !isTest)
        return toast.error('Choose a login profile');
      if (form.credential_profile_id)
        body.credential_profile_id = form.credential_profile_id;
    } else {
      if (!form.username || !form.password)
        return toast.error('Username and password are required');
      Object.assign(body, {
        username: form.username,
        password: form.password,
        secret: form.secret || undefined,
        connection_method: form.connection_method || undefined,
        port: form.port ? Number(form.port) : undefined,
      });
    }
    if (isTest) body.auto_enroll = form.auto_enroll;
    if ((!isTest || form.auto_enroll) && !review) {
      setReview(enrollChanges());
      return;
    }

    setRunning(true);
    try {
      const res = isTest
        ? await testConnectionApi(body)
        : await enrollDevicesApi(body);
      const rows = res.results || [res];
      const ok = rows.filter((r) => r.success).length;
      toast[ok === rows.length ? 'success' : ok ? 'warning' : 'error'](
        `${isTest ? 'Connection test' : 'Enrollment'}: ${ok}/${rows.length} succeeded`
      );
      onDone({
        title: isTest ? 'Connection test results' : 'Enrollment results',
        rows,
      });
    } catch (e) {
      toast.error(
        errorMessage(e, isTest ? 'Connection test failed' : 'Enrollment failed')
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={running ? undefined : onClose}
      title={`${isTest ? 'Test connection' : 'Enroll'} — ${request.label}`}
    >
      <div className={styles.form}>
        {review ? (
          <>
            <div className={styles.warningBanner}>
              <Icon icon="lucide:triangle-alert" width={18} />
              <span>
                Enrolling changes the NCM state of these devices. Review what
                will happen before you continue.
              </span>
            </div>
            <div>
              <div className={styles.confirmChangesTitle}>What will happen</div>
              <ul className={styles.confirmChanges}>
                {review.filter(Boolean).map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <>
            <div className={styles.checkboxRow}>
              <label className={styles.checkboxRow}>
                <input
                  type="radio"
                  checked={mode === 'profile'}
                  onChange={() => setMode('profile')}
                />{' '}
                Login profile
              </label>
              <label className={styles.checkboxRow}>
                <input
                  type="radio"
                  checked={mode === 'direct'}
                  onChange={() => setMode('direct')}
                />{' '}
                Direct credentials
              </label>
            </div>

            {mode === 'profile' ? (
              <FormRow
                label="Login profile"
                required={!isTest}
                hint={
                  isTest
                    ? 'Leave empty to use the credentials already stored for the device'
                    : 'The profile protocol and port are used for the connection'
                }
              >
                <SelectComponent
                  options={profileOptions}
                  value={form.credential_profile_id}
                  onChange={(e) => set('credential_profile_id', e.target.value)}
                  placeholder="Select profile…"
                />
              </FormRow>
            ) : (
              <div className={styles.formGrid}>
                <FormRow
                  label="Protocol"
                  hint="Auto-detected from vendor if empty"
                >
                  <select
                    className={styles.nativeSelect}
                    value={form.connection_method}
                    onChange={(e) => set('connection_method', e.target.value)}
                  >
                    <option value="">Auto</option>
                    <option value="SSH">SSH</option>
                    <option value="TELNET">Telnet</option>
                  </select>
                </FormRow>
                <FormRow label="Port" hint="22 SSH / 23 Telnet if empty">
                  <input
                    className={styles.input}
                    type="number"
                    value={form.port}
                    onChange={(e) => set('port', e.target.value)}
                  />
                </FormRow>
                <FormRow label="Username" required>
                  <input
                    className={styles.input}
                    value={form.username}
                    autoComplete="off"
                    onChange={(e) => set('username', e.target.value)}
                  />
                </FormRow>
                <FormRow label="Password" required>
                  <input
                    className={styles.input}
                    type="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => set('password', e.target.value)}
                  />
                </FormRow>
                <FormRow label="Enable secret" full>
                  <input
                    className={styles.input}
                    type="password"
                    autoComplete="new-password"
                    value={form.secret}
                    onChange={(e) => set('secret', e.target.value)}
                  />
                </FormRow>
              </div>
            )}

            {isTest && (
              <AdminOnly>
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={form.auto_enroll}
                    onChange={(e) => set('auto_enroll', e.target.checked)}
                  />
                  Enroll devices that pass the test
                </label>
              </AdminOnly>
            )}
            {!isTest && (
              <div className={`${styles.notice} ${styles.noticeInfo}`}>
                Enrollment logs in, reads the running configuration and stores
                it as a backup version (Version 1 for a new device). Nothing is
                changed on the device.
              </div>
            )}
            {isTest && !form.auto_enroll && (
              <div className={styles.hint}>
                A test changes nothing on the device. For devices that are not
                active yet it records the result (capable / unmanageable), and a
                login profile that works is linked to them.
              </div>
            )}
          </>
        )}
        {running && request.deviceIds.length > 1 && (
          <div className={styles.hint}>
            Devices are processed one by one (about 10–20 s each). Keep this
            window open.
          </div>
        )}

        <div className={styles.formActions}>
          <Button
            variant="secondary"
            onClick={review ? () => setReview(null) : onClose}
            disabled={running}
          >
            {review ? 'Back' : 'Cancel'}
          </Button>
          <Button variant="primary" onClick={submit} disabled={running}>
            {running
              ? 'Working…'
              : review
                ? isTest
                  ? 'Confirm: test and enroll'
                  : 'Confirm enroll'
                : isTest
                  ? 'Run test'
                  : 'Enroll'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
