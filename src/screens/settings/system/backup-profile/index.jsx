'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import { TimePickerInput } from '@/components/ui/time-picker-input';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteBackupApi,
  downloadBackupApi,
  getBackupsApi,
  resetBackupPlanApi,
  saveBackupPlanApi,
  startBackupApi,
} from '@/networking/settings/system/backup/backup-apis';
import { formatBytes } from '@/utils/flow/formatters';
import { formatDayTime, formatTimeOfDay } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const RUNNING_REFRESH_MS = 3000;
const REFRESH_MS = 60000;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((label, value) => ({
  value,
  label,
}));
const KIND_NAMES = {
  daily: 'Daily',
  weekly: 'Weekly',
  manual: 'Started by hand',
  full: 'Started by hand',
  upgrade: 'Before an upgrade',
  restore: 'Before a restore',
};
const COLUMNS = [
  { key: 'created_at', label: 'Date' },
  { key: 'kind', label: 'Made' },
  { key: 'has_history', label: 'Content' },
  { key: 'size_bytes', label: 'Size' },
  { key: 'actions', label: 'Actions', align: 'right', width: '150px' },
];
// The same limits as on the server
const MAX_DAILY = 365;
const MAX_WEEKLY = 52;
const validateNumber = (value, max) =>
  /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max ? null : `A number from 1 to ${max}`;

const mapPlanToForm = (plan) => ({
  is_enabled: plan.is_enabled,
  start_time: plan.start_time,
  keep_daily: String(plan.keep_daily),
  has_weekly: plan.has_weekly,
  weekly_day: plan.weekly_day,
  keep_weekly: String(plan.keep_weekly),
});

const describePlan = (plan) => [
  ['Automatic backups', plan.is_enabled ? 'On' : 'Off'],
  ['Time', formatTimeOfDay(plan.start_time)],
  ['Daily backups to keep', plan.keep_daily],
  ['Weekly backup with history', plan.has_weekly ? 'On' : 'Off'],
  ['Day of the weekly backup', DAYS[plan.weekly_day].label],
  ['Weekly backups to keep', plan.keep_weekly],
];

/** What a reset changes: [setting, value now, default value] */
const getResetChanges = (plan) => {
  const defaults = describePlan(plan.defaults);
  return describePlan(plan)
    .map(([label, value], index) => [label, value, defaults[index][1]])
    .filter(([, value, defaultValue]) => value !== defaultValue);
};

