'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import {
  cancelDeploymentApi,
  createDeploymentApi,
  deleteDeploymentApi,
  getConfigDiffApi,
  getDeploymentApi,
  listConfigVersionsApi,
  listDeploymentsApi,
  listTemplateVariablesApi,
  listTemplateVersionsApi,
  listTemplatesApi,
  previewTemplateApi,
} from '@/networking/ncm/ncm-apis';
import { useDateRange } from '@/contexts/date-range';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  CodeView,
  ConfirmDialog,
  DataTable,
  DeviceLabel,
  DevicePicker,
  DiffView,
  FilterSelect,
  FooterStat,
  FormRow,
  IconButton,
  NcmPage,
  PageTabs,
  RefreshButton,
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
  formatClock,
  formatDateTime,
  formatStatus,
  timeAgo,
} from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import { VariableInputs, removeEmptyValues } from '../templates';
import jobStyles from './jobs.module.css';

/* ════════════════════════════════════════════════════════════════════════════
 * Job helpers shared by Deployments and Rollbacks (both run the same
 * VALIDATING → PRE_BACKUP → LOCKING → APPLYING → VERIFYING pipeline).
 * ════════════════════════════════════════════════════════════════════════════ */

const STAGES = [
  'PENDING',
  'VALIDATING',
  'PRE_BACKUP',
  'LOCKING',
  'APPLYING',
  'VERIFYING',
];
/** The backend refuses to cancel once a job is APPLYING / VERIFYING. */
export const CANCELLABLE = ['PENDING', 'VALIDATING', 'PRE_BACKUP', 'LOCKING'];

const STEP_LABEL = {
  PENDING: 'Queued',
  VALIDATING: 'Validate',
  PRE_BACKUP: 'Pre-backup',
  LOCKING: 'Lock',
  APPLYING: 'Apply & save',
  VERIFYING: 'Verify',
};
/** A deployment is read back and stored; only a rollback is compared with its target. */
const READ_BACK_LABEL = 'Read back';
const READ_BACK_HINT = 'The configuration is read from the device again and stored as a new backup';
const STEP_HINT = {
  PENDING: 'Job created, waiting for a worker',
  VALIDATING:
    'Device, NCM enrollment, template / target version and variables are checked',
  PRE_BACKUP:
    'The current configuration is backed up (this is the rollback point)',
  LOCKING: 'The device is locked so no other job can change it',
  APPLYING: 'Configuration is pushed to the device and saved',
  VERIFYING: 'A new backup is taken and compared with the restore point',
};
// error_code → stage the job failed in (codes from deployments_service / rollback_service)
const FAIL_STAGE = {
  DEVICE_NOT_FOUND: 'VALIDATING',
  NCM_NOT_ACTIVE: 'VALIDATING',
  DEVICE_INCOMPATIBLE: 'VALIDATING',
  INVALID_VARIABLES: 'VALIDATING',
  TEMPLATE_VALIDATION_FAILED: 'VALIDATING',
  TARGET_VERSION_NOT_FOUND: 'VALIDATING',
  WRONG_DEVICE_VERSION: 'VALIDATING',
  EMPTY_TARGET_CONFIG: 'VALIDATING',
  TRANSPORT_SELECTION_FAILED: 'PRE_BACKUP',
  PRE_BACKUP_FAILED: 'PRE_BACKUP',
  LOCK_TIMEOUT: 'LOCKING',
  LOCK_UNAVAILABLE: 'LOCKING',
  APPLY_FAILED: 'APPLYING',
  SAVE_FAILED: 'APPLYING',
  VERIFICATION_FAILED: 'VERIFYING',
};

/** Status filter chips. */
export const STATUS_CHIPS = [
  { key: '', label: 'All' },
  {
    key: 'RUNNING',
    label: 'Running',
    statuses: STAGES,
    hint: 'Queued or in progress',
  },
  { key: 'COMPLETED', label: 'Completed', statuses: ['COMPLETED'] },
  {
    key: 'FAILED',
    label: 'Failed',
    statuses: ['FAILED', 'TIMEOUT'],
    hint: 'Failed or timed out',
  },
  {
    key: 'NO_CHANGE',
    label: 'No change',
    statuses: ['NO_CHANGE'],
    hint: 'Nothing to apply: the device already had this configuration',
  },
  { key: 'CANCELLED', label: 'Cancelled', statuses: ['CANCELLED'] },
];

/** Jobs per chip, from the status counts the job list returns. */
const countByChip = (byStatus) => {
  if (!byStatus) return null;
  const countStatuses = (statuses) =>
    statuses.reduce((n, status) => n + (byStatus[status] || 0), 0);
  const counts = { all: countStatuses(Object.keys(byStatus)) };
  STATUS_CHIPS.forEach((c) => {
    if (c.key) counts[c.key] = countStatuses(c.statuses);
  });
  return counts;
};

/** Job list + counts for a history screen; polls while anything is running. */
export const useJobHistory = (listApi, filters, chip) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const { hasDateRange, timeParams } = useDateRange();
  useEffect(() => setPage(1), [timeParams]);
  // The list keeps what it was asked for: rows of another filter, period or page are
  // not shown when the newest request failed
  const request = useMemo(
    () => ({
      ...filters,
      ...timeParams,
      status: STATUS_CHIPS.find((c) => c.key === chip)?.statuses?.join(','),
      page,
      page_size: pageSize,
    }),
    [filters, timeParams, chip, page, pageSize]
  );
  const list = useLoader(
    () => listApi(request).then((res) => ({ ...res, request })),
    [request]
  );
  const isCurrent = list.data?.request === request;
  const data = list.error && !isCurrent ? null : list.data;
  const counts = useMemo(
    () => countByChip(data?.status_counts),
    [data]
  );
  const jobs = data?.items || [];
  // The last row of the last page was deleted: go to the page that is now the last one
  useEffect(() => {
    if (isCurrent && page > 1 && !list.data.items?.length)
      setPage(Math.min(page - 1, Math.max(1, Math.ceil(list.data.total / pageSize))));
  }, [isCurrent, list.data, page, pageSize]);
  const hasRunningJobs =
    jobs.some((j) => !JOB_TERMINAL.includes(j.status)) || counts?.RUNNING > 0;
  const refresh = list.reload;
  usePolling(() => refresh(true), 4000, hasRunningJobs);
  return {
    jobs,
    total: data?.total || 0,
    loading: list.loading,
    error: list.error,
    counts,
    live: hasRunningJobs,
    updatedAt: list.updatedAt,
    inPeriod: hasDateRange,
    refresh,
    page,
    setPage,
    pageSize,
    setPageSize,
  };
};

