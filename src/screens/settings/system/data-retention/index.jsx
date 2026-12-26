'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getDataRetentionApi,
  resetDataRetentionApi,
  saveDataRetentionApi,
} from '@/networking/settings/system/system-apis';
import { formatBytes } from '@/utils/flow/formatters';
import { formatDay, formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const MAX_DAYS = 3650; // as in the API
const SECTIONS = [
  {
    title: 'Monitoring',
    fields: [
      { key: 'metric_raw_days', label: 'SNMP readings (ports, storage, UPS values)', min: 2 },
      { key: 'metric_aggregated_days', label: 'Ping, CPU, memory, vCenter usage and hourly traffic totals', min: 62 },
      { key: 'flow_raw_days', label: 'Traffic flow records', min: 1 },
      { key: 'netroute_days', label: 'Traceroutes', min: 1 },
    ],
  },
  {
    title: 'Events',
    fields: [
      { key: 'log_raw_days', label: 'Device logs (syslog)', min: 1 },
      { key: 'trap_raw_days', label: 'SNMP traps', min: 1 },
      { key: 'alert_policy_days', label: 'Closed alerts and vCenter events', min: 1 },
      { key: 'audit_days', label: 'Activity logs and API request times', min: 1 },
    ],
  },
];
const FIELDS = SECTIONS.flatMap((section) => section.fields);

const mapSettingToForm = (setting) => ({
  ...Object.fromEntries(FIELDS.map(({ key }) => [key, String(setting[key])])),
  auto_delete: setting.auto_delete,
});

const validateDays = ({ min }, value) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= MAX_DAYS
    ? null
    : `A number from ${min} to ${MAX_DAYS}`;

const DataRetention = () => {
  const [savedSetting, setSavedSetting] = useState(null);
  const [form, setForm] = useState(null);
  const [expiredFields, setExpiredFields] = useState(null); // fields with data that would be deleted; null: the window is closed
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();

  const applySetting = useCallback((setting) => {
    setSavedSetting(setting);
    setForm(mapSettingToForm(setting));
  }, []);

  useEffect(() => {
    getDataRetentionApi()
      .then(({ data }) => applySetting(data))
      .catch((error) => showError(error?.detail || 'The data retention settings could not be loaded.'));
  }, [applySetting, showError]);

  if (!form) return null;

  const isValid = FIELDS.every((field) => !validateDays(field, form[field.key]));
  const hasChanges = JSON.stringify(form) !== JSON.stringify(mapSettingToForm(savedSetting));

  const saveSetting = async () => {
    setExpiredFields(null);
    const values = Object.fromEntries(FIELDS.map(({ key }) => [key, Number(form[key])]));
    const setting = await run('save', () => saveDataRetentionApi({ ...values, auto_delete: form.auto_delete }));
    if (!setting) return;
    applySetting(setting);
    showSuccess('Data retention saved.');
  };

  const handleSave = () => {
    if (!form.auto_delete) return saveSetting();
    const isTooOld = ({ key }) =>
      savedSetting.stored[key].oldest && Date.now() - new Date(savedSetting.stored[key].oldest) > Number(form[key]) * 86400000;
    setExpiredFields(FIELDS.filter(isTooOld));
  };

  const handleReset = async () => {
    const setting = await run('reset', resetDataRetentionApi);
    if (!setting) return;
    applySetting(setting);
    showSuccess('The default days are back. Automatic deletion is off.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Data Retention</h2>
            <p className={styles.pageDescription}>
              How many days each kind of data is kept. Logs, traps and alerts that are older are hidden from the screens;
              data is deleted only when automatic deletion is on.
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          {SECTIONS.map(({ title, fields }) => (
            <div key={title} className={styles.settingsSection}>
              <h3 className={styles.sectionTitle}>{title}</h3>
              <div className={styles.formGrid}>
                {fields.map((field) => {
                  const { oldest, size_bytes: size } = savedSetting.stored[field.key];
                  return (
                    <FormField
                      key={field.key}
                      label={`${field.label}, days`}
                      helpText={oldest ? `Stored now: ${formatBytes(size)}, since ${formatDay(oldest)}` : 'Nothing stored yet'}
                    >
                      <Input
                        type="number"
                        min={field.min}
                        max={MAX_DAYS}
                        value={form[field.key]}
                        onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                        error={validateDays(field, form[field.key])}
                        disabled={!isAdmin}
                      />
                    </FormField>
                  );
                })}
              </div>
            </div>
          ))}

          <div className={styles.settingsSection}>
            <h3 className={styles.sectionTitle}>Automatic deletion</h3>
            <FormField
              helpText={
                savedSetting.last_cleanup_at
                  ? `Last cleanup: ${formatDayTime(savedSetting.last_cleanup_at)}`
                  : 'Every hour, data older than the days above is deleted. Open alerts and alerts with a ticket stay.'
              }
            >
              <ToggleSwitch
                checked={form.auto_delete}
                onChange={(auto_delete) => setForm({ ...form, auto_delete })}
                disabled={!isAdmin}
                label="Delete old data automatically"
                showInlineLabel
              />
            </FormField>
          </div>
        </div>

        {isAdmin && (
          <div className={styles.actionButtons}>
            <Button variant="secondary" onClick={handleReset} disabled={!!busy}>
              Reset to defaults
            </Button>
            <Button variant="cyan" onClick={handleSave} disabled={!!busy || !hasChanges || !isValid}>
              {busy === 'save' ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!expiredFields}
        title="Delete old data automatically?"
        confirmText="Save and delete old data"
        danger
        onConfirm={saveSetting}
        onClose={() => setExpiredFields(null)}
      >
        {expiredFields?.length ? (
          <>
            <p>Within an hour this data is deleted:</p>
            <ul>
              {expiredFields.map(({ key, label }) => (
                <li key={key}>
                  {label}: older than {form[key]} {form[key] === '1' ? 'day' : 'days'} (stored since{' '}
                  {formatDay(savedSetting.stored[key].oldest)})
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>Nothing is older than these limits today. From now on, older data is deleted every hour.</p>
        )}
        <p>Deleted data cannot be brought back.</p>
      </ConfirmModal>
    </div>
  );
};

export default DataRetention;
