/**
 * Shared helpers for NCM screens (pure functions, no React).
 * Spec: ncm_spec_v2.md §0.10, §2.5, §2.8, §2.16, §0.35.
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

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

/** Absolute time with seconds and zone label: "08-Dec-2026 02:00:14 IST" (hover text). */
export const formatDateTimeFull = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const p = (n) => String(n).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  let zone = '';
  try {
    zone =
      new Intl.DateTimeFormat('en-IN', { timeZoneName: 'short' })
        .formatToParts(d)
        .find((x) => x.type === 'timeZoneName')?.value || '';
  } catch {
    zone = '';
  }
  if (zone === 'GMT+5:30') zone = 'IST';
  return `${p(d.getDate())}-${mon}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${zone ? ` ${zone}` : ''}`;
};

/** "hh:mm" of a time (footer "Updated 14:02"). */
export const formatClock = (value = Date.now()) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

export const timeAgo = (value) => {
  if (!value) return 'never';
  const diff = (Date.now() - new Date(value).getTime()) / 1000;
  if (Number.isNaN(diff)) return '—';
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return `${Math.floor(diff / 86400)} d ago`;
};

/** Short age without "ago": "3 h", "2 d", "12 min". */
export const ageShort = (value) => {
  if (!value) return '—';
  const s = (Date.now() - new Date(value).getTime()) / 1000;
  if (Number.isNaN(s)) return '—';
  if (s < 60) return '<1 min';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
};

/* ── Staleness (§0.10) ─────────────────────────────────────────────────────── */

/** One stale threshold for all NCM (one missed nightly run). */
export const NCM_STALE_HOURS = 26;

/**
 * staleness(ts, hours = NCM_STALE_HOURS) →
 *   { never, stale, ageHours, label, tone }
 *   label: "3 h ago" | "Stale 3 d" | "Never"
 */
export const staleness = (ts, hours = NCM_STALE_HOURS) => {
  if (!ts)
    return {
      never: true,
      stale: false,
      ageHours: null,
      label: 'Never',
      tone: 'neutral',
    };
  const t = new Date(ts).getTime();
  if (Number.isNaN(t))
    return {
      never: false,
      stale: false,
      ageHours: null,
      label: '—',
      tone: 'neutral',
    };
  const ageHours = (Date.now() - t) / 3600e3;
  const stale = ageHours > hours;
  return {
    never: false,
    stale,
    ageHours,
    label: stale ? `Stale ${ageShort(ts)}` : timeAgo(ts),
    tone: stale ? 'medium' : 'ok',
  };
};
export const isStale = (ts, hours = NCM_STALE_HOURS) =>
  !!ts && staleness(ts, hours).stale;

/**
 * Backup health of one device (§2.8 "Backup"): 'failed' | 'never' | 'stale' | 'ok' | 'unmanaged'.
 * device: { ncm_status, last_backup_at }.
 */
export const backupHealth = (device, hours = NCM_STALE_HOURS) => {
  if (!device) return 'never';
  if (device.ncm_status === 'NOT_CONFIGURED') return 'unmanaged';
  if (device.ncm_status === 'BACKUP_FAILED') return 'failed';
  if (!device.last_backup_at) return 'never';
  return isStale(device.last_backup_at, hours) ? 'stale' : 'ok';
};

/* ── Status semantics (§2.5, normative) ────────────────────────────────────── */

/** Tone → CSS token / class suffix. */
export const NCM_TONES = [
  'critical',
  'high',
  'medium',
  'ok',
  'active',
  'info',
  'neutral',
  'unknown',
];
/** Tone severity for worst-of (higher = worse). */
export const TONE_RANK = {
  critical: 7,
  high: 6,
  medium: 5,
  unknown: 4,
  active: 3,
  info: 2,
  neutral: 1,
  ok: 0,
};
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

const S = (tone, label, hint, icon) => ({
  tone,
  label,
  hint,
  icon: icon || TONE_ICON[tone],
});