/** Status chips with the number of jobs in each. */
export const StatusChips = ({ value, onChange, counts }) => (
  <div className={styles.chipRow} role="tablist" aria-label="Status">
    {STATUS_CHIPS.map((c) => (
      <button
        key={c.key || 'all'}
        type="button"
        role="tab"
        aria-selected={value === c.key}
        title={c.hint}
        className={clsx(styles.chip, value === c.key && styles.chipActive)}
        onClick={() => onChange(c.key)}
      >
        {c.key === 'RUNNING' && counts?.RUNNING > 0 && (
          <span className={jobStyles.chipRunning} />
        )}
        {c.label} {counts?.[c.key || 'all'] ?? ''}
      </button>
    ))}
  </div>
);

/** Footer: running / failed / completed (click = filter) + last refresh + Refresh. */
export const buildJobFooter = ({ history, chip, setChip, noun }) => {
  const c = history.counts;
  return {
    status: (
      <>
        <FooterStat
          label="running"
          value={c?.RUNNING}
          tone={c?.RUNNING ? 'warn' : undefined}
          hint={`${noun} queued or in progress — click to show them`}
          onClick={() => setChip(chip === 'RUNNING' ? '' : 'RUNNING')}
        />
        <FooterStat
          label="failed"
          value={c?.FAILED}
          tone={c?.FAILED ? 'bad' : undefined}
          hint={`Failed or timed out ${noun} — click to show them`}
          onClick={() => setChip(chip === 'FAILED' ? '' : 'FAILED')}
        />
        <FooterStat
          label="completed"
          value={c?.COMPLETED}
          tone={c?.COMPLETED ? 'ok' : undefined}
          hint={`Completed ${noun} — click to show them`}
          onClick={() => setChip(chip === 'COMPLETED' ? '' : 'COMPLETED')}
        />
        <FooterStat
          label="total"
          value={c?.all}
          hint={`All ${noun} matching the device / template / search filters`}
        />
      </>
    ),
    actions: (
      <>
        {history.error && (
          <span className={styles.bad} title={errorMessage(history.error)}>
            ✕ could not refresh
          </span>
        )}
        <span
          className={styles.muted}
          title={
            history.live
              ? 'A job is running: the list refreshes every 4 s'
              : 'Last refresh'
          }
        >
          {history.live && (
            <Icon icon="lucide:loader-2" className="spin" width={12} />
          )}{' '}
          {history.live ? 'live · ' : ''}
          {history.updatedAt
            ? formatClock(history.updatedAt)
            : '—'}
        </span>
        <RefreshButton loading={history.loading} onClick={() => history.refresh()} />
      </>
    ),
  };
};

/** "1 min 05 s" between two timestamps (running jobs: until now). */
export const formatDuration = (start, end) => {
  if (!start) return '—';
  const s = Math.max(
    0,
    Math.round(
      ((end ? new Date(end) : new Date()).getTime() -
        new Date(start).getTime()) /
        1000
    )
  );
  if (Number.isNaN(s)) return '—';
  if (s < 60) return `${s} s`;
  if (s < 3600)
    return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
};

export const DurationCell = ({ job }) => (
  <span
    className={styles.cellSub}
    title={`Started ${formatDateTime(job.started_at)} · finished ${formatDateTime(job.completed_at)}`}
  >
    {formatDuration(
      job.started_at,
      JOB_TERMINAL.includes(job.status) ? job.completed_at : null
    )}
    {!JOB_TERMINAL.includes(job.status) && job.started_at ? '…' : ''}
  </span>
);

/** inPeriod: a date range is set, so the exact time instead of the age */
export const RequestedCell = ({ job, inPeriod }) => (
  <div title={formatDateTime(job.created_at)}>
    <div className={styles.cellMain}>
      {inPeriod ? formatDateTime(job.created_at) : timeAgo(job.created_at)}
    </div>
    <div className={styles.cellSub}>by {job.requested_by || '—'}</div>
  </div>
);

/** The line counts are calculated before the change is sent; only a completed job applied them. */
const isPlannedChange = (job) => !['COMPLETED', 'NO_CHANGE'].includes(job.status);

/** The change in words, for the details of a job. */
export const ChangeSummary = ({ job }) =>
  job.change_summary ? (
    <>
      {isPlannedChange(job) && <span className={styles.muted}>Planned: </span>}
      {job.change_summary}
    </>
  ) : (
    <ChangeCell job={job} />
  );

export const ChangeCell = ({ job }) => {
  if (job.status === 'NO_CHANGE')
    return <span className={styles.muted}>identical</span>;
  if (!job.lines_added && !job.lines_removed)
    return <span className={styles.muted}>—</span>;
  return (
    <span className={styles.mono} title={job.change_summary || undefined}>
      <span className={styles.ok}>+{job.lines_added}</span>{' '}
      <span className={styles.bad}>−{job.lines_removed}</span>
      {isPlannedChange(job) && <span className={styles.muted}> planned</span>}
    </span>
  );
};

const VERIFY_TEXT = {
  VERIFIED: ['✓ verified', 'ok'],
  NOT_VERIFIED: ['⚠ not verified', 'warn'],
  SKIPPED: ['verification skipped', 'muted'],
};
const READ_BACK_TEXT = ['✓ read back and stored', 'ok'];
const getVerifyText = (job) =>
  job.template_id && job.verification_status === 'VERIFIED'
    ? READ_BACK_TEXT
    : VERIFY_TEXT[job.verification_status];

export const JobStatusCell = ({ job }) => {
  const running = !JOB_TERMINAL.includes(job.status);
  const idx = STAGES.indexOf(job.status);
  const verify = getVerifyText(job);
  return (
    <div title={job.error_message || undefined}>
      <StatusBadge status={job.status} />
      {running && idx >= 0 && (
        <div className={styles.cellSub}>
          step {idx + 1}/{STAGES.length} ·{' '}
          {job.template_id && job.status === 'VERIFYING' ? READ_BACK_LABEL : STEP_LABEL[job.status]}
        </div>
      )}
      {!running && job.error_code && job.status !== 'NO_CHANGE' && (
        <div className={clsx(styles.cellSub, styles.ellipsis)}>
          {formatStatus(job.error_code)}
        </div>
      )}
      {!running && !job.error_code && verify && (
        <div className={clsx(styles.cellSub, styles[verify[1]])}>
          {verify[0]}
        </div>
      )}
    </div>
  );
};

/**
 * Pipeline stepper: ✓ done, current stage, ✕ the stage a job failed in.
 * isDeployment: the last step only reads the configuration back.
 */
