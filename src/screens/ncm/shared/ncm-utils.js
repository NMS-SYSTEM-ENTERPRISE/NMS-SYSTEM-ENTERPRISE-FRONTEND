import { formatDayTime, formatTime } from '@/utils/time';

/**
 * Shared helpers for NCM screens (pure functions, no React).
 */

// FastAPI errors arrive as { detail: string | object | [{loc,msg}] } (axios interceptor
// rejects with response.data). Turn any of them into one readable line.
export const errorMessage = (err, fallback = 'Request failed') => {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  const detail = err.detail ?? err.message ?? err.error;
  if (!detail) return fallback;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc)
          ? d.loc.filter((p) => p !== 'body').join('.')
          : '';
        return field ? `${field}: ${d.msg}` : d.msg;
      })
      .join('; ');
  }
  if (detail.validation_errors) return detail.validation_errors.join('; ');
  if (detail.message) return detail.message;
  return JSON.stringify(detail);
};

export const formatDateTime = (value) => (value ? formatDayTime(value) : '—');

/** The time only (footer "Updated 14:02"). */
export const formatClock = (value = Date.now()) => formatTime(value);

export const timeAgo = (value) => {
  if (!value) return 'never';
  const diff = (Date.now() - new Date(value).getTime()) / 1000;
  if (Number.isNaN(diff)) return '—';
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return `${Math.floor(diff / 86400)} d ago`;
};

/* ── Staleness ─────────────────────────────────────────────────────── */

/** One stale threshold for all NCM (two days without a backup). */
export const NCM_STALE_HOURS = 48;

/* ── Status semantics ────────────────────────────────────── */

export const TONE_ICON = {
  critical: 'lucide:circle-x',
  high: 'lucide:git-compare',
  medium: 'lucide:circle-alert',
  ok: 'lucide:circle-check',
  active: 'lucide:loader-circle',
  info: 'lucide:info',
  neutral: 'lucide:circle-dashed',
  unknown: 'lucide:circle-help',
};

const createStatus = (tone, label, hint, icon) => ({
  tone,
  label,
  hint,
  icon: icon || TONE_ICON[tone],
});

