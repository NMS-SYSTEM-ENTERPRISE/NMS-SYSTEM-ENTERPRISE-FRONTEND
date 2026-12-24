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
import { formatBytes } from '@/utils/flow/look';
import { formatDay, formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const MAX_DAYS = 3650; // as in the API
const SECTIONS = [
  {
    title: 'Monitoring',
    fields: [
      { key: 'metric_raw_days', label: 'SNMP readings (ports, storage, UPS values)', min: 2 },
      { key: 'metric_aggregated_days', label: 'Ping, CPU, memory and vCenter usage', min: 62 },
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
      { key: 'audit_days', label: 'Activity logs', min: 1 },
    ],
  },
];
const FIELDS = SECTIONS.flatMap((section) => section.fields);

const toForm = (setting) => ({
  ...Object.fromEntries(FIELDS.map(({ key }) => [key, String(setting[key])])),
  auto_delete: setting.auto_delete,
});

const problem = ({ min }, value) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= MAX_DAYS
    ? null
    : `A number from ${min} to ${MAX_DAYS}`;

const DataRetention = () => {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [askFirst, setAskFirst] = useState(null); // the fields with data that would be deleted
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();

  const show = useCallback((setting) => {
    setSaved(setting);
    setForm(toForm(setting));
  }, []);

  useEffect(() => {
    getDataRetentionApi()
      .then(({ data }) => show(data))
      .catch((error) => showError(error?.detail || 'The data retention settings could not be loaded.'));
  }, [show, showError]);

  if (!form) return null;

  const valid = FIELDS.every((field) => !problem(field, form[field.key]));
  const changed = JSON.stringify(form) !== JSON.stringify(toForm(saved));

  const save = async () => {
    setAskFirst(null);
    const values = Object.fromEntries(FIELDS.map(({ key }) => [key, Number(form[key])]));
    const setting = await run('save', () => saveDataRetentionApi({ ...values, auto_delete: form.auto_delete }));
    if (!setting) return;
    show(setting);
    showSuccess('Data retention saved.');
  };

  const handleSave = () => {
    if (!form.auto_delete) return save();
    const isTooOld = ({ key }) =>
      saved.stored[key].oldest && Date.now() - new Date(saved.stored[key].oldest) > Number(form[key]) * 86400000;
    setAskFirst(FIELDS.filter(isTooOld));
  };

  const handleReset = async () => {
    const setting = await run('reset', resetDataRetentionApi);
    if (!setting) return;
    show(setting);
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
                  const { oldest, size_bytes: size } = saved.stored[field.key];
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
                        error={problem(field, form[field.key])}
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
                saved.last_cleanup_at
                  ? `Last cleanup: ${formatDayTime(saved.last_cleanup_at)}`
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
            <Button variant="cyan" onClick={handleSave} disabled={!!busy || !changed || !valid}>
              {busy === 'save' ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!askFirst}
        title="Delete old data automatically?"
        confirmText="Save and delete old data"
        danger
        onConfirm={save}
        onClose={() => setAskFirst(null)}
      >
        {askFirst?.length ? (
          <>
            <p>Within an hour this data is deleted:</p>
            <ul>
              {askFirst.map(({ key, label }) => (
                <li key={key}>
                  {label}: older than {form[key]} {form[key] === '1' ? 'day' : 'days'} (stored since{' '}
                  {formatDay(saved.stored[key].oldest)})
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