export const StageProgress = ({ status, errorCode, isBackupDone, isDeployment = false }) => {
  const terminal = JOB_TERMINAL.includes(status);
  const failedStageIndex =
    ['FAILED', 'TIMEOUT'].includes(status) && FAIL_STAGE[errorCode]
      ? STAGES.indexOf(FAIL_STAGE[errorCode])
      : -1;
  const idx = STAGES.indexOf(status);
  const getStageState = (i) => {
    if (status === 'COMPLETED') return 'done';
    if (status === 'NO_CHANGE') return i <= (isBackupDone ? 2 : 1) ? 'done' : 'skip';
    if (failedStageIndex >= 0)
      return i < failedStageIndex ? 'done' : i === failedStageIndex ? 'fail' : 'skip';
    if (terminal) return 'skip'; // cancelled / failed at an unknown stage
    if (i < idx) return 'done';
    return i === idx ? 'now' : 'todo';
  };
  const stateClasses = {
    done: jobStyles.stepDone,
    now: jobStyles.stepNow,
    fail: jobStyles.stepFail,
    skip: jobStyles.stepSkip,
  };
  const icon = {
    done: 'lucide:check',
    now: 'lucide:loader-2',
    fail: 'lucide:x',
  };
  return (
    <div className={jobStyles.steps}>
      {STAGES.map((s, i) => {
        const st = getStageState(i);
        const isReadBack = isDeployment && s === 'VERIFYING';
        return (
          <div
            key={s}
            className={clsx(jobStyles.step, stateClasses[st])}
            title={isReadBack ? READ_BACK_HINT : STEP_HINT[s]}
          >
            <div className={jobStyles.stepBar} />
            <span className={jobStyles.stepLabel}>
              {icon[st] && (
                <Icon
                  icon={icon[st]}
                  width={12}
                  className={st === 'now' ? 'spin' : undefined}
                />
              )}
              {isReadBack ? READ_BACK_LABEL : STEP_LABEL[s]}
            </span>
          </div>
        );
      })}
    </div>
  );
};

/** version id → { version_number, collected_at, source, … } for the given devices (cached). */
export const useConfigVersionMap = (deviceIds) => {
  const [map, setMap] = useState({});
  const [refreshCount, setRefreshCount] = useState(0);
  const requestedIds = useRef(new Set());
  const key = [...new Set((deviceIds || []).filter(Boolean))].sort().join(',');
  useEffect(() => {
    const missing = (key ? key.split(',') : []).filter(
      (id) => !requestedIds.current.has(id)
    );
    if (!missing.length) return;
    missing.forEach((id) => requestedIds.current.add(id));
    Promise.all(
      missing.map((id) => listConfigVersionsApi(Number(id)).catch(() => []))
    ).then((lists) =>
      setMap((m) => {
        const next = { ...m };
        lists.flat().forEach((v) => {
          if (v?.id) next[v.id] = v;
        });
        return next;
      })
    );
  }, [key, refreshCount]);
  // Re-read a device's versions (e.g. a job just created new backups)
  const reloadVersions = (deviceId) => {
    requestedIds.current.delete(String(deviceId));
    setRefreshCount((b) => b + 1);
  };
  return [map, reloadVersions];
};

/** "v12" for a config version id (falls back to "#id" until the version list loads). */
export const VersionRef = ({ id, map, deviceId }) => {
  if (!id) return <span className={styles.muted}>—</span>;
  const v = map?.[id];
  const label = v ? `v${v.version_number}` : `#${id}`;
  return (
    <Link
      href={`/ncm/backups?device=${deviceId}`}
      className={styles.linkButton}
      title={
        v
          ? `Backup v${v.version_number} · ${formatDateTime(v.collected_at)} · ${(v.source || '').toLowerCase()} — open Backups`
          : `Config version id ${id} — open Backups`
      }
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </Link>
  );
};

/** What actually changed on the device: diff between the backup before and after a job. */
export const AppliedDiff = ({ deviceId, fromId, toId }) => {
  const [open, setOpen] = useState(false);
  const { data, loading, error } = useLoader(
    () =>
      open && fromId && toId
        ? getConfigDiffApi(deviceId, fromId, toId)
        : Promise.resolve(null),
    [open, deviceId, fromId, toId]
  );
  if (!fromId || !toId) return null;
  const diffSummary = data?.diff_summary;
  return (
    <div className={styles.form}>
      <div className={jobStyles.sectionTitle}>
        Applied change
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => setOpen((o) => !o)}
        >
          {open
            ? 'Hide diff'
            : 'Show diff of the backup before vs after (read-only)'}
        </button>
      </div>
      {open && loading && <span className={styles.muted}>Loading diff…</span>}
      {open && error && (
        <span className={styles.bad}>{errorMessage(error)}</span>
      )}
      {open && data && (
        <>
          <div className={styles.inlineStats}>
            <span>
              v{data.v1?.version_number} → v{data.v2?.version_number}
            </span>
            <span className={styles.ok}>+{diffSummary?.lines_added ?? 0}</span>
            <span className={styles.bad}>−{diffSummary?.lines_removed ?? 0}</span>
          </div>
          <DiffView
            diff={data.unified_diff}
            emptyText="The configuration is identical before and after."
          />
        </>
      )}
    </div>
  );
};

export const ErrorBox = ({ job }) =>
  job.error_message && job.status !== 'NO_CHANGE' ? (
    <div className={jobStyles.errorBox}>
      {job.error_code && <strong>{formatStatus(job.error_code)}</strong>}
      {job.error_message}
    </div>
  ) : null;

/** Guided-flow step indicator: [{label, done}] */
export const WizardSteps = ({ steps, active, onPick }) => (
  <div className={jobStyles.wizardSteps}>
    {steps.map((s, i) => (
      <button
        key={s.label}
        type="button"
        disabled={!onPick || !s.reachable}
        onClick={() => onPick?.(i)}
        className={clsx(
          jobStyles.wizardStep,
          i === active && jobStyles.wizardStepActive,
          s.done && i !== active && jobStyles.wizardStepDone
        )}
      >
        <span className={jobStyles.wizardStepNum}>
          {s.done && i !== active ? (
            <Icon icon="lucide:check" width={12} />
          ) : (
            i + 1
          )}
        </span>
        {s.label}
      </button>
    ))}
  </div>
);

/** "v3" of the template a job deployed */
const formatTemplateVersion = (job) =>
  job.template_version_number ? `v${job.template_version_number}` : '';

export const getDeviceLabel = (id, names) => {
  const d = names?.[id];
  return d ? `${d.name} (${d.ip})` : `Device #${id}`;
};

/* ════════════════════════════════════════════════════════════════════════════
 * Deployments screen
 * ════════════════════════════════════════════════════════════════════════════ */

const MAX_DEVICES = 25;

