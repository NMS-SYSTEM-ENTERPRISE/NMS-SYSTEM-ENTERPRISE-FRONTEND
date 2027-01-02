'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import {
  cancelRollbackApi,
  createRollbackApi,
  getRollbackApi,
  listConfigVersionsApi,
  listDeploymentsApi,
  listRollbacksApi,
  listTemplatesApi,
  previewRollbackApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AppliedDiff,
  CANCELLABLE,
  ChangeCell,
  ChangeSummary,
  DurationCell,
  ErrorBox,
  JobStatusCell,
  RequestedCell,
  StageProgress,
  StatusChips,
  VersionRef,
  WizardSteps,
  getDeviceLabel,
  formatDuration,
  buildJobFooter,
  useConfigVersionMap,
  useJobHistory,
} from '../deployments';
import jobStyles from '../deployments/jobs.module.css';
import {
  AdminOnly,
  ConfirmDialog,
  DataTable,
  DeviceLabel,
  DevicePicker,
  DiffView,
  FilterSelect,
  FormRow,
  IconButton,
  NcmPage,
  PageTabs,
  SearchBox,
  StatusBadge,
  useConfirm,
  useDeviceNames,
  useLoader,
  usePolling,
} from '../shared/components';
import { JOB_TABS } from '../shared/nav';
import {
  JOB_TERMINAL,
  errorMessage,
  formatDateTime,
  formatStatus,
  timeAgo,
} from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';

const SOURCE_OPTIONS = [
  { value: 'VERSION', label: 'Backup version' },
  { value: 'DEPLOYMENT_PRE_BACKUP', label: 'Undo deployment' },
];

const formatSource = (s) => (s || '').toLowerCase().replace(/_/g, ' ');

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

const VERIFY_PILL = {
  VERIFIED: ['✓ verified', styles.pillOk],
  NOT_VERIFIED: ['⚠ not verified', styles.pillWarn],
  SKIPPED: ['verification skipped', undefined],
};