/** { [backendValue]: { tone, icon, label, hint } } — generic meaning of each value. */
export const NCM_STATUS = {
  // NCM status (enrollment)
  ACTIVE: S('ok', 'Managed', 'Enrolled: NCM logs in and backs up this device.'),
  ERROR: S('critical', 'Error', 'The last attempt failed.'),
  BACKUP_FAILED: S(
    'critical',
    'Backup failed',
    'Login worked but the last backup did not complete.'
  ),
  NOT_CONFIGURED: S(
    'neutral',
    'Not managed',
    'Not enrolled in NCM. Enroll it to take backups.'
  ),
  INACTIVE: S('neutral', 'Inactive', 'Switched off; not used.'),
  // Backup health (FE derived)
  NO_BACKUP: S('neutral', 'Never backed up', 'No configuration stored yet.'),
  STALE: S(
    'medium',
    'Stale',
    `The latest backup is older than ${NCM_STALE_HOURS} h (one missed nightly run).`,
    'lucide:clock-alert'
  ),
  // Drift
  DRIFT: S(
    'high',
    'Drift',
    'Latest version differs from the Baseline.',
    'lucide:git-compare'
  ),
  DRIFT_DETECTED: S(
    'high',
    'Drift',
    'Latest version differs from the Baseline.',
    'lucide:git-compare'
  ),
  IN_SYNC: S('ok', 'In sync', 'Latest version matches the Baseline.'),
  NO_DRIFT: S('ok', 'In sync', 'Latest version matches the Baseline.'),
  NO_BASELINE: S('neutral', 'No baseline', 'No trusted version chosen yet.'),
  // Jobs (deployments / restores / bulk)
  PENDING: S('active', 'Pending', 'Queued; starts shortly.'),
  QUEUED: S('active', 'Queued', 'Waiting to start.'),
  RUNNING: S('active', 'Running', 'In progress.'),
  running: S('active', 'Running', 'In progress.'),
  VALIDATING: S('active', 'Running · Validating', 'Checking the request.'),
  PRE_BACKUP: S(
    'active',
    'Running · Backing up',
    'Backing up the running config first.'
  ),
  LOCKING: S('active', 'Running · Locking', 'Locking the device.'),
  APPLYING: S(
    'active',
    'Running · Applying',
    'Sending commands to the device.'
  ),
  VERIFYING: S('active', 'Running · Verifying', 'Checking the result.'),
  POST_DEPLOYMENT: S(
    'active',
    'Running · Backing up after',
    'Backing up the result.'
  ),
  POST_ROLLBACK: S(
    'active',
    'Running · Backing up after',
    'Backing up the result.'
  ),
  COMPLETED: S('ok', 'Completed', 'Finished successfully.'),
  SUCCESS: S('ok', 'Succeeded', 'Finished successfully.'),
  enrolled: S('ok', 'Enrolled', 'Enrolled.'),
  already_active: S('info', 'Already managed', 'Was already enrolled.'),
  FAILED: S('critical', 'Failed', 'Did not complete. Open for the reason.'),
  failed: S('critical', 'Failed', 'Did not complete.'),
  TIMEOUT: S('critical', 'Timed out', 'The device did not answer in time.'),
  PARTIAL: S('critical', 'Partly failed', 'Some devices failed.'),
  NO_CHANGE: S(
    'neutral',
    'No change',
    'Nothing to apply: the device already had this config.'
  ),
  CANCELLED: S('neutral', 'Cancelled', 'Stopped before it ran.'),
  SKIPPED: S('neutral', 'Skipped', 'Not run for this device.'),
  INTERRUPTED: S(
    'unknown',
    'Interrupted',
    'The server restarted while this job ran; its result is unknown.'
  ),
  // Verification
  VERIFIED: S('ok', 'Verified', 'The device matches the intended config.'),
  NOT_VERIFIED: S(
    'medium',
    'Not verified',
    'Could not confirm the device matches.'
  ),
  // Compliance check
  COMPLIANT: S('ok', 'Pass', 'The rule passed.'),
  PASS: S('ok', 'Pass', 'The rule passed.'),
  NON_COMPLIANT: S('critical', 'Fail', 'The rule failed.'),
  FAIL: S('critical', 'Fail', 'The rule failed.'),
  NOT_EVALUATED: S(
    'unknown',
    'Not evaluated',
    'No result yet. Run Evaluate Compliance.'
  ),
  // Severity
  CRITICAL: S('critical', 'Critical', 'Highest severity.'),
  HIGH: S('high', 'High', 'High severity.', 'lucide:circle-alert'),
  MEDIUM: S('medium', 'Medium', 'Medium severity.'),
  LOW: S('info', 'Low', 'Low severity.'),
  // Capability / login test
  CAPABLE: S('ok', 'Login OK', 'Test Login succeeded.'),
  UNMANAGEABLE: S('critical', 'Login failed', 'Test Login failed.'),
  UNTESTED: S('neutral', 'Untested', 'Test Login has not run.'),
  // Change origin
  PLANNED: S(
    'info',
    'Planned',
    'Made by an NCM deployment or restore.',
    'lucide:calendar-check'
  ),
  UNPLANNED: S(
    'high',
    'Unplanned',
    'Made outside NCM (CLI, another tool).',
    'lucide:triangle-alert'
  ),
  // Templates / schedules
  DRAFT: S('neutral', 'Draft', 'Not yet usable for deployments.'),
  ARCHIVED: S('neutral', 'Archived', 'Kept for history.'),
  PAUSED: S('neutral', 'Paused', 'Does not run until resumed.'),
  SCHEDULED: S('info', 'Scheduled', 'Runs on its schedule.'),
};

