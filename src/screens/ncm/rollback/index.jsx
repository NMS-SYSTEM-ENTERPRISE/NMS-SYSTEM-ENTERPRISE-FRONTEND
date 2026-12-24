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
  DurationCell,
  ErrorBox,
  JobStatusCell,
  RequestedCell,
  StageProgress,
  StatusChips,
  VersionRef,
  WizardSteps,
  deviceText,
  fmtDuration,
  jobFooter,
  useConfigVersionMap,
  useJobHistory,
} from '../deployments';
import js from '../deployments/jobs.module.css';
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
  timeAgo,
} from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';

const SOURCE_OPTIONS = [
  { value: 'VERSION', label: 'Backup version' },
  { value: 'DEPLOYMENT_PRE_BACKUP', label: 'Undo deployment' },
];

const prettySource = (s) => (s || '').toLowerCase().replace(/_/g, ' ');

const RollbackRecovery = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlNum = (k) =>
    searchParams.get(k) && !Number.isNaN(Number(searchParams.get(k)))
      ? Number(searchParams.get(k))
      : null;
  const presetDevice = urlNum('device');
  const presetJob = urlNum('job');
  const deviceNames = useDeviceNames();

  // The restore flow opens straight away when another screen sent us a device (+ version / deployment)
  const [wizard, setWizard] = useState(
    presetDevice
      ? {
          device_id: presetDevice,
          version_id: urlNum('version'),
          deployment_job_id: urlNum('deployment'),
        }
      : searchParams.get('new')
        ? {}
        : null
  );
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
  const [versionMap, forgetVersions] = useConfigVersionMap([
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
        const fresh = await getRollbackApi(detail.job_id);
        setDetail(fresh);
        if (JOB_TERMINAL.includes(fresh.status)) {
          forgetVersions(fresh.device_id);
          history.refresh(true);
        }
      } catch {
        /* keep */
      }
    },
    3000,
    Boolean(detail) && !JOB_TERMINAL.includes(detail?.status)
  );

  const askCancel = (job) =>
    ask({
      title: `Cancel rollback #${job.job_id}`,
      message: `Stop the rollback of ${deviceText(job.device_id, deviceNames)}.`,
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
          toast.success(`Rollback #${job.job_id} cancelled`);
          if (detail?.job_id === job.job_id) setDetail(res);
          history.refresh(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  // A finished rollback (that may have changed the device) can itself be undone
  const undoTarget = (job) =>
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
        return <RequestedCell job={j} />;
      case 'duration':
        return <DurationCell job={j} />;
      default: {
        const undo = undoTarget(j);
        return (
          <div className={styles.rowActions}>
            {CANCELLABLE.includes(j.status) && (
              <AdminOnly>
                <IconButton
                  icon="lucide:square"
                  title="Cancel job (before it applies)"
                  danger
                  onClick={() => askCancel(j)}
                />
              </AdminOnly>
            )}
            {undo && (
              <AdminOnly>
                <IconButton
                  icon="lucide:undo-2"
                  title="Undo this rollback: restore the backup taken just before it (review the diff first)"
                  onClick={() => setWizard(undo)}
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

  const filtered =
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
            <div className={js.subFilter}>
              <FilterSelect
                value={filters.source_type}
                onChange={(v) => setFilter('source_type', v)}
                options={SOURCE_OPTIONS}
                placeholder="Any restore point"
              />
            </div>
            <div className={js.subFilter}>
              <DevicePicker
                value={filters.device_id}
                onChange={(v) => setFilter('device_id', v)}
                placeholder="Any device"
              />
            </div>
          </div>
        </>
      }
      footer={jobFooter({ history, chip, setChip, noun: 'rollbacks' })}
    >
      <div className={clsx(styles.panel, styles.fillPanel, js.tableArea)}>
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
              : filtered
                ? 'No matching rollbacks'
                : 'No rollbacks yet'
          }
          emptyMessage={
            history.error
              ? errorMessage(history.error)
              : filtered
                ? 'Clear the status chip or filters to see all jobs.'
                : 'A rollback restores a device to a stored backup.'
          }
        />
        <div className={js.tableFoot}>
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
            onCancel={() => askCancel(detail)}
            undo={undoTarget(detail)}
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
  undo,
  onUndo,
}) => {
  const router = useRouter();
  const terminal = JOB_TERMINAL.includes(job.status);
  const verify = VERIFY_PILL[job.verification_status];
  const target = versionMap[job.source_config_version_id];
  return (
    <div className={styles.form}>
      <div className={js.detailHead}>
        <StatusBadge status={job.status} />
        {verify && (
          <span className={clsx(styles.pill, verify[1])}>{verify[0]}</span>
        )}
        <span className={styles.muted}>
          {deviceText(job.device_id, deviceNames)} →{' '}
          {target ? `v${target.version_number}` : 'target backup'}
        </span>
        <div className={js.detailHeadEnd}>
          {CANCELLABLE.includes(job.status) && (
            <AdminOnly>
              <Button variant="danger" size="sm" onClick={onCancel}>
                <Icon icon="lucide:square" width={13} /> Cancel job
              </Button>
            </AdminOnly>
          )}
          {undo && (
            <AdminOnly>
              <Button
                variant="secondary"
                size="sm"
                title="Restore the backup taken just before this rollback (you review the diff first)"
                onClick={() => onUndo(undo)}
              >
                <Icon icon="lucide:undo-2" width={13} /> Undo this rollback…
              </Button>
            </AdminOnly>
          )}
        </div>
      </div>

      <StageProgress status={job.status} errorCode={job.error_code} />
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
                  {prettySource(target.source)}
                </span>
              )}
            </>
          )}
        </dd>
        <dt>Change</dt>
        <dd>{job.change_summary || <ChangeCell job={job} />}</dd>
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
            ({fmtDuration(job.started_at, terminal ? job.completed_at : null)})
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
  const [depJobId, setDepJobId] = useState(initial.deployment_job_id || null);
  const [preview, setPreview] = useState(null);
  const [previewErr, setPreviewErr] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const seq = useRef(0);

  const versionsState = useLoader(
    () => (deviceId ? listConfigVersionsApi(deviceId) : Promise.resolve([])),
    [deviceId]
  );
  const versions = versionsState.data || [];
  // Same rule as the backend preview / pipeline: "current" = newest successful backup
  const current = versions.find((v) => v.status === 'SUCCESS') || null;

  const depsState = useLoader(
    () =>
      deviceId
        ? listDeploymentsApi({ device_id: deviceId, page_size: 200 })
        : Promise.resolve({ items: [] }),
    [deviceId]
  );
  const deployments = (depsState.data?.items || []).filter(
    (d) => d.pre_backup_config_version_id && JOB_TERMINAL.includes(d.status)
  );
  const { data: tplData } = useLoader(
    () =>
      mode === 'DEPLOYMENT'
        ? listTemplatesApi({ page_size: 500 })
        : Promise.resolve(null),
    [mode]
  );
  const tplName = (id) =>
    (tplData?.items || []).find((t) => t.id === id)?.name || `Template #${id}`;

  const depJob = deployments.find((d) => d.job_id === depJobId) || null;
  const targetId =
    mode === 'VERSION' ? versionId : depJob?.pre_backup_config_version_id;
  const targetVersion = versions.find((v) => v.id === targetId) || null;
  // A deployment can be picked before its device's deployment list arrives (URL prefill)
  const depMissing =
    mode === 'DEPLOYMENT' && depJobId && !depsState.loading && !depJob;

  // Read-only diff vs the current backup, re-run whenever the selection changes
  useEffect(() => {
    const id = ++seq.current;
    setPreview(null);
    setPreviewErr(null);
    if (!deviceId || !targetId) return;
    setPreviewing(true);
    previewRollbackApi({
      device_id: deviceId,
      target_config_version_id: targetId,
    })
      .then((res) => id === seq.current && setPreview(res))
      .catch(
        (e) =>
          id === seq.current && setPreviewErr(errorMessage(e, 'Preview failed'))
      )
      .finally(() => id === seq.current && setPreviewing(false));
  }, [deviceId, targetId]);

  const previewValid =
    preview &&
    preview.device_id === deviceId &&
    preview.target_config_version_id === targetId;
  const canRestore = Boolean(previewValid && preview.will_change && !busy);

  const restore = async () => {
    setBusy(true);
    try {
      const res = await createRollbackApi(
        mode === 'DEPLOYMENT'
          ? {
              device_id: deviceId,
              source_type: 'DEPLOYMENT_PRE_BACKUP',
              deployment_job_id: depJobId,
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

  const dev = deviceText(deviceId, deviceNames);
  const tLabel = targetVersion ? `v${targetVersion.version_number}` : 'target';
  const cLabel = current ? `v${current.version_number}` : 'current';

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

        <div className={js.wizardBody}>
          <div className={styles.formGrid}>
            <FormRow label="Device" required hint="Enrolled (ACTIVE) devices">
              <DevicePicker
                value={deviceId}
                activeOnly
                onChange={(v) => {
                  setDeviceId(v == null ? null : Number(v));
                  setVersionId(null);
                  setDepJobId(null);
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
            <div className={js.pickList}>
              {versionsState.loading && !versions.length && (
                <span className={styles.muted}>Loading backups…</span>
              )}
              {!versionsState.loading && !versions.length && (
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
                      js.pickItem,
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
                        {prettySource(v.source)}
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
            <div className={js.pickList}>
              {depsState.loading && !deployments.length && (
                <span className={styles.muted}>Loading deployments…</span>
              )}
              {!depsState.loading && !deployments.length && (
                <span className={styles.muted}>
                  No finished deployment with a pre-deployment backup on this
                  device.
                </span>
              )}
              {depMissing && (
                <span className={styles.warn}>
                  Deployment #{depJobId} has no pre-deployment backup on this
                  device.
                </span>
              )}
              {deployments.map((d) => (
                <button
                  key={d.job_id}
                  type="button"
                  className={clsx(
                    styles.listItem,
                    js.pickItem,
                    depJobId === d.job_id && styles.listItemActive
                  )}
                  onClick={() => setDepJobId(d.job_id)}
                >
                  <div className={styles.listItemMain}>
                    <div className={clsx(styles.cellMain, styles.ellipsis)}>
                      #{d.job_id} · {tplName(d.template_id)}{' '}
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
              <div className={js.sectionTitle}>
                Change on the device
                <span>
                  {previewing && (
                    <span className={styles.muted}>Comparing…</span>
                  )}
                  {previewValid && preview.will_change && (
                    <span className={styles.inlineStats}>
                      <span>
                        {cLabel} → {tLabel}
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
                <div className={js.errorBox}>
                  <strong>Cannot restore</strong>
                  {previewErr}
                </div>
              )}
              {previewValid && !preview.will_change && (
                <div className={clsx(styles.notice, styles.noticeInfo)}>
                  ✓ The device&apos;s latest backup already matches {tLabel}.
                  Nothing to restore.
                </div>
              )}
              {previewValid && preview.will_change && (
                <>
                  <DiffView diff={preview.diff} />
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
                  <div className={styles.notice}>
                    The red (−) lines are removed and {tLabel} is re-applied, then
                    a new backup verifies the result. Removal works on Aruba,
                    Cisco, Arista and HP; login / SSH / management lines are never
                    removed (their old values are re-applied instead).
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className={js.wizardFoot}>
          <span className={js.wizardFootNote}>
            {!deviceId
              ? 'Choose the device to restore.'
              : !targetId
                ? 'Pick the backup to restore.'
                : previewing
                  ? 'Comparing with the latest backup (read-only)…'
                  : canRestore
                    ? `Compared with ${cLabel}, the newest backup — a fresh backup is taken before the change.`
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
            <Icon icon="lucide:history" width={14} /> Restore {tLabel}…
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={`Restore ${tLabel} on ${deviceNames[deviceId]?.name || `device #${deviceId}`}`}
        message={`Roll the configuration of ${dev} back to ${tLabel}${targetVersion ? ` (${formatDateTime(targetVersion.collected_at)})` : ''}.`}
        warning={`This changes the configuration of ${dev} and saves it: lines added after ${tLabel} are removed and ${tLabel} is re-applied.`}
        changes={[
          mode === 'DEPLOYMENT'
            ? `Restore point: pre-deployment backup of deployment #${depJobId} (${tLabel})`
            : `Restore point: backup ${tLabel}${targetVersion ? ` · ${prettySource(targetVersion.source)}` : ''}`,
          previewValid &&
            `Change vs ${cLabel} (newest backup): +${preview.lines_added} / −${preview.lines_removed} lines — the diff you reviewed`,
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