const RollbackDetail = ({
  job,
  versionMap,
  deviceNames,
  onCancel,
  undoRequest,
  onUndo,
}) => {
  const router = useRouter();
  const terminal = JOB_TERMINAL.includes(job.status);
  const verify = VERIFY_PILL[job.verification_status];
  const target = versionMap[job.source_config_version_id];
  return (
    <div className={styles.form}>
      <div className={jobStyles.detailHead}>
        <StatusBadge status={job.status} />
        {verify && (
          <span className={clsx(styles.pill, verify[1])}>{verify[0]}</span>
        )}
        <span className={styles.muted}>
          {getDeviceLabel(job.device_id, deviceNames)} →{' '}
          {target ? `v${target.version_number}` : 'target backup'}
        </span>
        <div className={jobStyles.detailHeadEnd}>
          {CANCELLABLE.includes(job.status) && (
            <AdminOnly>
              <Button variant="danger" size="sm" onClick={onCancel}>
                <Icon icon="lucide:square" width={13} /> Cancel job
              </Button>
            </AdminOnly>
          )}
          {undoRequest && (
            <AdminOnly>
              <Button
                variant="secondary"
                size="sm"
                title="Restore the backup taken just before this rollback (you review the diff first)"
                onClick={() => onUndo(undoRequest)}
              >
                <Icon icon="lucide:undo-2" width={13} /> Undo this rollback…
              </Button>
            </AdminOnly>
          )}
        </div>
      </div>

      <StageProgress
        status={job.status}
        errorCode={job.error_code}
        isBackupDone={Boolean(job.pre_rollback_backup_config_version_id)}
      />
      <ErrorBox job={job} />

      <dl className={styles.kv}>
        <dt>Device</dt>
        <dd>
          <DeviceLabel id={job.device_id} names={deviceNames} />
        </dd>
        <dt>Restore point</dt>
        <dd>
          {job.source_type === 'DEPLOYMENT_PRE_BACKUP' ? (
            <>
              Pre-deployment backup of{' '}
              <Link
                href={`/ncm/jobs?tab=deployments&job=${job.deployment_job_id}`}
                className={styles.linkButton}
              >
                deployment #{job.deployment_job_id}
              </Link>{' '}
              (
              <VersionRef
                id={job.source_config_version_id}
                map={versionMap}
                deviceId={job.device_id}
              />
              )
            </>
          ) : (
            <>
              <VersionRef
                id={job.source_config_version_id}
                map={versionMap}
                deviceId={job.device_id}
              />
              {target && (
                <span className={styles.muted}>
                  {' '}
                  · {formatDateTime(target.collected_at)} ·{' '}
                  {formatSource(target.source)}
                </span>
              )}
            </>
          )}
        </dd>
        <dt>Change</dt>
        <dd>
          <ChangeSummary job={job} />
        </dd>
        {job.change_reason && (
          <>
            <dt>Reason / ticket</dt>
            <dd>{job.change_reason}</dd>
          </>
        )}
        <dt>Requested</dt>
        <dd>
          {job.requested_by} · {formatDateTime(job.created_at)}
        </dd>
        <dt>Started → finished</dt>
        <dd>
          {formatDateTime(job.started_at)} → {formatDateTime(job.completed_at)}{' '}
          <span className={styles.muted}>
            ({formatDuration(job.started_at, terminal ? job.completed_at : null)})
          </span>
        </dd>
        <dt title="Taken just before the change — restore it to undo this rollback">
          Pre-rollback backup
        </dt>
        <dd>
          <VersionRef
            id={job.pre_rollback_backup_config_version_id}
            map={versionMap}
            deviceId={job.device_id}
          />
        </dd>
        <dt>Post-rollback backup</dt>
        <dd>
          <VersionRef
            id={job.post_rollback_config_version_id}
            map={versionMap}
            deviceId={job.device_id}
          />
        </dd>
      </dl>

      <AppliedDiff
        deviceId={job.device_id}
        fromId={job.pre_rollback_backup_config_version_id}
        toId={job.post_rollback_config_version_id}
      />

      <div className={styles.formActions}>
        <Button
          variant="secondary"
          onClick={() => router.push(`/ncm/backups?device=${job.device_id}`)}
        >
          <Icon icon="lucide:archive" width={14} /> Device backups
        </Button>
      </div>
    </div>
  );
};

/* ── New rollback: device → restore point → diff vs current → confirm ──────── */

