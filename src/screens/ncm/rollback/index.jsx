'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import {
  cancelRollbackApi,
  getRollbackApi,
  listRollbacksApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CANCELLABLE,
  ChangeCell,
  DurationCell,
  JobStatusCell,
  RequestedCell,
  StatusChips,
  VersionRef,
  getDeviceLabel,
  buildJobFooter,
  useConfigVersionMap,
  useJobHistory,
} from '@/screens/ncm/shared/job-parts';
import jobStyles from '@/screens/ncm/shared/jobs.module.css';
import {
  AdminOnly,
  DataTable,
  DeviceLabel,
  DevicePicker,
  FilterSelect,
  IconButton,
  NcmPage,
  PageTabs,
  SearchBox,
  useConfirm,
  useDeviceNames,
  usePolling,
} from '@/screens/ncm/shared/components';
import { JOB_TABS } from '@/screens/ncm/shared/nav';
import {
  JOB_TERMINAL,
  errorMessage,
  formatDateTime,
  formatStatus,
} from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import { RollbackDetail } from './rollback-detail';
import { RollbackWizard } from './rollback-wizard';

const SOURCE_OPTIONS = [
  { value: 'VERSION', label: 'Backup version' },
  { value: 'DEPLOYMENT_PRE_BACKUP', label: 'Undo deployment' },
];

