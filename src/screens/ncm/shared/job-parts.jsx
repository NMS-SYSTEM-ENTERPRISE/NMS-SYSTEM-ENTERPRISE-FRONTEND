'use client';

import {
  getConfigDiffApi,
  listConfigVersionsApi,
} from '@/networking/ncm/ncm-apis';
import { useDateRange } from '@/contexts/date-range';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DiffView,
  FooterStat,
  RefreshButton,
  StatusBadge,
  useLoader,
  usePolling,
} from './components';
import {
  JOB_TERMINAL,
  errorMessage,
  formatClock,
  formatDateTime,
  formatStatus,
  timeAgo,
} from './ncm-utils';
import styles from './ncm.module.css';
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

export const STEP_LABEL = {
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
const STATUS_CHIPS = [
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

export const getVerifyText = (job) =>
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

export const getDeviceLabel = (id, names) => {
  const d = names?.[id];
  return d ? `${d.name} (${d.ip})` : `Device #${id}`;
};