/** { [backendValue]: { tone, icon, label, hint } } — generic meaning of each value. */
export const NCM_STATUS = {
  // NCM status (enrollment)
  ACTIVE: createStatus('ok', 'Managed', 'Enrolled: NCM logs in and backs up this device.'),
  ERROR: createStatus('critical', 'Error', 'The last attempt failed.'),
  BACKUP_FAILED: createStatus(
    'critical',
    'Backup failed',
    'Login worked but the last backup did not complete.'
  ),
  NOT_CONFIGURED: createStatus(
    'neutral',
    'Not managed',
    'Not enrolled in NCM. Enroll it to take backups.'
  ),
  INACTIVE: createStatus('neutral', 'Inactive', 'Switched off; not used.'),
  // Backup health (FE derived)
  NO_BACKUP: createStatus('neutral', 'Never backed up', 'No configuration stored yet.'),
  STALE: createStatus(
    'medium',
    'Stale',
    `The latest backup is older than ${NCM_STALE_HOURS} h.`,
    'lucide:clock-alert'
  ),
  // Drift
  DRIFT: createStatus(
    'medium',
    'Changed',
    'Latest version differs from the Baseline.',
    'lucide:git-compare'
  ),
  DRIFT_DETECTED: createStatus(
    'medium',
    'Changed',
    'Latest version differs from the Baseline.',
    'lucide:git-compare'
  ),
  IN_SYNC: createStatus('ok', 'In sync', 'Latest version matches the Baseline.'),
  NO_DRIFT: createStatus('ok', 'In sync', 'Latest version matches the Baseline.'),
  NO_BASELINE: createStatus('neutral', 'No baseline', 'No trusted version chosen yet.'),
  // Jobs (deployments / restores / bulk)
  PENDING: createStatus('active', 'Pending', 'Queued; starts shortly.'),
  QUEUED: createStatus('active', 'Queued', 'Waiting to start.'),
  RUNNING: createStatus('active', 'Running', 'In progress.'),
  running: createStatus('active', 'Running', 'In progress.'),
  VALIDATING: createStatus('active', 'Running · Validating', 'Checking the request.'),
  PRE_BACKUP: createStatus(
    'active',
    'Running · Backing up',
    'Backing up the running config first.'
  ),
  LOCKING: createStatus('active', 'Running · Locking', 'Locking the device.'),
  APPLYING: createStatus(
    'active',
    'Running · Applying',
    'Sending commands to the device.'
  ),
  VERIFYING: createStatus('active', 'Running · Verifying', 'Checking the result.'),
  POST_DEPLOYMENT: createStatus(
    'active',
    'Running · Backing up after',
    'Backing up the result.'
  ),
  POST_ROLLBACK: createStatus(
    'active',
    'Running · Backing up after',
    'Backing up the result.'
  ),
  COMPLETED: createStatus('ok', 'Completed', 'Finished successfully.'),
  SUCCESS: createStatus('ok', 'Succeeded', 'Finished successfully.'),
  enrolled: createStatus('ok', 'Enrolled', 'Enrolled.'),
  already_active: createStatus('info', 'Already managed', 'Was already enrolled.'),
  FAILED: createStatus('critical', 'Failed', 'Did not complete. Open for the reason.'),
  failed: createStatus('critical', 'Failed', 'Did not complete.'),
  TIMEOUT: createStatus('critical', 'Timed out', 'The device did not answer in time.'),
  PARTIAL: createStatus('critical', 'Partly failed', 'Some devices failed.'),
  NO_CHANGE: createStatus(
    'neutral',
    'No change',
    'Nothing to apply: the device already had this config.'
  ),
  CANCELLED: createStatus('neutral', 'Cancelled', 'Stopped before it ran.'),
  SKIPPED: createStatus('neutral', 'Skipped', 'Not run for this device.'),
  INTERRUPTED: createStatus(
    'unknown',
    'Interrupted',
    'The server restarted while this job ran; its result is unknown.'
  ),
  // Verification
  VERIFIED: createStatus('ok', 'Verified', 'The device matches the intended config.'),
  NOT_VERIFIED: createStatus(
    'medium',
    'Not verified',
    'Could not confirm the device matches.'
  ),
  // Compliance check
  COMPLIANT: createStatus('ok', 'Pass', 'The rule passed.'),
  PASS: createStatus('ok', 'Pass', 'The rule passed.'),
  NON_COMPLIANT: createStatus('critical', 'Fail', 'The rule failed.'),
  FAIL: createStatus('critical', 'Fail', 'The rule failed.'),
  NOT_EVALUATED: createStatus(
    'unknown',
    'Not evaluated',
    'No result yet. Run Evaluate Compliance.'
  ),
  // Severity
  CRITICAL: createStatus('critical', 'Critical', 'Highest severity.'),
  HIGH: createStatus('high', 'High', 'High severity.', 'lucide:circle-alert'),
  MEDIUM: createStatus('medium', 'Medium', 'Medium severity.'),
  LOW: createStatus('info', 'Low', 'Low severity.'),
  // Capability / login test
  CAPABLE: createStatus('ok', 'Login OK', 'Test Login succeeded.'),
  UNMANAGEABLE: createStatus('critical', 'Login failed', 'Test Login failed.'),
  UNTESTED: createStatus('neutral', 'Untested', 'Test Login has not run.'),
  // Change origin
  PLANNED: createStatus(
    'info',
    'Planned',
    'Made by an NCM deployment or restore.',
    'lucide:calendar-check'
  ),
  UNPLANNED: createStatus(
    'high',
    'Unplanned',
    'Made outside NCM (CLI, another tool).',
    'lucide:triangle-alert'
  ),
  // Templates / schedules
  DRAFT: createStatus('neutral', 'Draft', 'Not yet usable for deployments.'),
  ARCHIVED: createStatus('neutral', 'Archived', 'Kept for history.'),
  PAUSED: createStatus('neutral', 'Paused', 'Does not run until resumed.'),
  SCHEDULED: createStatus('info', 'Scheduled', 'Runs on its schedule.'),
};

export const formatStatus = (status) =>
  status
    ? String(status)
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/^\w/, (c) => c.toUpperCase())
    : '—';

/** { tone, icon, label, hint } of a backend status (unknown ones: neutral). */
export const getStatusInfo = (status) => {
  if (status == null || status === '') return null;
  const base = NCM_STATUS[status] || NCM_STATUS[String(status).toUpperCase()];
  return base || createStatus('neutral', formatStatus(status), String(status));
};

export const JOB_TERMINAL = [
  'COMPLETED',
  'FAILED',
  'NO_CHANGE',
  'CANCELLED',
  'TIMEOUT',
];
/* ── Glossary ─────────────────────────────────────── */