const RollbackRecovery = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const getUrlNumber = (k) =>
    searchParams.get(k) && !Number.isNaN(Number(searchParams.get(k)))
      ? Number(searchParams.get(k))
      : null;
  const presetDevice = getUrlNumber('device');
  const presetJob = getUrlNumber('job');
  const deviceNames = useDeviceNames();

  // The restore flow opens straight away when another screen sent us a device (+ version / deployment)
  const [wizard, setWizard] = useState(
    presetDevice
      ? {
          device_id: presetDevice,
          version_id: getUrlNumber('version'),
          deployment_job_id: getUrlNumber('deployment'),
        }
      : searchParams.get('new')
        ? {}
        : null
  );
  // ?new=1 also works when this screen is already open (command palette)
  const isNewRequested = Boolean(searchParams.get('new'));
  useEffect(() => {
    if (isNewRequested) setWizard((w) => w || {});
  }, [isNewRequested]);
  const [filters, setFilters] = useState({
    search: '',
    source_type: '',
    device_id: null,
  });
  const [chip, setChipState] = useState('');
  const [detail, setDetail] = useState(null);
  const [ask, confirmDialog] = useConfirm();

  const history = useJobHistory(listRollbacksApi, filters, chip);
  const { jobs } = history;
  const [versionMap, reloadVersions] = useConfigVersionMap([
    ...jobs.map((j) => j.device_id),
    detail?.device_id,
  ]);

  const setFilter = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    history.setPage(1);
  };
  const setChip = (c) => {
    setChipState(c);
    history.setPage(1);
  };
  const clearUrl = () => {
    if (searchParams.toString()) router.replace('/ncm/jobs?tab=restores');
  };

  useEffect(() => {
    if (!presetJob) return;
    getRollbackApi(presetJob)
      .then(setDetail)
      .catch((e) => toast.error(errorMessage(e, 'Rollback job not found')));
  }, [presetJob]);

  usePolling(
    async () => {
      try {
        const updatedJob = await getRollbackApi(detail.job_id);
        // Another job may have been opened, or the window closed, in the meantime
        setDetail((cur) => (cur?.job_id === updatedJob.job_id ? updatedJob : cur));
        if (JOB_TERMINAL.includes(updatedJob.status)) {
          reloadVersions(updatedJob.device_id);
          history.refresh(true);
        }
      } catch {
        /* keep */
      }
    },
    3000,
    Boolean(detail) && !JOB_TERMINAL.includes(detail?.status)
  );

  const confirmCancel = (job) =>
    ask({
      title: `Cancel rollback #${job.job_id}`,
      message: `Stop the rollback of ${getDeviceLabel(job.device_id, deviceNames)}.`,
      changes: [
        'The job is marked CANCELLED before any configuration is applied',
        'The device configuration is not changed',
        'Jobs that already reached Apply / Verify cannot be cancelled — the server refuses',
      ],
      danger: true,
      warning: 'Cancelling stops a configuration change in progress.',
      confirmLabel: 'Cancel job',
      onConfirm: async () => {
        try {
          const res = await cancelRollbackApi(job.job_id);
          if (res.status === 'CANCELLED')
            toast.success(`Rollback #${job.job_id} cancelled`);
          else
            toast.warning(
              `Rollback #${job.job_id} was not cancelled: ${res.error_message || formatStatus(res.status)}`
            );
          setDetail((cur) => (cur?.job_id === job.job_id ? res : cur));
          history.refresh(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  // A finished rollback (that may have changed the device) can itself be undone
  const getUndoTarget = (job) =>
    JOB_TERMINAL.includes(job.status) &&
    ['COMPLETED', 'FAILED', 'TIMEOUT'].includes(job.status) &&
    job.pre_rollback_backup_config_version_id
      ? {
          device_id: job.device_id,
          version_id: job.pre_rollback_backup_config_version_id,
        }
      : null;

  const restorePoint = (j) =>
    j.source_type === 'DEPLOYMENT_PRE_BACKUP' ? (
      <div>
        <div className={styles.cellMain}>
          Undo deployment{' '}
          <Link
            href={`/ncm/jobs?tab=deployments&job=${j.deployment_job_id}`}
            className={styles.linkButton}
            onClick={(e) => e.stopPropagation()}
          >
            #{j.deployment_job_id}
          </Link>
        </div>
        <div className={styles.cellSub}>
          pre-backup{' '}
          <VersionRef
            id={j.source_config_version_id}
            map={versionMap}
            deviceId={j.device_id}
          />
        </div>
      </div>
    ) : (
      <div>
        <div className={styles.cellMain}>
          Backup{' '}
          <VersionRef
            id={j.source_config_version_id}
            map={versionMap}
            deviceId={j.device_id}
          />
        </div>
        <div className={styles.cellSub}>
          {versionMap[j.source_config_version_id]
            ? formatDateTime(
                versionMap[j.source_config_version_id].collected_at
              )
            : ''}
        </div>
      </div>
    );

  const columns = [
    { key: 'job_id', label: 'Job', width: 80 },
    { key: 'device_id', label: 'Device' },
    { key: 'source', label: 'Restore point' },
    { key: 'status', label: 'Status' },
    { key: 'change', label: 'Change' },
    { key: 'requested', label: 'Requested' },
    { key: 'duration', label: 'Duration' },
    { key: 'actions', label: '', align: 'right' },
  ];

  const renderCell = (j, c) => {
    switch (c.key) {
      case 'job_id':
        return <strong>#{j.job_id}</strong>;
      case 'device_id':
        return <DeviceLabel id={j.device_id} names={deviceNames} />;
      case 'source':
        return restorePoint(j);
      case 'status':
        return <JobStatusCell job={j} />;
      case 'change':
        return <ChangeCell job={j} />;
      case 'requested':
        return <RequestedCell job={j} inPeriod={history.inPeriod} />;
      case 'duration':
        return <DurationCell job={j} />;
      default: {
        const undoRequest = getUndoTarget(j);
        return (
          <div className={styles.rowActions}>
            {CANCELLABLE.includes(j.status) && (
              <AdminOnly>
                <IconButton
                  icon="lucide:square"
                  title="Cancel job (before it applies)"
                  danger
                  onClick={() => confirmCancel(j)}
                />
              </AdminOnly>
            )}
            {undoRequest && (
              <AdminOnly>
                <IconButton
                  icon="lucide:undo-2"
                  title="Undo this rollback: restore the backup taken just before it (review the diff first)"
                  onClick={() => setWizard(undoRequest)}
                />
              </AdminOnly>
            )}
            <IconButton
              icon="lucide:chevron-right"
              title="Details"
              onClick={() => setDetail(j)}
            />
          </div>
        );
      }
    }
  };

  const hasFilters =
    chip || filters.search || filters.device_id || filters.source_type;

  return (
    <NcmPage
      title="Jobs"
      adminNote="Only administrators can start or cancel rollbacks."
      icon="lucide:list-checks"
      tabs={<PageTabs tabs={JOB_TABS} value="restores" />}
      description="Restore a device to a stored backup or undo a deployment. The current configuration is always backed up first; the device is locked, the target is applied and saved, then verified."
      actions={
        <AdminOnly>
          <Button variant="primary" onClick={() => setWizard({})}>
            <Icon icon="lucide:history" width={15} /> New rollback
          </Button>
        </AdminOnly>
      }
      subheader={
        <>
          <StatusChips
            value={chip}
            onChange={setChip}
            counts={history.counts}
          />
          <div className={styles.subheaderEnd}>
            <SearchBox
              value={filters.search}
              onChange={(v) => setFilter('search', v)}
              placeholder="Search requested by…"
            />
            <div className={jobStyles.subFilter}>
              <FilterSelect
                value={filters.source_type}
                onChange={(v) => setFilter('source_type', v)}
                options={SOURCE_OPTIONS}
                placeholder="Any restore point"
              />
            </div>
            <div className={jobStyles.subFilter}>
              <DevicePicker
                value={filters.device_id}
                onChange={(v) => setFilter('device_id', v)}
                placeholder="Any device"
              />
            </div>
          </div>
        </>
      }
      footer={buildJobFooter({ history, chip, setChip, noun: 'rollbacks' })}
    >
      <div className={clsx(styles.panel, styles.fillPanel, jobStyles.tableArea)}>
        <DataTable
          className={styles.fillTable}
          columns={columns}
          data={jobs}
          isLoading={history.loading && !jobs.length}
          keyExtractor={(j) => j.job_id}
          onRowClick={(j) => setDetail(j)}
          renderCell={renderCell}
          emptyTitle={
            history.error
              ? 'Could not load rollbacks'
              : hasFilters
                ? 'No matching rollbacks'
                : history.inPeriod
                  ? 'No rollbacks in the selected period'
                  : 'No rollbacks yet'
          }
          emptyMessage={
            history.error
              ? errorMessage(history.error)
              : hasFilters
                ? 'Clear the status chip or filters to see all jobs.'
                : 'A rollback restores a device to a stored backup.'
          }
        />
        <div className={jobStyles.tableFoot}>
          <Pagination
            currentPage={history.page}
            totalItems={history.total}
            pageSize={history.pageSize}
            onPageChange={history.setPage}
            onPageSizeChange={(s) => {
              history.setPageSize(s);
              history.setPage(1);
            }}
          />
        </div>
      </div>

      {wizard && (
        <AdminOnly>
          <RollbackWizard
            key={`${wizard.device_id}-${wizard.version_id}-${wizard.deployment_job_id}`}
            initial={wizard}
            deviceNames={deviceNames}
            onClose={() => {
              setWizard(null);
              clearUrl();
            }}
            onDone={async (res) => {
              setWizard(null);
              clearUrl();
              history.refresh(true);
              try {
                setDetail(await getRollbackApi(res.job_id));
              } catch {
                /* the list shows it */
              }
            }}
          />
        </AdminOnly>
      )}

      <Modal
        isOpen={Boolean(detail)}
        onClose={() => {
          setDetail(null);
          if (presetJob) clearUrl();
        }}
        title={detail ? `Rollback #${detail.job_id}` : ''}
        className={styles.wideModal}
      >
        {detail && (
          <RollbackDetail
            job={detail}
            versionMap={versionMap}
            deviceNames={deviceNames}
            onCancel={() => confirmCancel(detail)}
            undoRequest={getUndoTarget(detail)}
            onUndo={(u) => {
              setDetail(null);
              setWizard(u);
            }}
          />
        )}
      </Modal>

      {confirmDialog}
    </NcmPage>
  );
};

export default RollbackRecovery;
