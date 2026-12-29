'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError } from '@/components/features/settings/shared/load-error';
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
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import { CompressedFiles } from './compressed-files';

const SECTIONS = [
  {
    title: 'Monitoring',
    fields: [
      {
        key: 'metric_raw_days',
        label: 'SNMP readings (ports, storage, UPS values)',
      },
      {
        key: 'metric_aggregated_days',
        label: 'Ping, CPU, memory, vCenter usage and hourly traffic totals',
      },
      { key: 'flow_raw_days', label: 'Traffic flow records' },
      { key: 'netroute_days', label: 'Traceroutes' },
      {
        key: 'topology_days',
        label: 'Topology Map: links not seen any more',
        note: 'Removed after this time even when automatic deletion is off.',
      },
    ],
  },
  {
    title: 'Events',
    fields: [
      { key: 'log_raw_days', label: 'Device logs (syslog)' },
      { key: 'trap_raw_days', label: 'SNMP traps' },
      { key: 'alert_policy_days', label: 'Closed alerts and vCenter events' },
      { key: 'ticket_days', label: 'Resolved and closed tickets' },
      { key: 'audit_days', label: 'Activity logs and API request times' },
    ],
  },
];
const FIELDS = SECTIONS.flatMap((section) => section.fields);
const ARCHIVE_FIELD = { key: 'archive_days', label: 'Compressed files' };
const LABELS = Object.fromEntries(FIELDS.map(({ key, label }) => [key, label]));
const DAY_FIELDS = [...FIELDS, ARCHIVE_FIELD];

const mapSettingToForm = (setting) => ({
  ...Object.fromEntries(
    DAY_FIELDS.map(({ key }) => [key, String(setting[key])])
  ),
  auto_delete: setting.auto_delete,
  archive_deleted: setting.archive_deleted,
});

const validateDays = ({ min, max }, value) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max
    ? null
    : `A number from ${min} to ${max}`;

