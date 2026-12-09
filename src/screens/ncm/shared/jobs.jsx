'use client';

/**
 * Long work as tracked jobs (spec §2.15, principle 11) + toasts.
 *
 * ncmJobs — tiny in-memory store (survives NCM page navigation, not a browser reload):
 *   const id = ncmJobs.start({ title: 'Evaluating compliance', total: 48, kind: 'evaluate' });
 *   ncmJobs.result(id, { deviceId, name, ok: false, code: 'AUTH_FAILED', error: '…' });  // one device done
 *   ncmJobs.finish(id);                       // or ncmJobs.finish(id, 'FAILED')
 *   ncmJobs.start({ …, onRetryFailed: (deviceIds) => … })  // enables "Retry Failed Only"
 * Server bulk backup jobs (GET /backups/bulk-jobs) are picked up automatically by NcmJobTracker.
 * Tracker shows "Job progress is lost if the server restarts" (no persistence yet).
 */
import {
  getBulkBackupJobApi,
  listBulkBackupJobsApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { NcmDrawer } from './drawer';
import { usePolling } from './hooks';
import { deviceErrorInfo, formatDateTimeFull, timeAgo } from './ncm-utils';
import styles from './ncm.module.css';
import { NcmButton, NcmEmpty, StatusBadge } from './primitives';

/* ── Toasts (§2.15) — wraps the app's sonner <Toaster> ─────────────────────── */

/**
 * ncmToast.success('Backup started', { body: '12 devices', action: { label: 'View job', onClick } })
 * success/info auto-dismiss 5 s; warning/error persist until closed.
 */
const toastOpts = (o = {}, persist) => ({
  description: o.body,
  duration: persist ? Infinity : 5000,
  closeButton: true,
  action: o.action
    ? { label: o.action.label, onClick: o.action.onClick }
    : undefined,
});
export const ncmToast = {
  success: (title, o) => toast.success(title, toastOpts(o)),
  info: (title, o) => toast.info(title, toastOpts(o)),
  warning: (title, o) => toast.warning(title, toastOpts(o, true)),
  error: (title, o) => toast.error(title, toastOpts(o, true)),
};

/* ── Store ─────────────────────────────────────────────────────────────────── */

let JOBS = [];
const listeners = new Set();
const emit = () => {
  JOBS = [...JOBS];
  listeners.forEach((l) => l());
};
let seq = 0;
const KEEP_MS = 3600e3;

export const ncmJobs = {
  start({ id, title, total = 0, kind = 'task', href, onRetryFailed } = {}) {
    const jid = id || `fe-${Date.now()}-${++seq}`;
    JOBS = JOBS.filter((j) => j.id !== jid);
    JOBS.unshift({
      id: jid,
      title,
      kind,
      href,
      total,
      done: 0,
      failed: 0,
      results: [],
      status: 'RUNNING',
      startedAt: Date.now(),
      finishedAt: null,
      onRetryFailed,
      source: 'fe',
    });
    emit();
    return jid;
  },
  result(id, r) {
    const j = JOBS.find((x) => x.id === id);
    if (!j) return;
    j.results = [...j.results, r];
    j.done += 1;
    if (r && r.ok === false) j.failed += 1;
    emit();
  },
  update(id, patch) {
    const i = JOBS.findIndex((x) => x.id === id);
    if (i < 0) return;
    JOBS[i] = { ...JOBS[i], ...patch };
    emit();
  },
  finish(id, status) {
    const j = JOBS.find((x) => x.id === id);
    if (!j) return;
    j.status = status || (j.failed ? 'PARTIAL' : 'COMPLETED');
    j.finishedAt = Date.now();
    emit();
  },
  remove(id) {
    JOBS = JOBS.filter((x) => x.id !== id);
    emit();
  },
  list: () => JOBS,
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/** Live list of tracked FE jobs (running, or finished < 1 h ago). */
export const useNcmJobs = () => {
  const all = useSyncExternalStore(ncmJobs.subscribe, ncmJobs.list, () => []);
  return useMemo(
    () =>
      all.filter((j) => !j.finishedAt || Date.now() - j.finishedAt < KEEP_MS),
    [all]
  );
};

/** Server bulk backup jobs → tracker shape. */
const fromBulk = (b) => ({
  id: `bulk-${b.job_id}`,
  serverId: b.job_id,
  title: 'Backing up',
  kind: 'bulk-backup',
  total: b.attempted ?? b.total ?? 0,
  done: b.processed ?? 0,
  failed: b.failed ?? 0,
  skipped: b.skipped ?? 0,
  status:
    b.status === 'running' ? 'RUNNING' : b.failed ? 'PARTIAL' : 'COMPLETED',
  startedAt: b.started_at ? new Date(b.started_at).getTime() : null,
  finishedAt: b.finished_at ? new Date(b.finished_at).getTime() : null,
  createdBy: b.created_by,
  results: b.results || null,
  source: 'server',
});

const verb = (j) =>
  j.status === 'RUNNING'
    ? `${j.title} ${j.done}/${j.total || '?'}`
    : `${j.title} · ${j.status === 'COMPLETED' ? 'done' : j.status === 'PARTIAL' ? 'finished with failures' : j.status.toLowerCase()}`;

/* ── Tracker (footer right) ────────────────────────────────────────────────── */

const groupErrors = (results = []) => {
  const g = {};
  results
    .filter(
      (r) =>
        r && (r.ok === false || r.status === 'FAILED' || r.status === 'TIMEOUT')
    )
    .forEach((r) => {
      const key =
        r.code || r.error_code || r.reason || r.error || r.message || 'Unknown';
      (g[key] ||= []).push(r);
    });
  return Object.entries(g).sort((a, b) => b[1].length - a[1].length);
};

const JobDetail = ({ job, onRetry }) => {
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    if (job.source !== 'server') return undefined;
    let alive = true;
    getBulkBackupJobApi(job.serverId)
      .then((d) => alive && setDetail(fromBulk(d)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [job.source, job.serverId, job.done]);
  const j = detail || job;
  const results = (j.results || []).map((r) => ({
    ...r,
    ok: r.ok ?? !['FAILED', 'TIMEOUT', 'ERROR'].includes(r.status),
    name:
      r.name ||
      r.device_name ||
      ((r.deviceId ?? r.device_id)
        ? `Device #${r.deviceId ?? r.device_id}`
        : ''),
  }));
  const groups = groupErrors(results);
  const failedIds = results
    .filter((r) => !r.ok)
    .map((r) => r.deviceId ?? r.device_id)
    .filter(Boolean);
  const pct = j.total ? Math.round((j.done / j.total) * 100) : 0;
  return (
    <div className={styles.jobItem}>
      <div className={styles.jobItemHead}>
        <span className={styles.jobItemTitle}>{j.title}</span>
        <StatusBadge status={j.status} kind="job" />
      </div>
      <div className={styles.progressTrack}>
        <div
          className={styles.progressBar}
          style={{
            width: `${pct}%`,
            background: j.failed ? 'var(--color-danger)' : undefined,
          }}
        />
      </div>
      <div className={styles.muted} style={{ fontSize: 12 }}>
        {j.done}/{j.total} done · {j.failed} failed
        {j.skipped ? ` · ${j.skipped} skipped` : ''}
        {j.startedAt ? ` · started ${timeAgo(j.startedAt)}` : ''}
        {j.createdBy ? ` by ${j.createdBy}` : ''}
      </div>
      {groups.length > 0 && (
        <div>
          <div className={styles.sectionLabel}>Problems</div>
          {groups.map(([code, rows]) => {
            const info = deviceErrorInfo(
              code,
              rows[0]?.error || rows[0]?.reason || rows[0]?.message
            );
            return (
              <div key={code} className={styles.errGroup} title={info.fix}>
                <StatusBadge
                  tone="critical"
                  label={`${info.code || code} × ${rows.length}`}
                />
                <span className={styles.ellipsis}>
                  {rows.map((r) => r.name).join(', ')}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {(job.onRetryFailed || onRetry) &&
        failedIds.length > 0 &&
        j.status !== 'RUNNING' && (
          <div>
            <NcmButton
              small
              icon="lucide:rotate-ccw"
              onClick={() => (job.onRetryFailed || onRetry)(failedIds, j)}
            >
              Retry Failed Only
            </NcmButton>
          </div>
        )}
    </div>
  );
};

/**
 * Footer chip "⟳ Backing up 37/120 · 2 failed" + 4px bar; click → drawer with per-job results.
 * Rendered automatically by NcmPage. Props: onRetryBulkBackup(deviceIds) enables Retry Failed Only
 * for server bulk backups (the screen owns the device-changing call).
 */
export const NcmJobTracker = ({ onRetryBulkBackup, pollServer = true }) => {
  const feJobs = useNcmJobs();
  const [server, setServer] = useState([]);
  const [open, setOpen] = useState(false);
  const load = () =>
    listBulkBackupJobsApi()
      .then((rows) =>
        setServer(
          (Array.isArray(rows) ? rows : rows?.items || [])
            .map(fromBulk)
            .filter(
              (j) =>
                j.status === 'RUNNING' ||
                (j.finishedAt && Date.now() - j.finishedAt < KEEP_MS)
            )
        )
      )
      .catch(() => {});
  useEffect(() => {
    if (pollServer) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollServer]);
  const anyServerRunning = server.some((j) => j.status === 'RUNNING');
  usePolling(load, 4000, pollServer && anyServerRunning);
  // refresh when an FE job starts a server job (screens call ncmJobs.update(id,{serverPoll:true}))
  useEffect(() => {
    if (pollServer && feJobs.some((j) => j.serverPoll)) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feJobs]);

  const jobs = [...feJobs, ...server].sort(
    (a, b) => (b.startedAt || 0) - (a.startedAt || 0)
  );
  if (!jobs.length) return null;
  const running = jobs.filter((j) => j.status === 'RUNNING');
  const head = running[0] || jobs[0];
  const total = running.reduce((s, j) => s + (j.total || 0), 0);
  const done = running.reduce((s, j) => s + (j.done || 0), 0);
  const failed = (running.length ? running : [head]).reduce(
    (s, j) => s + (j.failed || 0),
    0
  );
  const pct = running.length ? (total ? (done / total) * 100 : 5) : 100;
  return (
    <>
      <button
        type="button"
        className={styles.jobChip}
        onClick={() => setOpen(true)}
        title={
          running.length ? `${running.length} job(s) running` : 'Recent jobs'
        }
      >
        <Icon
          icon={
            running.length
              ? 'lucide:loader-circle'
              : failed
                ? 'lucide:circle-x'
                : 'lucide:circle-check'
          }
          width={13}
          className={running.length ? 'spin' : undefined}
          style={{
            color: failed
              ? 'var(--color-danger)'
              : running.length
                ? 'var(--color-chart-cyan)'
                : 'var(--color-success)',
          }}
        />
        <span>
          {running.length > 1
            ? `${running.length} jobs · ${done}/${total}`
            : verb(head)}
          {failed ? ` · ${failed} failed` : ''}
        </span>
        <span
          className={clsx(styles.jobChipBar, failed && styles.jobChipBarBad)}
          style={{ width: `${pct}%` }}
        />
      </button>
      <NcmDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Jobs"
        icon="lucide:list-checks"
        ariaLabel="Job tracker"
      >
        <div className={styles.notice + ' ' + styles.noticeInfo}>
          Job progress is lost if the server restarts. Finished jobs stay here
          for 1 hour.
        </div>
        {jobs.length ? (
          <div className={styles.jobList}>
            {jobs.map((j) => (
              <JobDetail
                key={j.id}
                job={j}
                onRetry={
                  j.kind === 'bulk-backup' && onRetryBulkBackup
                    ? (ids) => onRetryBulkBackup(ids)
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <NcmEmpty kind="all-clear" title="No recent jobs" compact />
        )}
        <div className={styles.muted} style={{ fontSize: 12 }}>
          Updated {formatDateTimeFull(Date.now())}
        </div>
      </NcmDrawer>
    </>
  );
};