const BackupProfile = () => {
  const [backups, setBackups] = useState(null); // the plan and the list of files
  const [edits, setEdits] = useState({}); // what is typed and not saved yet
  const [loadError, setLoadError] = useState('');
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [fileToRestore, setFileToRestore] = useState(null);
  const [fileToDelete, setFileToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();
  const isRunning = !!backups?.is_running;

  const applyPlan = useCallback((plan) => {
    setBackups(plan);
    setEdits({});
  }, []);

  useEffect(() => {
    getBackupsApi()
      .then(({ data }) => applyPlan(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, [applyPlan]);

  // The list, without touching what is typed in the form
  const refreshList = useCallback(
    () =>
      getBackupsApi()
        .then(({ data }) => {
          setBackups(data);
          setLoadError('');
        })
        .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.')),
    []
  );
  useEffect(() => {
    const timer = setInterval(refreshList, isRunning ? RUNNING_REFRESH_MS : REFRESH_MS);
    return () => clearInterval(timer);
  }, [refreshList, isRunning]);

  if (!backups) return <LoadError text={loadError} />;

  const savedForm = mapPlanToForm(backups);
  const form = { ...savedForm, ...edits };
  const hasChanges = JSON.stringify(form) !== JSON.stringify(savedForm);
  const dailyError = validateNumber(form.keep_daily, MAX_DAILY);
  const weeklyError = validateNumber(form.keep_weekly, MAX_WEEKLY);
  const resetChanges = getResetChanges(backups);
  const updateField = (key, value) => setEdits((prev) => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    const plan = await run('save', () =>
      saveBackupPlanApi({ ...form, keep_daily: Number(form.keep_daily), keep_weekly: Number(form.keep_weekly) })
    );
    if (!plan) return;
    applyPlan(plan);
    showSuccess('Backup plan saved.');
  };

  const handleReset = async () => {
    setIsResetOpen(false);
    const plan = await run('reset', resetBackupPlanApi);
    if (!plan) return;
    applyPlan(plan);
    showSuccess('The default backup plan is back.');
  };

  const handleStart = async (withHistory) => {
    const answer = await run('start', () => startBackupApi(withHistory));
    if (!answer) return refreshList(); // another backup may be running
    showSuccess(answer.message);
    setBackups((prev) => ({ ...prev, is_running: true }));
  };

  const handleDownload = async ({ name }) => {
    const content = await run('download', () => downloadBackupApi(name));
    if (!content) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleDelete = async () => {
    const { name } = fileToDelete;
    setFileToDelete(null);
    if (await run('delete', () => deleteBackupApi(name))) showSuccess('Backup deleted.');
    refreshList();
  };

  const renderCell = (file, { key }) => {
    switch (key) {
      case 'created_at':
        return <span title={file.name}>{formatDayTime(file.created_at)}</span>;
      case 'kind':
        return KIND_NAMES[file.kind];
      case 'has_history':
        return file.has_history ? 'Everything, with history' : 'All settings';
      case 'size_bytes':
        return formatBytes(file.size_bytes);
      default:
        return (
          <ActionCell
            actions={[
              { icon: 'mdi:backup-restore', title: 'Restore', variant: 'primary', onClick: () => setFileToRestore(file) },
              // A backup with history is too large for the browser
              ...(file.has_history
                ? []
                : [
                    {
                      icon: 'mdi:download',
                      title: 'Download',
                      variant: 'primary',
                      onClick: () => handleDownload(file),
                      disabled: !!busy,
                    },
                  ]),
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setFileToDelete(file),
                disabled: !!busy,
              },
            ]}
          />
        );
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Backup Profile</h2>
            <p className={styles.pageDescription}>
              A backup is a copy of the NMS data: settings and devices, or everything with the history. It has no pictures of
              the screens.
            </p>
            <p className={styles.pageDescription}>
              Backups are kept on this server in {backups.folder}. If its disk fails, they are lost too: Storage Profile can
              copy them to another place.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <h3 className={styles.sectionTitle}>Plan</h3>
            <div className={styles.formGrid}>
              <FormField
                label="Automatic backups"
                helpText="Every day: all settings, such as devices, users, NCM, alerts and tickets. Not the history (readings, traffic, logs and traps)."
              >
                <ToggleSwitch
                  checked={form.is_enabled}
                  onChange={(value) => updateField('is_enabled', value)}
                  showInlineLabel
                />
              </FormField>
              <FormField label="Time">
                <TimePickerInput value={form.start_time} onChange={(value) => updateField('start_time', value)} />
              </FormField>
              <FormField label="Daily backups to keep">
                <Input
                  type="number"
                  min={1}
                  max={MAX_DAILY}
                  value={form.keep_daily}
                  onChange={(e) => updateField('keep_daily', e.target.value)}
                  error={dailyError}
                />
              </FormField>
              <FormField
                label="Weekly backup with history"
                helpText="Everything, once a week, while automatic backups are on. It is large and needs enough free disk space."
              >
                <ToggleSwitch
                  checked={form.has_weekly}
                  onChange={(value) =>
                    // The number is hidden when this is off: a wrong one there would block Save
                    setEdits((prev) => ({ ...prev, has_weekly: value, keep_weekly: savedForm.keep_weekly }))
                  }
                  showInlineLabel
                />
              </FormField>
              {form.has_weekly && (
                <>
                  <FormField label="Day of the weekly backup">
                    <SelectComponent
                      className={styles.formSelect}
                      value={form.weekly_day}
                      onChange={(e) => updateField('weekly_day', Number(e.target.value))}
                      options={DAYS}
                      isClearable={false}
                    />
                  </FormField>
                  <FormField label="Weekly backups to keep">
                    <Input
                      type="number"
                      min={1}
                      max={MAX_WEEKLY}
                      value={form.keep_weekly}
                      onChange={(e) => updateField('keep_weekly', e.target.value)}
                      error={weeklyError}
                    />
                  </FormField>
                </>
              )}
            </div>
          </div>

          <div className={styles.settingsSection}>
            <div className={localStyles.listHead}>
              <h3 className={styles.sectionTitle}>Backups</h3>
              <div className={localStyles.buttons}>
                <Button variant="secondary" onClick={() => handleStart(true)} disabled={!!busy || isRunning}>
                  Back up with history
                </Button>
                <Button variant="secondary" onClick={() => handleStart(false)} disabled={!!busy || isRunning}>
                  {isRunning ? 'Backup is running…' : 'Back up settings now'}
                </Button>
              </div>
            </div>
            {backups.last_error && (
              <p className={localStyles.error}>
                The last backup failed ({formatDayTime(backups.last_error_at)}): {backups.last_error}
              </p>
            )}
            <Table
              columns={COLUMNS}
              data={backups.files}
              keyExtractor={(file) => file.name}
              renderCell={renderCell}
              emptyTitle="No backups yet"
              emptyMessage={
                backups.is_enabled ? 'The first one is made automatically, or start one now.' : 'Automatic backups are off. Start one now.'
              }
            />
            <p className={`${styles.pageDescription} ${localStyles.freeSpace}`}>
              Free disk space: {formatBytes(backups.free_bytes)}
            </p>
          </div>
        </div>

        <div className={styles.actionButtons}>
          <Button variant="secondary" onClick={() => setIsResetOpen(true)} disabled={!!busy}>
            Reset to default
          </Button>
          <Button variant="secondary" onClick={() => applyPlan(backups)} disabled={!!busy || !hasChanges}>
            Undo changes
          </Button>
          <Button variant="cyan" onClick={handleSave} disabled={!!busy || !hasChanges || !!dailyError || !!weeklyError}>
            {busy === 'save' ? 'Saving…' : 'Save Backup Plan'}
          </Button>
        </div>
      </div>

      <Modal isOpen={!!fileToRestore} onClose={() => setFileToRestore(null)} title="Restore this backup">
        {fileToRestore && (
          <div className={localStyles.stack}>
            <p className={styles.pageDescription}>
              The NMS has to stop for a short time, so this is done on the server. Run this command there; it explains what
              will happen and asks before it changes anything:
            </p>
            <code className={localStyles.command}>
              {backups.restore_command} {fileToRestore.name}
            </code>
            <p className={styles.pageDescription}>
              {fileToRestore.has_history
                ? 'The present database is kept under another name. Everything stored after the backup is not in the restored one.'
                : 'Devices, users and all other settings become what they were then. The history stays. A safety backup is made first.'}
            </p>
          </div>
        )}
      </Modal>

      <DeleteConfirmationModal
        isOpen={!!fileToDelete}
        onClose={() => setFileToDelete(null)}
        onConfirm={handleDelete}
        itemName={fileToDelete ? formatDayTime(fileToDelete.created_at) : ''}
        itemType="Backup"
        warningText="The file is deleted permanently. This cannot be undone."
      />

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset the backup plan to default?"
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
            <p>Backups that exist stay until newer ones replace them.</p>
          </>
        ) : (
          <p>The saved plan is already the default one, so nothing changes.</p>
        )}
        {hasChanges && <p>Your unsaved changes on this page are lost.</p>}
      </ConfirmModal>
    </div>
  );
};

export default BackupProfile;