/** Values whose meaning depends on the domain (`kind` prop of StatusBadge). */
export const NCM_STATUS_BY_KIND = {
  ncm: {
    ERROR: S(
      'critical',
      'Login failed',
      'NCM could not log in to the device. Run Test Login.'
    ),
    ACTIVE: NCM_STATUS.ACTIVE,
  },
  compliance: {
    ERROR: S(
      'medium',
      'Error',
      'The rule could not be evaluated.',
      'lucide:circle-alert'
    ),
    PENDING: NCM_STATUS.NOT_EVALUATED,
  },
  drift: {
    ERROR: S('medium', 'Error', 'Drift could not be computed.'),
    PENDING: S('unknown', 'Not checked', 'Not compared yet.'),
  },
  job: {
    ERROR: S('critical', 'Failed', 'Did not complete.'),
  },
  template: {
    ACTIVE: S('ok', 'Active', 'Used for new deployments.'),
  },
  schedule: {
    ACTIVE: S('ok', 'Active', 'Runs on its schedule.'),
  },
  profile: {
    ACTIVE: S('ok', 'Active', 'Can be used by devices.'),
  },
};

export const prettyStatus = (status) =>
  status
    ? String(status)
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/^\w/, (c) => c.toUpperCase())
    : '—';

/** statusInfo('ERROR', 'ncm') → { tone, icon, label, hint } (unknown values: neutral + pretty label). */
export const statusInfo = (status, kind) => {
  if (status == null || status === '') return null;
  const k = kind && NCM_STATUS_BY_KIND[kind]?.[status];
  const base =
    k || NCM_STATUS[status] || NCM_STATUS[String(status).toUpperCase()];
  return base || S('neutral', prettyStatus(status), String(status));
};

/** Worst tone of many statuses/tones (§2.5 worst-of rule). */
export const worstTone = (tones = []) =>
  tones.reduce(
    (w, t) => ((TONE_RANK[t] ?? -1) > (TONE_RANK[w] ?? -1) ? t : w),
    'ok'
  );