const DataRetention = () => {
  const [savedSetting, setSavedSetting] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [expiredFields, setExpiredFields] = useState(null); // fields with data that would be deleted; null: the window is closed
  const [isResetOpen, setIsResetOpen] = useState(false);
  const router = useRouter();
  const isAdmin = useIsAdmin();
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const applySetting = useCallback((setting) => {
    setSavedSetting(setting);
    setForm(mapSettingToForm(setting));
  }, []);

  useEffect(() => {
    getDataRetentionApi()
      .then(({ data }) => applySetting(data))
      .catch((error) =>
        setLoadError(error?.detail || error?.message || 'Please try again.')
      );
  }, [applySetting]);

  if (!form) return <LoadError text={loadError} />;

  const { database } = savedSetting;
  const isValid = DAY_FIELDS.every(
    ({ key }) => !validateDays(savedSetting.limits[key], form[key])
  );
  const resetFields = DAY_FIELDS.filter(
    ({ key }) => savedSetting[key] !== savedSetting.defaults[key]
  );
  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapSettingToForm(savedSetting));

  const saveSetting = async () => {
    setExpiredFields(null);
    const values = Object.fromEntries(
      DAY_FIELDS.map(({ key }) => [key, Number(form[key])])
    );
    const setting = await run('save', () =>
      saveDataRetentionApi({ ...form, ...values })
    );
    if (!setting) return;
    applySetting(setting);
    showSuccess('Data retention saved.');
  };

  const handleSave = () => {
    if (!form.auto_delete) return saveSetting();
    const isTooOld = ({ key }) =>
      savedSetting.stored[key].oldest &&
      Date.now() - new Date(savedSetting.stored[key].oldest) >
        Number(form[key]) * 86400000;
    setExpiredFields(FIELDS.filter(isTooOld));
  };

  const handleReset = async () => {
    setIsResetOpen(false);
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
              How many days each kind of data is kept. Device logs, traps and
              closed alerts that are older are hidden from the screens. Data is
              deleted only when automatic deletion is on. Items deleted with a
              Delete button are in the Recycle Bin.
            </p>
            <p className={styles.pageDescription}>
              Database: {formatBytes(database.size_bytes)}.
              {database.free_bytes !== null &&
                ` Free disk space: ${formatBytes(database.free_bytes)}.`}
              {!savedSetting.auto_delete &&
                ' Automatic deletion is off, so the database keeps growing.'}
            </p>
          </div>
          {isAdmin && (
            <div className={styles.headerActions}>
              <Button
                variant="secondary"
                onClick={() => router.push('/settings/system/recycle-bin')}
              >
                Recycle Bin
              </Button>
            </div>
          )}
        </div>

        <div className={styles.settingsFormPanel}>
          {SECTIONS.map(({ title, fields }) => (
            <div key={title} className={styles.settingsSection}>
              <h3 className={styles.sectionTitle}>{title}</h3>
              <div className={styles.formGrid}>
                {fields.map((field) => {
                  const { oldest, size_bytes: size } =
                    savedSetting.stored[field.key];
                  const limits = savedSetting.limits[field.key];
                  const storedText = oldest
                    ? `Stored now: ${formatBytes(size)}, since ${formatDay(oldest)}.`
                    : 'Nothing stored yet.';
                  return (
                    <FormField
                      key={field.key}
                      label={`${field.label}, days`}
                      helpText={[storedText, field.note]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <Input
                        type="number"
                        min={limits.min}
                        max={limits.max}
                        value={form[field.key]}
                        onChange={(e) =>
                          setForm({ ...form, [field.key]: e.target.value })
                        }
                        error={validateDays(limits, form[field.key])}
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
                savedSetting.auto_delete && savedSetting.last_cleanup_error
                  ? `The last cleanup failed: ${savedSetting.last_cleanup_error}`
                  : savedSetting.last_cleanup_at
                    ? `Last complete cleanup: ${formatDayTime(savedSetting.last_cleanup_at)}`
                    : 'Every hour, data older than the days above is deleted. Open alerts, open tickets and alerts with a ticket stay.'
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
            <div className={styles.formGrid}>
              <FormField helpText="Written before the data is deleted. If a file cannot be written, nothing is deleted.">
                <ToggleSwitch
                  checked={form.archive_deleted}
                  onChange={(archive_deleted) =>
                    setForm({ ...form, archive_deleted })
                  }
                  disabled={!isAdmin}
                  label="Save deleted data to compressed files"
                  showInlineLabel
                />
              </FormField>
              <FormField
                label={`${ARCHIVE_FIELD.label}, days`}
                helpText="Older files are removed while automatic deletion is on."
              >
                <Input
                  type="number"
                  min={savedSetting.limits.archive_days.min}
                  max={savedSetting.limits.archive_days.max}
                  value={form.archive_days}
                  onChange={(e) =>
                    setForm({ ...form, archive_days: e.target.value })
                  }
                  error={validateDays(
                    savedSetting.limits.archive_days,
                    form.archive_days
                  )}
                  disabled={!isAdmin}
                />
              </FormField>
            </div>
          </div>

          <CompressedFiles
            initialArchive={savedSetting.archive}
            labels={LABELS}
            isAdmin={isAdmin}
          />
        </div>

        {isAdmin && (
          <div className={styles.actionButtons}>
            <Button
              variant="secondary"
              onClick={() => setIsResetOpen(true)}
              disabled={!!busy}
            >
              Reset to default
            </Button>
            <Button
              variant="secondary"
              onClick={() => applySetting(savedSetting)}
              disabled={!!busy || !hasChanges}
            >
              Undo changes
            </Button>
            <Button
              variant="cyan"
              onClick={handleSave}
              disabled={!!busy || !hasChanges || !isValid}
            >
              {busy === 'save' ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset data retention to default?"
        confirmText="Reset to default"
        onConfirm={handleReset}
        onClose={() => setIsResetOpen(false)}
      >
        {resetFields.length ||
        savedSetting.auto_delete ||
        !savedSetting.archive_deleted ? (
          <>
            <p>These settings change at once:</p>
            <ul>
              {resetFields.map(({ key, label }) => (
                <li key={key}>
                  {label}: {savedSetting[key]} days now,{' '}
                  {savedSetting.defaults[key]} after the reset
                </li>
              ))}
              {savedSetting.auto_delete && (
                <li>Automatic deletion: On now, Off after the reset</li>
              )}
              {!savedSetting.archive_deleted && (
                <li>
                  Save deleted data to compressed files: Off now, On after the
                  reset
                </li>
              )}
            </ul>
            <p>
              No data is deleted. Logs, traps and alerts older than the new days
              are hidden from the screens.
            </p>
          </>
        ) : (
          <p>
            The saved settings are already the default ones, so nothing changes.
          </p>
        )}
        {hasChanges && <p>Your unsaved changes on this page are lost.</p>}
      </ConfirmModal>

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
                  {label}: older than {form[key]}{' '}
                  {form[key] === '1' ? 'day' : 'days'} (stored since{' '}
                  {formatDay(savedSetting.stored[key].oldest)})
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>
            Nothing is older than these limits today. From now on, older data is
            deleted every hour.
          </p>
        )}
        <p>
          {form.archive_deleted
            ? `The deleted data is saved to compressed files, which stay ${form.archive_days} days and can be restored.`
            : 'Deleted data cannot be brought back.'}
        </p>
      </ConfirmModal>
    </div>
  );
};

export default DataRetention;
