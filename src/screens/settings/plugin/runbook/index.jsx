'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import {
  deleteRunbookApi,
  getRunbooksApi,
  runRunbookApi,
} from '@/networking/settings/runbook-apis';
import { formatDayTime } from '@/utils/time';
import { useState } from 'react';
import { LogListPage } from '../../log/log-list-page';
import { useLogItems } from '../../log/use-log-items';
import styles from '../../shared-settings-styles.module.css';
import listStyles from '../../snmp-trap/styles.module.css';
import { RunResults } from './run-results';
import { describeRun, RunBadge } from './run-status';
import { RunbookForm } from './runbook-form';
import { describeSchedule } from './schedule-text';
import { useRefresh } from './use-refresh';

const REFRESH_MS = 60000;
const REFRESH_WHILE_RUNNING_MS = 4000;
const SHOWN_COMMANDS = 2;
const COLUMNS = [
  { key: 'name', label: 'Runbook Name', width: '22%' },
  { key: 'last_run', label: 'Last Run' },
  { key: 'device_ids', label: 'Devices', width: '100px' },
  { key: 'schedule', label: 'Schedule', width: '19%' },
  { key: 'commands', label: 'Commands', width: '20%' },
  { key: 'actions', label: 'Actions', align: 'right', width: '170px' },
];
const LABELS = {
  button: 'Create Runbook',
  search: 'Search name, description or command',
  emptyTitle: 'No runbooks yet',
  emptyMessage: 'Create one to read the same things from many devices at once.',
};

const isOpenRun = (run) => !!run && !run.finished_at;

const RunbookPlugin = () => {
  const { data, loadError, isBusy, load, change } = useLogItems(getRunbooksApi);
  const [openForm, setOpenForm] = useState(null); // { runbook }, null for a new one
  const [runbookToRun, setRunbookToRun] = useState(null);
  const [runbookToDelete, setRunbookToDelete] = useState(null);
  const [shownRunbook, setShownRunbook] = useState(null); // its results

  const isRunning = data?.items.some(({ last_run }) => isOpenRun(last_run));
  useRefresh(load, isRunning ? REFRESH_WHILE_RUNNING_MS : REFRESH_MS);

  if (!data) return <LoadError text={loadError} />;

  const handleSaved = () => {
    setOpenForm(null);
    load();
  };
  const handleRun = async () => {
    setRunbookToRun(null);
    await change(() => runRunbookApi(runbookToRun.id));
  };
  const handleDelete = async () => {
    setRunbookToDelete(null);
    await change(() => deleteRunbookApi(runbookToDelete.id));
  };

  const renderLastRun = (run) => {
    if (!run) return 'Never';
    return (
      <>
        <RunBadge run={run} />
        <p className={styles.pageDescription}>{describeRun(run)}</p>
        <p className={styles.pageDescription}>
          {formatDayTime(run.started_at || run.requested_at)}
        </p>
      </>
    );
  };

  const renderCell = (runbook, { key }) => {
    const { commands, last_run } = runbook;
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{runbook.name}</span>
            {runbook.description && (
              <p className={styles.pageDescription}>{runbook.description}</p>
            )}
          </>
        );
      case 'last_run':
        return renderLastRun(last_run);
      case 'device_ids':
        return runbook.device_ids.length.toLocaleString();
      case 'schedule':
        return (
          <>
            {describeSchedule(runbook)}
            {runbook.next_run_at && (
              <p className={styles.pageDescription}>
                Next: {formatDayTime(runbook.next_run_at)}
              </p>
            )}
          </>
        );
      case 'commands':
        return (
          <span className={listStyles.oid} title={commands.join('\n')}>
            {commands.slice(0, SHOWN_COMMANDS).join(', ')}
            {commands.length > SHOWN_COMMANDS && ` and ${commands.length - SHOWN_COMMANDS} more`}
          </span>
        );
      default:
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:play',
                title: 'Run now',
                onClick: () => setRunbookToRun(runbook),
                disabled: isBusy || isOpenRun(last_run),
              },
              {
                icon: 'mdi:eye-outline',
                title: last_run ? 'Results' : 'No results yet',
                onClick: () => setShownRunbook(runbook),
                disabled: !last_run,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ runbook }),
                disabled: isBusy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setRunbookToDelete(runbook),
                disabled: isBusy,
              },
            ]}
          />
        );
    }
  };

  return (
    <LogListPage
      loadError={loadError}
      title="Runbook"
      description="Reads the same things from many devices at once: saved commands such as show version, sent by hand or on a schedule. What each device answers is kept."
      labels={LABELS}
      onCreate={() => setOpenForm({ runbook: null })}
      items={data.items}
      columns={COLUMNS}
      getKey={(runbook) => runbook.id}
      renderCell={renderCell}
      getSearchTexts={({ name, description, commands }) => [name, description, ...commands]}
      note="A runbook never changes a device. Changes belong to NCM > Deployments. The results of the last 20 runs of each runbook are kept."
    >
      {openForm && (
        <RunbookForm
          runbook={openForm.runbook}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}
      {shownRunbook && (
        <RunResults runbook={shownRunbook} onClose={() => setShownRunbook(null)} />
      )}
      {runbookToRun && (
        <ConfirmModal
          isOpen
          title="Run now?"
          confirmText="Run Now"
          onConfirm={handleRun}
          onClose={() => setRunbookToRun(null)}
        >
          <p>
            <strong>{runbookToRun.name}</strong> logs in to{' '}
            {runbookToRun.device_ids.length === 1
              ? '1 device'
              : `${runbookToRun.device_ids.length.toLocaleString()} devices`}{' '}
            and sends {runbookToRun.commands.length === 1 ? 'this command' : 'these commands'}:
          </p>
          <ul>
            {runbookToRun.commands.map((command) => (
              <li key={command}>{command}</li>
            ))}
          </ul>
          <p>They only read. Nothing is changed on the devices.</p>
        </ConfirmModal>
      )}
      {runbookToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setRunbookToDelete(null)}
          onConfirm={handleDelete}
          itemName={runbookToDelete.name}
          itemType="Runbook"
          warningText="Its results are deleted too. The runbook can be restored from the Recycle Bin, its results cannot."
        />
      )}
    </LogListPage>
  );
};

export default RunbookPlugin;