// Legacy: Status → Badge variant (kept for screens still using <Badge>)
const VARIANTS = {
  ACTIVE: 'success',
  CAPABLE: 'success',
  COMPLETED: 'success',
  COMPLIANT: 'success',
  NO_DRIFT: 'success',
  VERIFIED: 'success',
  SUCCESS: 'success',
  enrolled: 'success',
  NOT_CONFIGURED: 'neutral',
  UNTESTED: 'neutral',
  PENDING: 'neutral',
  NO_CHANGE: 'neutral',
  CANCELLED: 'neutral',
  SKIPPED: 'neutral',
  already_active: 'info',
  VALIDATING: 'info',
  PRE_BACKUP: 'info',
  LOCKING: 'info',
  APPLYING: 'cyan',
  VERIFYING: 'cyan',
  running: 'cyan',
  DRIFT_DETECTED: 'warning',
  BACKUP_FAILED: 'danger',
  NOT_VERIFIED: 'warning',
  MEDIUM: 'warning',
  LOW: 'info',
  ERROR: 'danger',
  FAILED: 'danger',
  failed: 'danger',
  TIMEOUT: 'danger',
  UNMANAGEABLE: 'danger',
  NON_COMPLIANT: 'danger',
  HIGH: 'danger',
  CRITICAL: 'danger',
};

export const statusVariant = (status) => VARIANTS[status] || 'neutral';

export const JOB_TERMINAL = [
  'COMPLETED',
  'FAILED',
  'NO_CHANGE',
  'CANCELLED',
  'TIMEOUT',
];
export const isJobTerminal = (status) =>
  JOB_TERMINAL.includes(String(status || '').toUpperCase()) ||
  status === 'INTERRUPTED';