/** The devices of a deployment whose job could not be created, with the reason. */
const NotStartedDevices = ({ devices, onClose }) => (
  <div className={jobStyles.errorBox}>
    <strong>
      Not started on {devices.length} device{devices.length === 1 ? '' : 's'}
    </strong>
    {devices.map((d) => (
      <div key={d.id}>
        {d.label}: {d.error}
      </div>
    ))}
    {onClose && (
      <button type="button" className={styles.linkButton} onClick={onClose}>
        Dismiss
      </button>
    )}
  </div>
);

const Deployments = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const getUrlNumber = (k) =>
    searchParams.get(k) && !Number.isNaN(Number(searchParams.get(k)))
      ? Number(searchParams.get(k))
      : null;
  const presetTemplate = getUrlNumber('template');
  const presetJob = getUrlNumber('job');

  const [filters, setFilters] = useState({
    search: '',
    device_id: getUrlNumber('device'),
    template_id: '',
  });
  const [chip, setChipState] = useState('');
  const [wizard, setWizard] = useState(
    presetTemplate
      ? { template_id: presetTemplate }
      : searchParams.get('new')
        ? {}
        : null
  );
  // ?new=1 also works when this screen is already open (command palette)
  const isNewRequested = Boolean(searchParams.get('new'));
  useEffect(() => {
    if (isNewRequested) setWizard((w) => w || {});
  }, [isNewRequested]);
  const [notStarted, setNotStarted] = useState([]);
  const [detail, setDetail] = useState(null);
  const [ask, confirmDialog] = useConfirm();

  const deviceNames = useDeviceNames();
  const { data: templatesData, error: templatesError } = useLoader(
    () => listTemplatesApi({ page_size: 500 }),
    []
  );
  const templates = useMemo(() => templatesData?.items || [], [templatesData]);
  const templateName = (id) =>
    templates.find((t) => t.id === id)?.name || `Template #${id}`;

  const history = useJobHistory(listDeploymentsApi, filters, chip);
  const { jobs } = history;
  const [configVersions, reloadVersions] = useConfigVersionMap(
    detail ? [detail.device_id] : []
  );

  const setFilter = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    history.setPage(1);
  };
  const setChip = (c) => {
    setChipState(c);
    history.setPage(1);
  };

  // ?job=ID (links from Rollbacks / Overview) opens that job
  useEffect(() => {
    if (!presetJob) return;
    getDeploymentApi(presetJob)
      .then(setDetail)
      .catch((e) => toast.error(errorMessage(e, 'Deployment not found')));
  }, [presetJob]);

  usePolling(
    async () => {
      try {
        const updatedJob = await getDeploymentApi(detail.job_id);
        // Another job may have been opened, or the window closed, in the meantime
        setDetail((cur) => (cur?.job_id === updatedJob.job_id ? updatedJob : cur));
        if (JOB_TERMINAL.includes(updatedJob.status)) {
          reloadVersions(updatedJob.device_id); // new pre/post backups exist now
          history.refresh(true);
        }
      } catch {
        /* keep last state */
      }
    },
    3000,
    Boolean(detail) && !JOB_TERMINAL.includes(detail?.status)
  );

  const closeDetail = () => {
    setDetail(null);
    if (presetJob) router.replace('/ncm/jobs');
  };

  const confirmCancel = (job) =>
    ask({
      title: `Cancel deployment #${job.job_id}`,
      message: `Stop the deployment of ${templateName(job.template_id)} to ${getDeviceLabel(job.device_id, deviceNames)}.`,
      changes: [
        `The job is marked CANCELLED before any configuration is applied (now: ${STEP_LABEL[job.status] || job.status})`,
        'The device configuration is not changed',
        'Jobs that already reached Apply / Read back cannot be cancelled — the server refuses',
      ],
      danger: true,
      warning: 'Cancelling stops a configuration change in progress.',
      confirmLabel: 'Cancel job',
      onConfirm: async () => {
        try {
          const res = await cancelDeploymentApi(job.job_id);
          if (res.status === 'CANCELLED')
            toast.success(`Deployment #${job.job_id} cancelled`);
          else
            toast.warning(
              `Deployment #${job.job_id} was not cancelled: ${res.error_message || formatStatus(res.status)}`
            );
          setDetail((cur) => (cur?.job_id === job.job_id ? res : cur));
          history.refresh(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  const confirmDelete = (job) =>
    ask({
      title: `Delete deployment record #${job.job_id}`,
      message: 'Remove this job from the deployment history.',
      changes: [
        'Only the job record is deleted',
        'The device configuration is NOT changed or rolled back',
        'Its pre- and post-deployment backups stay in Backups',
      ],
      danger: true,
      confirmLabel: 'Delete record',
      onConfirm: async () => {
        try {
          await deleteDeploymentApi(job.job_id);
          toast.success(`Deployment #${job.job_id} record deleted`);
          if (detail?.job_id === job.job_id) closeDetail();
          history.refresh(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  // Roll back = guided flow on Rollbacks (diff vs current + confirmation there)
  const rollbackHref = (job) =>
    `/ncm/jobs?tab=restores&device=${job.device_id}&version=${job.pre_backup_config_version_id}&deployment=${job.job_id}`;
  const canRollback = (job) =>
    Boolean(job.pre_backup_config_version_id) &&
    JOB_TERMINAL.includes(job.status);

  const columns = [
    { key: 'job_id', label: 'Job', width: 90 },
    { key: 'device_id', label: 'Device' },
    { key: 'template', label: 'Template' },
    { key: 'status', label: 'Status' },
    { key: 'change', label: 'Change' },
    { key: 'requested', label: 'Requested' },
    { key: 'duration', label: 'Duration' },
    { key: 'actions', label: '', align: 'right' },
  ];

  const renderCell = (j, col) => {
    switch (col.key) {
      case 'job_id':
        return (
          <div title={j.description || j.change_reason || undefined}>
            <strong>#{j.job_id}</strong>
            {(j.description || j.change_reason) && (
              <div
                className={clsx(styles.cellSub, styles.ellipsis)}
                style={{ maxWidth: 160 }}
              >
                {j.description || j.change_reason}
              </div>
            )}
          </div>
        );
      case 'device_id':
        return <DeviceLabel id={j.device_id} names={deviceNames} />;
      case 'template':
        return (
          <div>
            <div
              className={clsx(styles.cellMain, styles.ellipsis)}
              style={{ maxWidth: 220 }}
              title={templateName(j.template_id)}
            >
              {templateName(j.template_id)}
            </div>
            <div className={styles.cellSub}>{formatTemplateVersion(j)}</div>
          </div>
        );
      case 'status':
        return <JobStatusCell job={j} />;
      case 'change':
        return <ChangeCell job={j} />;
      case 'requested':
        return <RequestedCell job={j} inPeriod={history.inPeriod} />;
      case 'duration':
        return <DurationCell job={j} />;
      case 'actions':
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
            {canRollback(j) && (
              <AdminOnly>
                <IconButton
                  icon="lucide:undo-2"
                  title="Roll back to the pre-deployment backup (review the diff first)"
                  onClick={() => router.push(rollbackHref(j))}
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
      default:
        return j[col.key];
    }
  };

  const hasFilters =
    chip || filters.search || filters.device_id || filters.template_id;

  return (
    <NcmPage
      title="Jobs"
      adminNote="Only administrators can start, cancel or delete deployments."
      icon="lucide:list-checks"
      tabs={<PageTabs tabs={JOB_TABS} value="deployments" />}
      description="Send a template to devices. Every job backs up the device first, applies and saves the change, then reads the configuration back and stores it."
      actions={
        <AdminOnly>
          <Button variant="primary" onClick={() => setWizard({})}>
            <Icon icon="lucide:plus" width={16} /> New deployment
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
              placeholder="Search description / reason…"
            />
            <div className={jobStyles.subFilter}>
              <FilterSelect
                value={filters.template_id}
                onChange={(v) => setFilter('template_id', v)}
                options={templates.map((t) => ({
                  value: t.id,
                  label: t.active ? t.name : `${t.name} (disabled)`,
                }))}
                placeholder="Any template"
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
      footer={buildJobFooter({ history, chip, setChip, noun: 'deployments' })}
    >
      {notStarted.length > 0 && (
        <NotStartedDevices devices={notStarted} onClose={() => setNotStarted([])} />
      )}
      <div className={clsx(styles.panel, styles.fillPanel, jobStyles.tableArea)}>
        <DataTable
          className={styles.fillTable}
          columns={columns}
          data={jobs}
          keyExtractor={(j) => j.job_id}
          renderCell={renderCell}
          isLoading={history.loading && !jobs.length}
          onRowClick={(j) => setDetail(j)}
          emptyTitle={
            history.error
              ? 'Could not load deployments'
              : hasFilters
                ? 'No matching deployments'
                : history.inPeriod
                  ? 'No deployments in the selected period'
                  : 'No deployments yet'
          }
          emptyMessage={
            history.error
              ? errorMessage(history.error)
              : hasFilters
                ? 'Clear the status chip or filters to see all jobs.'
                : 'A deployment pushes a template to one or more devices.'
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
          <DeploymentWizard
            initial={wizard}
            templates={templates}
            templatesError={templatesError}
            deviceNames={deviceNames}
            onClose={() => {
              setWizard(null);
              if (searchParams.toString()) router.replace('/ncm/jobs');
            }}
            onDone={(created, failed) => {
              setWizard(null);
              if (searchParams.toString()) router.replace('/ncm/jobs');
              history.refresh(true);
              setNotStarted(failed);
              if (created.length === 1) setDetail(created[0]);
              // All statuses: a job that fails at once must stay in sight
              else setChip('');
            }}
          />
        </AdminOnly>
      )}

      <Modal
        isOpen={Boolean(detail)}
        onClose={closeDetail}
        title={detail ? `Deployment #${detail.job_id}` : ''}
        className={styles.wideModal}
      >
        {detail && (
          <DeploymentDetail
            job={detail}
            templateName={templateName}
            configVersions={configVersions}
            deviceNames={deviceNames}
            onCancel={() => confirmCancel(detail)}
            onDelete={() => confirmDelete(detail)}
            rollbackHref={canRollback(detail) ? rollbackHref(detail) : null}
            onRetry={() => {
              const values = Object.fromEntries(
                Object.entries(detail.variables || {}).filter(
                  ([, v]) => !String(v).includes('REDACTED')
                )
              );
              const secrets = Object.keys(detail.variables || {}).filter(
                (name) => !(name in values)
              );
              setDetail(null);
              setWizard({
                template_id: detail.template_id,
                device_ids: [detail.device_id],
                values,
                secrets,
                description: detail.description || '',
                change_reason: detail.change_reason || '',
              });
            }}
          />
        )}
      </Modal>

      {confirmDialog}
    </NcmPage>
  );
};

const DeploymentDetail = ({
  job,
  templateName,
  configVersions,
  deviceNames,
  onCancel,
  onDelete,
  rollbackHref,
  onRetry,
}) => {
  const router = useRouter();
  const terminal = JOB_TERMINAL.includes(job.status);
  const vars = Object.entries(job.variables || {});
  const verify = getVerifyText(job);
  return (
    <div className={styles.form}>
      <div className={jobStyles.detailHead}>
        <StatusBadge status={job.status} />
        {verify && (
          <span
            className={clsx(
              styles.pill,
              verify[1] === 'ok' && styles.pillOk,
              verify[1] === 'warn' && styles.pillWarn
            )}
          >
            {verify[0]}
          </span>
        )}
        <span className={styles.muted}>
          {templateName(job.template_id)} {formatTemplateVersion(job)} →{' '}
          {getDeviceLabel(job.device_id, deviceNames)}
        </span>
        <div className={jobStyles.detailHeadEnd}>
          {CANCELLABLE.includes(job.status) && (
            <AdminOnly>
              <Button variant="danger" size="sm" onClick={onCancel}>
                <Icon icon="lucide:square" width={13} /> Cancel job
              </Button>
            </AdminOnly>
          )}
          {rollbackHref && (
            <AdminOnly>
              <Button
                variant="secondary"
                size="sm"
                title="Opens Rollbacks with this pre-deployment backup: review the diff, then confirm"
                onClick={() => router.push(rollbackHref)}
              >
                <Icon icon="lucide:undo-2" width={13} /> Roll back…
              </Button>
            </AdminOnly>
          )}
          {terminal && (
            <AdminOnly>
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <Icon icon="lucide:repeat" width={13} /> Deploy again…
              </Button>
            </AdminOnly>
          )}
        </div>
      </div>

      <StageProgress status={job.status} errorCode={job.error_code} isDeployment />
      <ErrorBox job={job} />

      <dl className={styles.kv}>
        <dt>Device</dt>
        <dd>
          <DeviceLabel id={job.device_id} names={deviceNames} />
        </dd>
        <dt>Template</dt>
        <dd>
          {templateName(job.template_id)}{' '}
          <span className={styles.muted}>{formatTemplateVersion(job)}</span>
        </dd>
        <dt>Change</dt>
        <dd>
          <ChangeSummary job={job} />
        </dd>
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
        {job.description && (
          <>
            <dt>Description</dt>
            <dd>{job.description}</dd>
          </>
        )}
        {job.change_reason && (
          <>
            <dt>Reason / ticket</dt>
            <dd>{job.change_reason}</dd>
          </>
        )}
        <dt title="Taken just before the change — this is the rollback point">
          Pre-deployment backup
        </dt>
        <dd>
          <VersionRef
            id={job.pre_backup_config_version_id}
            map={configVersions}
            deviceId={job.device_id}
          />
          {rollbackHref && (
            <AdminOnly>
              {' · '}
              <Link href={rollbackHref} className={styles.linkButton}>
                roll back to it…
              </Link>
            </AdminOnly>
          )}
        </dd>
        <dt>Post-deployment backup</dt>
        <dd>
          <VersionRef
            id={job.post_deployment_config_version_id}
            map={configVersions}
            deviceId={job.device_id}
          />
        </dd>
        <dt title="The rendered configuration is not stored with the job, only its SHA-256 hash">
          Rendered config
        </dt>
        <dd
          className={styles.mono}
          title={job.rendered_config_hash || undefined}
        >
          {job.rendered_config_hash
            ? `sha256 ${job.rendered_config_hash.slice(0, 16)}…`
            : '—'}
        </dd>
        <dt>Variables</dt>
        <dd>
          {vars.length ? (
            <div className={jobStyles.varTable}>
              {vars.flatMap(([k, v]) => [
                <span key={`k-${k}`}>{k}</span>,
                <span key={`v-${k}`}>{String(v)}</span>,
              ])}
            </div>
          ) : (
            <span className={styles.muted}>none</span>
          )}
        </dd>
      </dl>

      <AppliedDiff
        deviceId={job.device_id}
        fromId={job.pre_backup_config_version_id}
        toId={job.post_deployment_config_version_id}
      />

      <div className={styles.formActions}>
        <Button
          variant="secondary"
          onClick={() => router.push(`/ncm/backups?device=${job.device_id}`)}
        >
          <Icon icon="lucide:archive" width={14} /> Device backups
        </Button>
        {terminal && (
          <AdminOnly>
            <Button variant="secondary" onClick={onDelete}>
              <Icon icon="lucide:trash-2" width={14} /> Delete record
            </Button>
          </AdminOnly>
        )}
      </div>
    </div>
  );
};

/* ── New deployment: template → devices → values → preview → confirm ────────── */

const WIZARD_STEPS = ['Template', 'Devices', 'Values', 'Preview & deploy'];

const DeploymentWizard = ({
  initial,
  templates,
  templatesError,
  deviceNames,
  onClose,
  onDone,
}) => {
  const [step, setStep] = useState(initial.template_id ? 1 : 0);
  const [templateId, setTemplateId] = useState(initial.template_id || '');
  const [deviceIds, setDeviceIds] = useState(initial.device_ids || []);
  const [values, setValues] = useState(initial.values || {});
  const [meta, setMeta] = useState({
    description: initial.description || '',
    change_reason: initial.change_reason || '',
  });
  const [previews, setPreviews] = useState(null); // { [deviceId]: {state, data, error} }
  const [focus, setFocus] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notStarted, setNotStarted] = useState([]);
  const previewSeq = useRef(0);

  const template = templates.find((t) => String(t.id) === String(templateId));
  const activeTemplates = templates.filter((t) => t.active);

  // forId: version and variables of the template chosen before are not used for this one
  const activeState = useLoader(
    () =>
      templateId
        ? listTemplateVersionsApi(templateId, {
            status: 'ACTIVE',
            page_size: 1,
          }).then((res) => ({ ...res, forId: templateId }))
        : Promise.resolve(null),
    [templateId]
  );
  const activeReady = activeState.data?.forId === templateId;
  const activeVersion = (activeReady && activeState.data.items?.[0]) || null;

  const variablesState = useLoader(
    () =>
      templateId
        ? listTemplateVariablesApi(templateId, { page_size: 500 }).then(
            (res) => ({ ...res, forId: templateId })
          )
        : Promise.resolve(null),
    [templateId]
  );
  const variablesReady = variablesState.data?.forId === templateId;
  const variables = variablesReady ? variablesState.data.items || [] : [];
  const loadFailed =
    (!activeReady && !activeState.loading && activeState.error) ||
    (!variablesReady && !variablesState.loading && variablesState.error);
  const templateLoading =
    Boolean(templateId) && !loadFailed && (!activeReady || !variablesReady);
  const missingVars = variables
    .filter(
      (v) =>
        v.required &&
        (v.default_value === null || v.default_value === '') &&
        !String(values[v.name] ?? '').trim()
    )
    .map((v) => v.name);
  // "Deploy again": secret values are not stored with a job, so they must be typed again
  const missingSecrets =
    String(templateId) === String(initial.template_id)
      ? (initial.secrets || []).filter(
          (name) => !String(values[name] ?? '').trim()
        )
      : [];

  // Any change to the inputs invalidates the preview
  const invalidate = () => {
    previewSeq.current += 1;
    setPreviews(null);
  };

  const templateProblem = !templateId
    ? 'Choose a template'
    : template && !template.active
      ? 'This template is disabled'
      : loadFailed
        ? 'The template could not be loaded'
        : templateLoading
          ? 'Loading the template…'
          : !activeVersion
            ? 'This template has no ACTIVE version — promote one in Templates first'
            : null;
  const deviceProblem = !deviceIds.length
    ? 'Choose at least one device'
    : deviceIds.length > MAX_DEVICES
      ? `At most ${MAX_DEVICES} devices per deployment`
      : null;
  const valuesProblem = missingVars.length
    ? `Required: ${missingVars.join(', ')}`
    : null;

  const results = previews ? deviceIds.map((id) => previews[id]) : [];
  const previewing = results.some((r) => r?.state === 'loading');
  const failedPreviews = deviceIds.filter(
    (id) => previews?.[id]?.state === 'error'
  );
  const allPreviewsReady =
    previews &&
    deviceIds.length > 0 &&
    deviceIds.every((id) => previews[id]?.state === 'ok');

  const runPreviews = async () => {
    if (!activeVersion) return;
    const seq = ++previewSeq.current;
    const vars = removeEmptyValues(values);
    setPreviews(
      Object.fromEntries(deviceIds.map((id) => [id, { state: 'loading' }]))
    );
    setFocus(deviceIds[0]);
    await Promise.all(
      deviceIds.map(async (id) => {
        let entry;
        try {
          const data = await previewTemplateApi({
            template_id: Number(templateId),
            device_id: id,
            variables: vars,
            version_id: activeVersion.id,
          });
          entry =
            data.template_version_id === activeVersion.id
              ? { state: 'ok', data }
              : {
                  state: 'error',
                  error: `Rendered version #${data.template_version_id}, expected the ACTIVE version v${activeVersion.version_number}`,
                };
        } catch (e) {
          entry = { state: 'error', error: errorMessage(e, 'Preview failed') };
        }
        if (seq === previewSeq.current)
          setPreviews((p) => (p ? { ...p, [id]: entry } : p));
      })
    );
  };

  const goto = (i) => {
    setStep(i);
    if (i === 3 && !previews) runPreviews();
  };

  const deploy = async () => {
    setBusy(true);
    setNotStarted([]);
    const vars = removeEmptyValues(values);
    const created = [];
    const failed = [];
    // One job per device, one after the other (each device is locked by its own job)
    for (const id of deviceIds) {
      try {
        const job = await createDeploymentApi({
          template_id: Number(templateId),
          template_version_id: activeVersion.id, // exactly the version that was previewed
          device_id: id,
          variables: vars,
          description: meta.description || null,
          change_reason: meta.change_reason || null,
          async_execution: true,
        });
        created.push(job);
      } catch (e) {
        failed.push({
          id,
          label: getDeviceLabel(id, deviceNames),
          error: errorMessage(e),
        });
      }
    }
    setBusy(false);
    setConfirming(false);
    if (created.length)
      toast.success(
        created.length === 1
          ? `Deployment #${created[0].job_id} started`
          : `${created.length} deployments started`
      );
    if (failed.length)
      toast.error(
        `Not started on ${failed.length} device${failed.length === 1 ? '' : 's'}`
      );
    if (created.length) onDone(created, failed);
    else setNotStarted(failed);
  };

  const steps = [
    { label: WIZARD_STEPS[0], done: !templateProblem, reachable: true },
    {
      label: `${WIZARD_STEPS[1]}${deviceIds.length ? ` (${deviceIds.length})` : ''}`,
      done: !templateProblem && !deviceProblem,
      reachable: !templateProblem,
    },
    {
      label: WIZARD_STEPS[2],
      done: !templateProblem && !deviceProblem && !valuesProblem && step > 2,
      reachable: !templateProblem && !deviceProblem,
    },
    {
      label: WIZARD_STEPS[3],
      done: Boolean(allPreviewsReady),
      reachable: !templateProblem && !deviceProblem && !valuesProblem,
    },
  ];
  // First unmet requirement up to the current step
  const stepProblem = [templateProblem, deviceProblem, valuesProblem]
    .slice(0, step + 1)
    .find(Boolean);

  const getChangeText = (id) => {
    const d = previews?.[id]?.data?.diff;
    if (!d) return 'rendered (no device diff)';
    if (d.template_type === 'PARTIAL')
      return 'partial template: lines are appended';
    if (d.unified_diff !== undefined)
      return `+${d.lines_added} lines vs latest backup; ${d.lines_removed} lines only on the device are not removed`;
    return d.info || '—';
  };

  const focused = focus != null ? previews?.[focus] : null;
  const focusedDiff = focused?.data?.diff;

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      title="New deployment"
      className={styles.wideModal}
    >
      <div className={styles.form}>
        <WizardSteps steps={steps} active={step} onPick={goto} />

        <div className={jobStyles.wizardBody}>
          {notStarted.length > 0 && <NotStartedDevices devices={notStarted} />}
          {loadFailed && (
            <div className={jobStyles.errorBox}>
              <strong>Could not load the template</strong>
              {errorMessage(loadFailed)}{' '}
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  activeState.reload();
                  variablesState.reload();
                }}
              >
                Try again
              </button>
            </div>
          )}
          {missingSecrets.length > 0 && (
            <div className={styles.notice}>
              Secret values are not kept with a job. Enter them again in the
              Values step: {missingSecrets.join(', ')}. Without a value the default
              of the template is used.
            </div>
          )}
          {step === 0 && (
            <>
              <FormRow
                label="Template"
                required
                hint="Only the template's ACTIVE version is deployed"
              >
                <SelectComponent
                  options={activeTemplates.map((t) => ({
                    value: t.id,
                    label: `${t.name}${t.vendor ? ` · ${t.vendor}` : ''}${t.platform ? ` / ${t.platform}` : ''}`,
                  }))}
                  value={templateId}
                  placeholder={templatesError ? 'Could not load the templates' : 'Select template…'}
                  onChange={(e) => {
                    setTemplateId(e.target.value);
                    setValues({});
                    invalidate();
                  }}
                  menuPortalTarget={
                    typeof document !== 'undefined' ? document.body : null
                  }
                />
              </FormRow>
              {template && (
                <div className={jobStyles.factRow}>
                  {activeVersion ? (
                    <span
                      className={clsx(styles.pill, styles.pillOk)}
                      title={`Created by ${activeVersion.created_by || '—'} · ${formatDateTime(activeVersion.created_at)}`}
                    >
                      ✓ ACTIVE v{activeVersion.version_number}
                    </span>
                  ) : (
                    activeReady && (
                      <span className={clsx(styles.pill, styles.pillBad)}>
                        ✕ no ACTIVE version
                      </span>
                    )
                  )}
                  <span
                    className={styles.pill}
                    title={
                      template.template_type !== 'FULL'
                        ? 'Lines are appended to the running configuration'
                        : 'All lines of the template are sent; other lines on the device stay'
                    }
                  >
                    {template.template_type !== 'FULL'
                      ? 'Partial (append)'
                      : 'Full config'}
                  </span>
                  {template.vendor && (
                    <span className={styles.pill}>{template.vendor}</span>
                  )}
                  {template.platform && (
                    <span className={styles.pill}>{template.platform}</span>
                  )}
                  {template.model_pattern && (
                    <span
                      className={styles.pill}
                      title="Device model must match"
                    >
                      model ~ {template.model_pattern}
                    </span>
                  )}
                  <Link
                    href="/ncm/templates"
                    className={styles.linkButton}
                    target="_blank"
                  >
                    open in Templates ↗
                  </Link>
                </div>
              )}
              {templateId && templates.length > 0 && !template && (
                <div className={styles.notice}>
                  Template #{String(templateId)} was not found.
                </div>
              )}
              {template?.description && (
                <span className={styles.muted}>{template.description}</span>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <FormRow
                label="Target devices"
                required
                hint={`Enrolled (ACTIVE) devices only · up to ${MAX_DEVICES}. ${template?.vendor ? `Template is for ${template.vendor}${template.platform ? ` / ${template.platform}` : ''}; ` : ''}incompatible devices are flagged in the preview.`}
              >
                <DevicePicker
                  value={deviceIds}
                  isMulti
                  activeOnly
                  placeholder="Search and add devices…"
                  onChange={(v) => {
                    setDeviceIds((v || []).map(Number));
                    invalidate();
                  }}
                />
              </FormRow>
            </>
          )}

          {step === 2 && (
            <>
              {variables.length ? (
                <VariableInputs
                  variables={variables}
                  values={values}
                  onChange={(v) => {
                    setValues(v);
                    invalidate();
                  }}
                />
              ) : (
                variablesReady && (
                  <span className={styles.muted}>
                    This template has no variables.
                  </span>
                )
              )}
              <div className={styles.formGrid}>
                <FormRow label="Description">
                  <input
                    className={styles.input}
                    value={meta.description}
                    placeholder="e.g. Add guest VLAN 30"
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, description: e.target.value }))
                    }
                  />
                </FormRow>
                <FormRow label="Change reason / ticket">
                  <input
                    className={styles.input}
                    value={meta.change_reason}
                    placeholder="e.g. CHG-1234"
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, change_reason: e.target.value }))
                    }
                  />
                </FormRow>
              </div>
            </>
          )}

          {step === 3 && (
            <div className={jobStyles.previewSplit}>
              <div className={jobStyles.previewList}>
                {deviceIds.map((id) => {
                  const r = previews?.[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={clsx(
                        styles.listItem,
                        jobStyles.pickItem,
                        focus === id && styles.listItemActive
                      )}
                      onClick={() => setFocus(id)}
                    >
                      <div className={styles.listItemMain}>
                        <div className={clsx(styles.cellMain, styles.ellipsis)}>
                          {deviceNames[id]?.name || `Device #${id}`}
                        </div>
                        <div
                          className={clsx(styles.cellSub, styles.ellipsis)}
                          title={r?.error || undefined}
                        >
                          {!r || r.state === 'loading'
                            ? 'rendering…'
                            : r.state === 'error'
                              ? r.error
                              : getChangeText(id)}
                        </div>
                      </div>
                      <span
                        className={clsx(
                          styles.pill,
                          r?.state === 'ok' && styles.pillOk,
                          r?.state === 'error' && styles.pillBad
                        )}
                      >
                        {!r || r.state === 'loading' ? (
                          <Icon
                            icon="lucide:loader-2"
                            className="spin"
                            width={12}
                          />
                        ) : r.state === 'ok' ? (
                          '✓'
                        ) : (
                          '✕'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className={jobStyles.previewDetail}>
                {!focused || focused.state === 'loading' ? (
                  <span className={styles.muted}>Rendering preview…</span>
                ) : focused.state === 'error' ? (
                  <div className={jobStyles.errorBox}>
                    <strong>Cannot deploy to this device</strong>
                    {focused.error}
                  </div>
                ) : (
                  <>
                    {focusedDiff?.unified_diff !== undefined && (
                      <>
                        <div className={jobStyles.sectionTitle}>
                          Change vs latest backup
                          <span className={styles.inlineStats}>
                            <span className={styles.ok}>
                              +{focusedDiff.lines_added}
                            </span>
                            <span className={styles.bad}>
                              −{focusedDiff.lines_removed}
                            </span>
                          </span>
                        </div>
                        {focusedDiff.lines_removed > 0 && (
                          <div className={clsx(styles.notice, styles.noticeInfo)}>
                            Lines marked − are only on the device. They are not
                            removed: only the lines of the template are sent.
                          </div>
                        )}
                        <DiffView
                          diff={focusedDiff.unified_diff}
                          emptyText="Identical to the latest backup — the job will end as “No change”."
                        />
                      </>
                    )}
                    {focusedDiff?.info && (
                      <div className={clsx(styles.notice, styles.noticeInfo)}>
                        {focusedDiff.info}
                      </div>
                    )}
                    <div className={jobStyles.sectionTitle}>
                      Rendered configuration
                      <span className={styles.muted}>
                        {
                          (focused.data.rendered_configuration || '').split(
                            '\n'
                          ).length
                        }{' '}
                        lines · v{activeVersion?.version_number}
                      </span>
                    </div>
                    <CodeView text={focused.data.rendered_configuration} />
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={jobStyles.wizardFoot}>
          <span className={clsx(jobStyles.wizardFootNote, stepProblem && styles.warn)}>
            {step < 3
              ? stepProblem ||
                (step === 2
                  ? 'Next: render and compare with each device’s latest backup (read-only).'
                  : '')
              : previewing
                ? 'Rendering previews (read-only, the devices are not contacted)…'
                : failedPreviews.length
                  ? `${failedPreviews.length} device(s) cannot be deployed — go back and remove them or fix the values.`
                  : allPreviewsReady
                    ? `Ready: ${deviceIds.length} device(s) · a backup is taken on each before the change.`
                    : ''}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {step > 0 && (
            <Button
              variant="secondary"
              onClick={() => setStep(step - 1)}
              disabled={busy}
            >
              Back
            </Button>
          )}
          {step < 3 && (
            <Button
              variant="primary"
              onClick={() => goto(step + 1)}
              disabled={Boolean(stepProblem)}
            >
              {step === 2 ? (
                <>
                  <Icon icon="lucide:eye" width={14} /> Preview
                </>
              ) : (
                'Next'
              )}
            </Button>
          )}
          {step === 3 && (
            <>
              <Button
                variant="secondary"
                onClick={runPreviews}
                disabled={busy || previewing}
                title="Render again (e.g. after a new backup)"
              >
                <Icon icon="lucide:refresh-cw" width={14} />
              </Button>
              <Button
                variant="primary"
                onClick={() => setConfirming(true)}
                disabled={busy || !allPreviewsReady}
              >
                <Icon icon="lucide:rocket" width={14} /> Deploy to{' '}
                {deviceIds.length} device{deviceIds.length === 1 ? '' : 's'}…
              </Button>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={`Deploy ${template?.name || ''} v${activeVersion?.version_number ?? '?'}`}
        message={`Push this configuration to ${deviceIds.length} device${deviceIds.length === 1 ? '' : 's'}.`}
        warning={`This changes the running and saved configuration of ${deviceIds.length} device${deviceIds.length === 1 ? '' : 's'}.`}
        changes={[
          `Template: ${template?.name} v${activeVersion?.version_number} (ACTIVE · ${template?.template_type !== 'FULL' ? 'partial, lines appended' : 'full, other lines on the device stay'}) — exactly the version you previewed`,
          'On each device: validate → pre-deployment backup (rollback point) → lock → apply & save → read the configuration back and store it',
          meta.change_reason && `Reason / ticket: ${meta.change_reason}`,
        ]}
        danger
        busy={busy}
        confirmLabel={`Deploy to ${deviceIds.length} device${deviceIds.length === 1 ? '' : 's'}`}
        onConfirm={deploy}
        onClose={() => setConfirming(false)}
      >
        <ul className={jobStyles.reviewList}>
          {deviceIds.map((id) => (
            <li key={id}>
              {getDeviceLabel(id, deviceNames)} <span>— {getChangeText(id)}</span>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </Modal>
  );
};

export default Deployments;