const RollbackWizard = ({ initial, deviceNames, onClose, onDone }) => {
  const [deviceId, setDeviceId] = useState(initial.device_id || null);
  const [mode, setMode] = useState(
    initial.deployment_job_id ? 'DEPLOYMENT' : 'VERSION'
  );
  const [versionId, setVersionId] = useState(
    initial.deployment_job_id ? null : initial.version_id || null
  );
  const [deploymentJobId, setDeploymentJobId] = useState(initial.deployment_job_id || null);
  const [preview, setPreview] = useState(null);
  const [previewErr, setPreviewErr] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const requestNumber = useRef(0);

  // forId: backups and deployments of the device chosen before are not offered for this one
  const versionsState = useLoader(
    () =>
      deviceId
        ? listConfigVersionsApi(deviceId).then((items) => ({ items, forId: deviceId }))
        : Promise.resolve(null),
    [deviceId]
  );
  const versionsReady = versionsState.data?.forId === deviceId;
  const versions = versionsReady ? versionsState.data.items || [] : [];
  // Same rule as the backend preview / pipeline: "current" = newest successful backup
  const current = versions.find((v) => v.status === 'SUCCESS') || null;

  const deploymentsState = useLoader(
    () =>
      deviceId
        ? listDeploymentsApi({ device_id: deviceId, page_size: 200 }).then(
            (res) => ({ ...res, forId: deviceId })
          )
        : Promise.resolve(null),
    [deviceId]
  );
  const deploymentsReady = deploymentsState.data?.forId === deviceId;
  const deployments = (
    (deploymentsReady && deploymentsState.data.items) ||
    []
  ).filter(
    (d) => d.pre_backup_config_version_id && JOB_TERMINAL.includes(d.status)
  );
  const { data: templatesData } = useLoader(
    () =>
      mode === 'DEPLOYMENT'
        ? listTemplatesApi({ page_size: 500 })
        : Promise.resolve(null),
    [mode]
  );
  const getTemplateName = (id) =>
    (templatesData?.items || []).find((t) => t.id === id)?.name || `Template #${id}`;

  const selectedDeployment = deployments.find((d) => d.job_id === deploymentJobId) || null;
  const targetId =
    mode === 'VERSION' ? versionId : selectedDeployment?.pre_backup_config_version_id;
  const targetVersion = versions.find((v) => v.id === targetId) || null;
  // A deployment can be picked before its device's deployment list arrives (URL prefill)
  const isDeploymentMissing =
    mode === 'DEPLOYMENT' && deploymentJobId && deploymentsReady && !selectedDeployment;

  // Read-only diff vs the current backup, re-run whenever the selection changes
  useEffect(() => {
    const id = ++requestNumber.current;
    setPreview(null);
    setPreviewErr(null);
    if (!deviceId || !targetId) return;
    setPreviewing(true);
    previewRollbackApi({
      device_id: deviceId,
      target_config_version_id: targetId,
    })
      .then((res) => id === requestNumber.current && setPreview(res))
      .catch(
        (e) =>
          id === requestNumber.current && setPreviewErr(errorMessage(e, 'Preview failed'))
      )
      .finally(() => id === requestNumber.current && setPreviewing(false));
  }, [deviceId, targetId]);

  const previewValid =
    preview &&
    preview.device_id === deviceId &&
    preview.target_config_version_id === targetId;
  // Devices without a "no" command keep the lines that were added later
  const linesStay = Boolean(previewValid && preview.removes_added_lines === false);
  // Also without a difference: the job reads the device itself, which may have been changed by hand
  const canRestore = Boolean(previewValid && !busy);

  const restore = async () => {
    setBusy(true);
    try {
      const res = await createRollbackApi(
        mode === 'DEPLOYMENT'
          ? {
              device_id: deviceId,
              source_type: 'DEPLOYMENT_PRE_BACKUP',
              deployment_job_id: deploymentJobId,
              change_reason: changeReason.trim() || null,
              async_execution: true,
            }
          : {
              device_id: deviceId,
              source_type: 'VERSION',
              target_config_version_id: versionId,
              change_reason: changeReason.trim() || null,
              async_execution: true,
            }
      );
      toast.success(res.message || `Rollback job #${res.job_id} started`);
      setConfirming(false);
      onDone(res);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start the rollback'));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const deviceLabel = getDeviceLabel(deviceId, deviceNames);
  const targetLabel = targetVersion ? `v${targetVersion.version_number}` : 'target';
  const currentLabel = current ? `v${current.version_number}` : 'current';

  const steps = [
    { label: 'Device', done: Boolean(deviceId) },
    { label: 'Restore point', done: Boolean(targetId) },
    { label: 'Review & restore', done: canRestore },
  ];
  const active = !deviceId ? 0 : !targetId ? 1 : 2;

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      title="New rollback"
      className={styles.wideModal}
    >
      <div className={styles.form}>
        <WizardSteps steps={steps} active={active} />

        <div className={jobStyles.wizardBody}>
          <div className={styles.formGrid}>
            <FormRow label="Device" required hint="Enrolled (ACTIVE) devices">
              <DevicePicker
                value={deviceId}
                activeOnly
                onChange={(v) => {
                  setDeviceId(v == null ? null : Number(v));
                  setVersionId(null);
                  setDeploymentJobId(null);
                }}
              />
            </FormRow>
            <FormRow label="Restore to">
              <div className={styles.segmented}>
                {[
                  ['VERSION', 'A backup version'],
                  ['DEPLOYMENT', 'Before a deployment'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={clsx(
                      styles.segment,
                      mode === k && styles.segmentActive
                    )}
                    onClick={() => setMode(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </FormRow>
          </div>

          {deviceId && mode === 'VERSION' && (
            <div className={jobStyles.pickList}>
              {!versionsReady && versionsState.loading && (
                <span className={styles.muted}>Loading backups…</span>
              )}
              {!versionsReady && !versionsState.loading && versionsState.error && (
                <span className={styles.bad}>
                  Could not load the backups: {errorMessage(versionsState.error)}{' '}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => versionsState.reload()}
                  >
                    Try again
                  </button>
                </span>
              )}
              {versionsReady && !versions.length && (
                <span className={styles.muted}>
                  No backups for this device yet — take one in{' '}
                  <Link
                    href={`/ncm/backups?device=${deviceId}`}
                    className={styles.linkButton}
                  >
                    Backups
                  </Link>
                  .
                </span>
              )}
              {versions.map((v) => {
                const ok = v.status === 'SUCCESS';
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!ok}
                    title={
                      ok
                        ? undefined
                        : `Backup status ${v.status} — cannot be restored`
                    }
                    className={clsx(
                      styles.listItem,
                      jobStyles.pickItem,
                      versionId === v.id && styles.listItemActive
                    )}
                    onClick={() => setVersionId(v.id)}
                  >
                    <div className={styles.listItemMain}>
                      <div className={styles.cellMain}>
                        v{v.version_number}{' '}
                        {current?.id === v.id && (
                          <span className={clsx(styles.pill, styles.pillOk)}>
                            current
                          </span>
                        )}{' '}
                        {v.is_baseline && (
                          <span className={styles.pill}>baseline</span>
                        )}{' '}
                        {!ok && (
                          <span className={clsx(styles.pill, styles.pillBad)}>
                            {v.status.toLowerCase()}
                          </span>
                        )}
                      </div>
                      <div className={clsx(styles.cellSub, styles.ellipsis)}>
                        {formatSource(v.source)}
                        {v.created_by ? ` · ${v.created_by}` : ''}
                        {v.change_summary ? ` · ${v.change_summary}` : ''}
                      </div>
                    </div>
                    <div className={styles.listItemMeta}>
                      <span>{timeAgo(v.collected_at)}</span>
                      <span className={styles.cellSub}>
                        {formatDateTime(v.collected_at)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {deviceId && mode === 'DEPLOYMENT' && (
            <div className={jobStyles.pickList}>
              {!deploymentsReady && deploymentsState.loading && (
                <span className={styles.muted}>Loading deployments…</span>
              )}
              {!deploymentsReady && !deploymentsState.loading && deploymentsState.error && (
                <span className={styles.bad}>
                  Could not load the deployments: {errorMessage(deploymentsState.error)}{' '}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => deploymentsState.reload()}
                  >
                    Try again
                  </button>
                </span>
              )}
              {deploymentsReady && !deployments.length && (
                <span className={styles.muted}>
                  No finished deployment with a pre-deployment backup on this
                  device.
                </span>
              )}
              {isDeploymentMissing && (
                <span className={styles.warn}>
                  Deployment #{deploymentJobId} has no pre-deployment backup on this
                  device.
                </span>
              )}
              {deployments.map((d) => (
                <button
                  key={d.job_id}
                  type="button"
                  className={clsx(
                    styles.listItem,
                    jobStyles.pickItem,
                    deploymentJobId === d.job_id && styles.listItemActive
                  )}
                  onClick={() => setDeploymentJobId(d.job_id)}
                >
                  <div className={styles.listItemMain}>
                    <div className={clsx(styles.cellMain, styles.ellipsis)}>
                      #{d.job_id} · {getTemplateName(d.template_id)}{' '}
                      <StatusBadge status={d.status} />
                    </div>
                    <div className={clsx(styles.cellSub, styles.ellipsis)}>
                      by {d.requested_by}
                      {d.change_summary ? ` · ${d.change_summary}` : ''}
                      {d.description ? ` · ${d.description}` : ''}
                    </div>
                  </div>
                  <div className={styles.listItemMeta}>
                    <span>{timeAgo(d.created_at)}</span>
                    <span className={styles.cellSub}>
                      restores{' '}
                      {versions.find(
                        (v) => v.id === d.pre_backup_config_version_id
                      )
                        ? `v${versions.find((v) => v.id === d.pre_backup_config_version_id).version_number}`
                        : `#${d.pre_backup_config_version_id}`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {targetId && (
            <div className={styles.form}>
              <div className={jobStyles.sectionTitle}>
                Change on the device
                <span>
                  {previewing && (
                    <span className={styles.muted}>Comparing…</span>
                  )}
                  {previewValid && preview.will_change && (
                    <span className={styles.inlineStats}>
                      <span>
                        {currentLabel} → {targetLabel}
                      </span>
                      <span className={styles.ok}>+{preview.lines_added}</span>
                      <span className={styles.bad}>
                        −{preview.lines_removed}
                      </span>
                    </span>
                  )}
                </span>
              </div>
              {previewErr && (
                <div className={jobStyles.errorBox}>
                  <strong>Cannot restore</strong>
                  {previewErr}
                </div>
              )}
              {previewValid && !preview.will_change && (
                <div className={clsx(styles.notice, styles.noticeInfo)}>
                  The newest backup already matches {targetLabel}. If the device was
                  changed by hand since then, you can still restore: the device is read
                  first, and nothing is sent when it has no difference.
                </div>
              )}
              {previewValid && (
                <>
                  {preview.will_change && <DiffView diff={preview.diff} />}
                  <FormRow
                    label="Change reason / ticket"
                    hint="Saved on the rollback job"
                  >
                    <input
                      className={styles.input}
                      value={changeReason}
                      placeholder="e.g. CHG-1234 — revert failed VLAN change"
                      onChange={(e) => setChangeReason(e.target.value)}
                    />
                  </FormRow>
                  {linesStay ? (
                    <div className={styles.notice}>
                      {targetLabel} is re-applied, but lines added after {targetLabel} stay:
                      the NMS cannot remove lines on this type of device. When such
                      lines are left, the job ends as failed (not verified) and you
                      remove them on the device by hand. Removal works on Aruba, HP,
                      Cisco, Arista and Dell OS10.
                    </div>
                  ) : (
                    <div className={styles.notice}>
                      Lines added after {targetLabel} are removed and {targetLabel} is re-applied,
                      then a new backup verifies the result. Login / SSH / management lines
                      are never removed (their old values are re-applied instead).
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className={jobStyles.wizardFoot}>
          <span className={jobStyles.wizardFootNote}>
            {!deviceId
              ? 'Choose the device to restore.'
              : !targetId
                ? 'Pick the backup to restore.'
                : previewing
                  ? 'Comparing with the latest backup (read-only)…'
                  : canRestore
                    ? `Compared with ${currentLabel}, the newest backup — a fresh backup is taken before the change.`
                    : ''}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => setConfirming(true)}
            disabled={!canRestore}
          >
            <Icon icon="lucide:history" width={14} /> Restore {targetLabel}…
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={`Restore ${targetLabel} on ${deviceNames[deviceId]?.name || `device #${deviceId}`}`}
        message={`Roll the configuration of ${deviceLabel} back to ${targetLabel}${targetVersion ? ` (${formatDateTime(targetVersion.collected_at)})` : ''}.`}
        warning={`This changes the configuration of ${deviceLabel} and saves it: ${
          linesStay
            ? `${targetLabel} is re-applied, but lines added after ${targetLabel} stay on this type of device`
            : `lines added after ${targetLabel} are removed and ${targetLabel} is re-applied`
        }.`}
        changes={[
          mode === 'DEPLOYMENT'
            ? `Restore point: pre-deployment backup of deployment #${deploymentJobId} (${targetLabel})`
            : `Restore point: backup ${targetLabel}${targetVersion ? ` · ${formatSource(targetVersion.source)}` : ''}`,
          previewValid &&
            preview.will_change &&
            `Change vs ${currentLabel} (newest backup): +${preview.lines_added} / −${preview.lines_removed} lines — the diff you reviewed`,
          changeReason.trim() && `Reason / ticket: ${changeReason.trim()}`,
          'A backup of the current configuration is taken first, so this rollback can be undone',
          'The device is locked, the configuration is applied and saved, then verified with a new backup',
        ]}
        danger
        busy={busy}
        confirmLabel="Restore device"
        onConfirm={restore}
        onClose={() => setConfirming(false)}
      />
    </Modal>
  );
};

export default RollbackRecovery;