export const SEVERITY_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/* ── Glossary (§2.8, UI copy contract) ─────────────────────────────────────── */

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
      'NCM could not log in with the assigned credential profile. Run Test Login on the Access tab.',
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
    definition: `The latest backup is older than ${NCM_STALE_HOURS} hours (one missed nightly run).`,
  },
  Version: {
    definition:
      'One stored configuration of a device (v1, v2, …). A new version is kept only when the config changed.',
  },
  Baseline: {
    definition:
      'The version you trust for a device (★). Drift is measured against it.',
  },
  Latest: { definition: 'The newest stored version of a device.' },
  Drift: {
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
      'Sending a stored version back to a device. Lines are merged: lines added since that version are NOT removed.',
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
  'Credential profile': {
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

/* ── Device / CLI error translation (§2.16, M9) ────────────────────────────── */

const ERRORS = {
  NO_CREDENTIALS: {
    title: 'No credential profile',
    fix: 'Assign a credential profile on the Access tab, then run Test Login.',
    link: 'access',
  },
  AUTH_FAILED: {
    title: 'Login rejected',
    fix: 'The user name or password was refused. Check the credential profile and run Test Login.',
    link: 'access',
  },
  AUTHENTICATION_FAILED: null,
  TIMEOUT: {
    title: 'Device did not answer',
    fix: 'Check that the device is reachable from the NMS (port, ACL, jump host), then run Test Login.',
    link: 'access',
  },
  ENABLE_FAILED: {
    title: 'Enable password refused',
    fix: 'Set the correct enable secret in the credential profile.',
    link: 'access',
  },
  BACKUP_FAILED: {
    title: 'Could not read the configuration',
    fix: 'Login worked but the show command failed. Check the platform on the Access tab and retry.',
    link: 'access',
  },
  UNSUPPORTED_PLATFORM: {
    title: 'Platform not supported',
    fix: 'Set the correct platform first (Access tab).',
    link: 'access',
  },
  HOST_KEY_MISMATCH: {
    title: 'SSH host key changed',
    fix: 'The device presented a different SSH key. Verify the device before trusting it.',
    link: 'access',
  },
};
ERRORS.AUTHENTICATION_FAILED = ERRORS.AUTH_FAILED;
ERRORS.NETWORK_UNREACHABLE = ERRORS.TIMEOUT;

const ERROR_FALLBACK = {
  title: 'Unknown reason',
  fix: "Couldn't determine the reason (no error stored for this attempt). Run Test Login.",
  link: 'access',
};

/**
 * Translate a device/CLI error code (or raw message) → { code, title, fix, link }.
 * `link` is a device-page tab key. Unknown → honest fallback (M9).
 */
export const deviceErrorInfo = (code, message) => {
  let key = code ? String(code).toUpperCase() : '';
  if (!ERRORS[key] && message) {
    const m = String(message).toLowerCase();
    if (/auth|password|denied|login incorrect/.test(m)) key = 'AUTH_FAILED';
    else if (/time ?out|timed out|unreachable|no route|refused/.test(m))
      key = 'TIMEOUT';
    else if (/enable/.test(m)) key = 'ENABLE_FAILED';
    else if (/credential/.test(m)) key = 'NO_CREDENTIALS';
    else if (/platform|unsupported/.test(m)) key = 'UNSUPPORTED_PLATFORM';
  }
  const e = ERRORS[key];
  return {
    code: e ? key : code || null,
    ...(e || ERROR_FALLBACK),
    raw: message || null,
  };
};

/** Platform guard (M5): `cisco_ios` on an Aruba/Tejas device blocks device-changing actions. */
export const platformMismatch = (device) =>
  !!device &&
  String(device.platform || '').toLowerCase() === 'cisco_ios' &&
  /aruba|tejas/i.test(String(device.vendor || ''));
export const PLATFORM_GUARD_MSG =
  'Set the correct platform first (Access tab).';

/* ── Versions / changes (§0.35) ────────────────────────────────────────────── */

/**
 * Derive Planned/Unplanned and "Captured by" for a version by joining job version ids.
 * jobs: { deployments?: [], rollbacks?: [] } (list rows of GET /deployments, /rollbacks).
 * → { origin: 'PLANNED'|'UNPLANNED'|null, capturedBy, jobType, jobId }
 */
export const derivePlanned = (version, jobs = {}) => {
  if (!version)
    return { origin: null, capturedBy: '—', jobType: null, jobId: null };
  const id = version.id ?? version.version_id;
  for (const d of jobs.deployments || []) {
    const jid = d.job_id ?? d.id;
    if (d.post_deployment_config_version_id === id)
      return {
        origin: 'PLANNED',
        capturedBy: `Post-deploy #${jid}`,
        jobType: 'deployment',
        jobId: jid,
      };
    if (d.pre_backup_config_version_id === id)
      return {
        origin: 'UNPLANNED',
        capturedBy: `Pre-deploy #${jid}`,
        jobType: 'deployment',
        jobId: jid,
      };
  }
  for (const r of jobs.rollbacks || []) {
    const jid = r.job_id ?? r.id;
    if (r.post_rollback_config_version_id === id)
      return {
        origin: 'PLANNED',
        capturedBy: `Post-restore #${jid}`,
        jobType: 'restore',
        jobId: jid,
      };
    if (r.pre_rollback_backup_config_version_id === id)
      return {
        origin: 'UNPLANNED',
        capturedBy: `Pre-restore #${jid}`,
        jobType: 'restore',
        jobId: jid,
      };
  }
  const src = String(version.source || '').toUpperCase();
  const by = version.created_by;
  const capturedBy =
    src === 'SCHEDULED_BACKUP' || src === 'SCHEDULED'
      ? 'Scheduled'
      : src === 'MANUAL_BACKUP' || src === 'MANUAL'
        ? `Manual${by ? ` by ${by}` : ''}`
        : src === 'INITIAL_BACKUP' || src === 'ENROLLMENT' || src === 'INITIAL'
          ? 'Initial'
          : prettyStatus(src) || '—';
  const initial = capturedBy === 'Initial' || version.version_number === 1;
  return {
    origin: initial ? null : 'UNPLANNED',
    capturedBy,
    jobType: null,
    jobId: null,
  };
};

/** Nearest preceding top-level (non-indented, non-comment) line for a line index (§2.11). */
export const sectionOf = (lines, idx) => {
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

const csvCell = (v) => {
  if (v == null) return '';
  const s = Array.isArray(v) ? v.join('; ') : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * toCsv(rows, columns) — columns: [{ key, title|label, csv?: (row) => value }] or ['key', …].
 */
export const toCsv = (rows = [], columns) => {
  const cols = (columns || Object.keys(rows[0] || {})).map((c) =>
    typeof c === 'string' ? { key: c, title: c } : c
  );
  const head = cols.map((c) => csvCell(c.title ?? c.label ?? c.key)).join(',');
  const body = rows.map((r) =>
    cols.map((c) => csvCell(c.csv ? c.csv(r) : r[c.key])).join(',')
  );
  return [head, ...body].join('\r\n');
};

/** downloadCsv('ncm-devices.csv', rows, columns) */
export const downloadCsv = (filename, rows, columns) =>
  saveText('﻿' + toCsv(rows, columns), filename, 'text/csv');

export const plural = (n, one, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** Count badge text (max "99+"). */
// Real counts (309, 1,250); only very large ones are shortened (12k)
export const countText = (n) =>
  n == null
    ? ''
    : n >= 10000
      ? `${Math.floor(n / 1000)}k`
      : Number(n).toLocaleString('en-IN');

/* ── Link contract (§3.5) — pure href builders ─────────────────────────────── */

const qs = (params = {}) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
    p.set(k, Array.isArray(v) ? v.join(',') : String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};
export const buildQuery = qs;

export const NCM_HREF = {
  device: (id, { tab, v, compare } = {}) =>
    `/ncm/devices/${id}${qs({ tab, v, compare })}`,
  version: (deviceId, versionId) =>
    `/ncm/devices/${deviceId}${qs({ tab: 'versions', v: versionId })}`,
  devices: (filters = {}) => `/ncm/devices${qs(filters)}`,
  job: (type, id) =>
    `/ncm/jobs${qs({ tab: type === 'restore' || type === 'restores' ? 'restores' : 'deployments', job: id })}`,
  run: (runId, type = 'deployments') =>
    `/ncm/jobs${qs({ tab: type, run: runId })}`,
  jobs: (filters = {}) => `/ncm/jobs${qs(filters)}`,
  restore: ({ device, version, deployment, devices } = {}) =>
    `/ncm/jobs/restore/new${qs({ device, version, deployment, devices })}`,
  deploy: ({ template, devices } = {}) =>
    `/ncm/jobs/deploy/new${qs({ template, devices })}`,
  changes: (filters = {}) => `/ncm/changes${qs(filters)}`,
  compliance: (filters = {}) => `/ncm/compliance${qs(filters)}`,
  complianceRule: (ruleId) =>
    `/ncm/compliance${qs({ tab: 'results', view: 'rule', rule_id: ruleId })}`,
  policies: (filters = {}) => `/ncm/compliance${qs({ tab: 'policies', ...filters })}`,
  credentialDevices: (profileId) =>
    `/ncm/devices${qs({ credential_profile_id: profileId })}`,
  credential: (profileId) => `/ncm/credentials${qs({ profile: profileId })}`,
  schedule: (id) => `/ncm/schedules${qs({ id })}`,
  templates: (filters = {}) => `/ncm/templates${qs(filters)}`,
  settings: () => '/ncm/changes?baseline_policy=1',
};

/** Compare deep-link value (§0.30): "12:381..12:395" (deviceId:versionId..deviceId:versionId). */
export const compareParam = (a, b) =>
  a && b ? `${a.deviceId}:${a.versionId}..${b.deviceId}:${b.versionId}` : '';
export const parseCompareParam = (s) => {
  const m = /^(\d+):(\d+)\.\.(\d+):(\d+)$/.exec(String(s || ''));
  if (!m) return null;
  return {
    left: { deviceId: +m[1], versionId: +m[2] },
    right: { deviceId: +m[3], versionId: +m[4] },
  };
};