export const NCM_GLOSSARY = {
  'NCM status': {
    definition:
      'Whether NCM manages the device: Managed, Login failed, Backup failed or Not managed.',
  },
  Managed: {
    definition: 'Enrolled in NCM: it logs in to the device and backs it up.',
  },
  'Login failed': {
    definition:
      'NCM could not log in with the assigned login profile. Run Test Login on the Access tab.',
  },
  'Backup failed': {
    definition:
      'NCM logged in but could not read the configuration in the last attempt.',
  },
  'Not managed': {
    definition:
      'Known to the NMS but not enrolled in NCM; nothing is backed up.',
  },
  Backup: {
    definition: `A copy of the running configuration read from the device. "Stale" when older than ${NCM_STALE_HOURS} h.`,
  },
  Stale: {
    definition: `The latest backup is older than ${NCM_STALE_HOURS} hours.`,
  },
  Version: {
    definition:
      'One stored configuration of a device (v1, v2, …). A new version is kept only when the config changed.',
  },
  Baseline: {
    definition:
      'The version you trust for a device (★). Changes are measured against it.',
  },
  Latest: { definition: 'The newest stored version of a device.' },
  Changed: {
    definition:
      'The latest version differs from the Baseline. Shown as +added/−removed lines.',
  },
  'In sync': { definition: 'The latest version equals the Baseline.' },
  Change: {
    definition:
      'A new version compared with the one before it. Found at backup time, not in real time.',
  },
  Planned: {
    definition:
      'A change made by an NCM deployment or restore (links to the job).',
  },
  Unplanned: {
    definition: 'A change made outside NCM, e.g. on the device CLI.',
  },
  'Captured by': {
    definition:
      'How a version was taken: Scheduled, Manual by a user, Initial, or before/after a deployment or restore.',
  },
  Deployment: {
    definition:
      'Pushing a config template to devices. Backups are taken before and after.',
  },
  Run: {
    definition:
      'A group of deployment or restore jobs started together (DEP-n / RST-n).',
  },
  Restore: {
    definition:
      'Sending a stored version back to a device. Lines added since that version are removed on Aruba, HP, Cisco, Arista and Dell OS10; on other devices they stay.',
  },
  Compliance: {
    definition:
      'Checking configurations against rules: Pass, Fail, Error or Not evaluated.',
  },
  Policy: { definition: 'A set of rules and the devices it applies to.' },
  Rule: { definition: 'One check on a configuration, with a severity.' },
  Severity: {
    definition:
      'How serious a failing rule is: Critical > High > Medium > Low.',
  },
  'Mark Reviewed': {
    definition: 'Record that someone looked at a change, with a note.',
  },
  Noise: {
    definition:
      'Lines that change on every backup (uptime, clock). Ignored when comparing by default.',
  },
  'Login profile': {
    definition:
      'Saved login (protocol, port, user, password) used to reach devices.',
  },
  'Backup schedule': {
    definition: 'When NCM backs up which devices automatically.',
  },
  Template: {
    definition: 'Reusable configuration with variables, deployed to devices.',
  },
};

/* ── Versions / changes ────────────────────────────────────────────── */

/** Nearest preceding top-level (non-indented, non-comment) line for a line index. */
export const getSectionLine = (lines, idx) => {
  for (let i = Math.min(idx, lines.length - 1); i >= 0; i--) {
    const l = lines[i];
    if (!l || /^\s/.test(l)) continue;
    const t = l.trim();
    if (
      !t ||
      t.startsWith('!') ||
      t.startsWith('#') ||
      t === 'exit' ||
      t === 'end'
    )
      continue;
    return t;
  }
  return '';
};

/* ── Files / CSV ───────────────────────────────────────────────────────────── */

export const toOptions = (values = []) =>
  values.map((v) => ({ value: v, label: v }));

export const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const saveText = (text, filename, type = 'text/plain') =>
  saveBlob(new Blob([text ?? ''], { type: `${type};charset=utf-8` }), filename);

/** Count badge text (max "99+"). */
// Real counts (309, 1,250); only very large ones are shortened (12k)
export const formatCount = (n) =>
  n == null
    ? ''
    : n >= 10000
      ? `${Math.floor(n / 1000)}k`
      : Number(n).toLocaleString('en-IN');

/* ── Link contract — pure href builders ─────────────────────────────── */

export const NCM_HREF = {
  device: (id) => `/ncm/backups?device=${id}`,
  deploy: () => '/ncm/jobs?tab=deployments&new=1',
  restore: () => '/ncm/jobs?tab=restores&new=1',
};
