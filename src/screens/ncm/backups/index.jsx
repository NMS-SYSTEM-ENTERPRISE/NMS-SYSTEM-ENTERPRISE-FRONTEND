'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  downloadConfigVersionApi,
  getBackupSummaryApi,
  getBulkBackupJobApi,
  listBulkBackupJobsApi,
  getConfigDiffApi,
  getConfigVersionApi,
  listConfigVersionsApi,
  setBaselineAllApi,
  setBaselinePolicyApi,
  setDeviceBaselineApi,
  triggerBackupApi,
  triggerBulkBackupApi,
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
  WriterOnly,
  CodeView,
  ConfirmDialog,
  DataTable,
  DiffView,
  FilterSelect,
  FooterStat,
  IconButton,
  NcmPage,
  RefreshButton,
  SearchBox,
  useConfirm,
  useLoader,
  useNcmAdmin,
} from '../shared/components';
import {
  errorMessage,
  formatDateTime,
  saveBlob,
  timeAgo,
  NCM_STALE_HOURS,
} from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import local from './backups.module.css';

/** Version source → short label (full value on hover). */
const SOURCE_LABELS = {
  ENROLLMENT: 'enrollment',
  MANUAL: 'manual',
  SCHEDULED: 'scheduled',
  PRE_DEPLOYMENT_BACKUP: 'pre-deploy',
  POST_DEPLOYMENT_BACKUP: 'post-deploy',
  PRE_ROLLBACK_BACKUP: 'pre-rollback',
  ROLLBACK: 'rollback',
};
const SOURCE_OPTIONS = Object.entries(SOURCE_LABELS).map(([value, label]) => ({
  value,
  label,
}));
const getSourceLabel = (s) =>
  SOURCE_LABELS[s] || (s ? s.replace(/_/g, ' ').toLowerCase() : '—');

/** Device-list filters (state comes from GET /backups/summary). */
const PERIOD_FILTER = {
  key: 'CHANGED',
  label: 'Stored in the period',
  hint: 'A configuration version was stored in the selected period',
};
const STATE_FILTERS = [
  { key: 'ALL', label: 'All' },
  {
    key: 'DRIFT',
    label: '⚠ Changed from baseline',
    hint: 'Latest backup differs from the baseline: review and accept, or roll back',
  },
  {
    key: 'CHANGED',
    label: 'Changed (7 d)',
    hint: 'A new configuration version was stored in the last 7 days',
  },
  {
    key: 'NO_BASELINE',
    label: 'No baseline',
    hint: 'No baseline version yet: changes and compliance cannot be checked',
  },
  {
    key: 'NO_BACKUP',
    label: 'No backup',
    hint: 'Enrolled but never backed up successfully',
  },
  {
    key: 'FAILED',
    label: 'Last backup failed',
    hint: 'The newest backup attempt failed: the stored versions may be old',
  },
];

const matchesState = (d, key, inPeriod) => {
  if (key === 'ALL') return true;
  if (key === 'FAILED') return Boolean(d.is_active && d.last_backup_error);
  if (key === 'NO_BASELINE') return d.drift?.status === 'NO_BASELINE';
  if (key === 'CHANGED' && inPeriod) return d.versions_in_period > 0;
  if (key === 'CHANGED') return Boolean(d.last_change?.recent);
  return d.state === key;
};

/** Bulk-job result order in the results dialog: problems first. */
const RESULT_ORDER = {
  FAILED: 0,
  CHANGED: 1,
  RUNNING: 2,
  PENDING: 3,
  UNCHANGED: 4,
  SKIPPED: 5,
};

/** Why the newest backup attempt failed (null: it worked). The versions stay as they were. */
const getBackupErrorText = (d) =>
  d.last_backup_error &&
  `✕ Last backup failed ${formatDateTime(d.last_backup_attempt_at)}: ${d.last_backup_error.message || d.last_backup_error.code}`;

/** "+3 / -1" */
const LineDelta = ({ added, removed }) => (
  <>
    <span className={styles.ok}>+{added || 0}</span> /{' '}
    <span className={styles.bad}>-{removed || 0}</span>
  </>
);

/** Backups: configuration versions per device, comparison and baseline (/ncm/backups?device=ID) */
const ConfigBackups = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlDevice = searchParams.get('device');
  const [search, setSearch] = useState('');
  const urlState = searchParams.get('state');
  const [stateFilter, setStateFilter] = useState(
    STATE_FILTERS.some((f) => f.key === urlState) ? urlState : 'ALL'
  );
  const [deviceId, setDeviceId] = useState(
    urlDevice ? Number(urlDevice) : null
  );
  const [checked, setChecked] = useState([]); // devices ticked for "Back up selected"
  const [source, setSource] = useState('');
  const [compare, setCompare] = useState([]);
  const [viewer, setViewer] = useState(null); // {title, text} | {title, diff, summary, accept}
  const [backingUp, setBackingUp] = useState(false);
  const [baselineAll, setBaselineAll] = useState(null);
  const [policyTarget, setPolicyTarget] = useState(null); // 'KEEP_FIRST' | 'LATEST' awaiting confirm
  const [applyExisting, setApplyExisting] = useState(true);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [bulkJob, setBulkJob] = useState(null);
  const [jobOpen, setJobOpen] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  const isAdmin = useNcmAdmin();
  // The top bar range selects the versions; the state of the devices is always the current one
  const { hasDateRange, timeParams } = useDateRange();

  // A link with ?device=<id> (e.g. from Drift or Devices) selects that device
  useEffect(() => {
    if (urlDevice) setDeviceId(Number(urlDevice));
  }, [urlDevice]);

  // One call: every NCM-active device with latest / baseline / drift state
  const summaryState = useLoader(
    () => getBackupSummaryApi(timeParams),
    [timeParams]
  );
  const allDevices = useMemo(
    () => summaryState.data?.devices || [],
    [summaryState.data]
  );
  const totals = summaryState.data?.totals || {};

  const stateCounts = useMemo(
    () =>
      Object.fromEntries(
        STATE_FILTERS.map((f) => [
          f.key,
          allDevices.filter((d) => matchesState(d, f.key, hasDateRange)).length,
        ])
      ),
    [allDevices, hasDateRange]
  );

  // Devices whose last successful backup check is older than NCM_STALE_HOURS (or never)
  const staleCount = useMemo(() => {
    const limit = Date.now() - NCM_STALE_HOURS * 3600 * 1000;
    return allDevices.filter(
      (d) => !d.last_backup_at || new Date(d.last_backup_at).getTime() < limit
    ).length;
  }, [allDevices]);

  const devices = useMemo(() => {
    const q = search.toLowerCase();
    return allDevices
      .filter((d) => matchesState(d, stateFilter, hasDateRange))
      .filter(
        (d) =>
          !q ||
          [d.device_name, d.device_ip, d.vendor, d.device_group, d.device_type]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
      )
      .sort((a, b) => (a.device_name || '').localeCompare(b.device_name || ''));
  }, [allDevices, search, stateFilter, hasDateRange]);

  const device = allDevices.find((d) => d.device_id === deviceId);

  useEffect(() => {
    if (!deviceId && devices.length) setDeviceId(devices[0].device_id);
  }, [devices, deviceId]);

  // Scroll a preselected (?device=) device into view once the list is there
  const scrolled = useRef(false);
  useEffect(() => {
    if (scrolled.current || !deviceId || !allDevices.length) return;
    scrolled.current = true;
    document
      .getElementById(`ncm-backup-dev-${deviceId}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [allDevices.length, deviceId]);

  const versionsState = useLoader(
    () =>
      deviceId
        ? listConfigVersionsApi(deviceId, { source, ...timeParams })
        : Promise.resolve([]),
    [deviceId, source, timeParams]
  );
  const versions = useMemo(
    () =>
      [...(versionsState.data || [])].sort(
        (a, b) => b.version_number - a.version_number
      ),
    [versionsState.data]
  );

  useEffect(() => setCompare([]), [deviceId, timeParams]);

  const reloadAll = () => {
    summaryState.reload(true);
    versionsState.reload(true);
  };

  // ── Bulk backup job: poll until it finishes ───────────────────────────────
  useEffect(() => {
    if (!bulkJob?.job_id || bulkJob.status !== 'running') return undefined;
    const t = setInterval(async () => {
      try {
        const j = await getBulkBackupJobApi(bulkJob.job_id);
        setBulkJob(j);
        if (j.status !== 'running') {
          toast[j.failed ? 'warning' : 'success'](
            `Backup finished: ${j.changed} changed, ${j.unchanged} unchanged, ${j.failed} failed, ${j.skipped} skipped`
          );
          reloadAll();
        }
      } catch (e) {
        // Only a job the API no longer knows is over; any other error is tried again
        if (/not found/i.test(errorMessage(e, '')))
          setBulkJob((j) => ({
            ...j,
            status: 'failed',
            error: 'The API restarted and lost this job. Devices backed up before the restart keep their new version.',
          }));
      }
    }, 2500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkJob?.job_id, bulkJob?.status]);

  // After a page reload: show the newest bulk job again if it is still running or
  // finished within the last hour (jobs live in API memory).
  useEffect(() => {
    let cancelled = false;
    listBulkBackupJobsApi()
      .then(async (jobs) => {
        const last = (jobs || [])[0];
        if (!last || cancelled) return;
        const finished = last.finished_at
          ? new Date(last.finished_at).getTime()
          : null;
        if (
          last.status !== 'running' &&
          (!finished || Date.now() - finished > 3600e3)
        )
          return;
        const full = await getBulkBackupJobApi(last.job_id);
        if (!cancelled) setBulkJob((cur) => cur || full);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const startBulk = async (body) => {
    try {
      const j = await triggerBulkBackupApi(body);
      setBulkJob(j);
      setChecked([]);
      toast.success(
        `Backing up ${j.attempted} device(s) in the background${j.skipped ? `, ${j.skipped} skipped` : ''}`
      );
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start the backup'));
    }
  };

  const backupNow = async () => {
    setBackingUp(true);
    try {
      const res = await triggerBackupApi(deviceId);
      toast.success(
        res.message +
          (res.drift_status
            ? ` Drift: ${res.drift_status.replace('_', ' ').toLowerCase()}.`
            : '')
      );
      reloadAll();
    } catch (e) {
      toast.error(errorMessage(e, 'Backup failed'));
    } finally {
      setBackingUp(false);
    }
  };

  const viewConfig = async (v) => {
    try {
      const full = await getConfigVersionApi(deviceId, v.id);
      setViewer({
        title: `${device?.device_name} — Version ${v.version_number}`,
        text: full?.raw_config || '',
      });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const download = async (v) => {
    try {
      const res = await downloadConfigVersionApi(deviceId, v.id);
      saveBlob(
        res.data,
        `${(device?.device_ip || deviceId).toString().replace(/\./g, '_')}_v${v.version_number}.cfg`
      );
    } catch (e) {
      toast.error(errorMessage(e, 'Download failed'));
    }
  };

  /** accept: offer "Accept as baseline" for the newer version (when it is not the baseline). */
  const showDiff = async (v1, v2, accept = false) => {
    try {
      const res = await getConfigDiffApi(deviceId, v1, v2);
      setViewer({
        title: `${device?.device_name || ''} — v${res.v1.version_number}${res.v1.is_baseline ? ' baseline' : ''} (${formatDateTime(res.v1.collected_at)}) → v${res.v2.version_number} (${formatDateTime(res.v2.collected_at)})`,
        diff: res.unified_diff,
        summary: res.diff_summary,
        accept:
          accept && res.v2 && !res.v2.is_baseline
            ? { id: res.v2.id ?? v2, version_number: res.v2.version_number }
            : null,
      });
    } catch (e) {
      toast.error(errorMessage(e, 'Diff failed'));
    }
  };

  const applyBaseline = async (v) => {
    try {
      const res = await setDeviceBaselineApi(deviceId, v.id);
      toast.success(res.message);
      reloadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const setBaseline = (v) =>
    ask({
      title: `Set v${v.version_number} as baseline`,
      message: `${device?.device_name || 'This device'}: version ${v.version_number} becomes the known-good configuration.`,
      changes: [
        `Baseline moves from v${device?.baseline?.version_number ?? '—'} to v${v.version_number}`,
        'Changes (⚠) and compliance compare against this version from now on',
        'No configuration is sent to the device',
      ],
      confirmLabel: 'Set baseline',
      onConfirm: () => applyBaseline(v),
    });

  const runBaselineAll = async () => {
    try {
      const res = await setBaselineAllApi(
        baselineAll === 'first' ? { set_first: true } : {}
      );
      toast.success(res.message);
      reloadAll();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBaselineAll(null);
    }
  };

  // Baseline policy comes with the backup summary (no extra request)
  const policyInfo = summaryState.data?.baseline_policy;
  const policy = policyInfo?.policy || 'KEEP_FIRST';
  const savePolicy = async () => {
    setPolicyBusy(true);
    try {
      const res = await setBaselinePolicyApi({
        policy: policyTarget,
        apply_to_existing: policyTarget === 'LATEST' && applyExisting,
      });
      const a = res.applied;
      toast.success(
        `Baseline policy: ${res.label}.` +
          (a
            ? ` ${a.baselines_set} device(s) moved to their latest version, ${a.already_baseline} already were.`
            : '')
      );
      reloadAll();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change the baseline policy'));
    } finally {
      setPolicyBusy(false);
      setPolicyTarget(null);
    }
  };

  const toggleCompare = (id) =>
    setCompare((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-2)
    );
  const toggleChecked = (id) =>
    setChecked((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : [...c, id]
    );
  const allVisibleChecked =
    devices.length > 0 && devices.every((d) => checked.includes(d.device_id));
  const toggleAllVisible = () =>
    setChecked((c) =>
      allVisibleChecked
        ? c.filter((id) => !devices.some((d) => d.device_id === id))
        : [...new Set([...c, ...devices.map((d) => d.device_id)])]
    );

  const compareSelected = () => {
    const [a, b] = [...compare].sort((x, y) => x - y);
    showDiff(a, b);
  };

  const columns = [
    { key: 'version_number', label: 'Version' },
    { key: 'collected_at', label: 'Collected' },
    { key: 'source', label: 'Source' },
    { key: 'change_summary', label: 'Change' },
    { key: 'actions', label: '', align: 'right' },
  ];

  const renderCell = (v, col) => {
    switch (col.key) {
      case 'version_number':
        return (
          <label
            className={styles.versionCell}
            title="Tick two versions, then Compare"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={compare.includes(v.id)}
              onChange={() => toggleCompare(v.id)}
              aria-label="Select for comparison"
            />
            <strong>v{v.version_number}</strong>
            {v.is_baseline && <Badge variant="cyan">Baseline</Badge>}
            {device?.latest?.id === v.id && !v.is_baseline && (
              <Badge variant="neutral">Latest</Badge>
            )}
          </label>
        );
      case 'change_summary':
        return (
          <span className={styles.cellSub} title={v.change_summary || ''}>
            {v.lines_added || v.lines_removed ? (
              <LineDelta added={v.lines_added} removed={v.lines_removed} />
            ) : (
              v.change_summary || '—'
            )}
          </span>
        );
      case 'collected_at':
        return (
          <span
            className={clsx(styles.cellSub, styles.noWrap)}
            title={formatDateTime(v.collected_at)}
          >
            {hasDateRange ? formatDateTime(v.collected_at) : timeAgo(v.collected_at)}
          </span>
        );
      case 'source':
        return (
          <span
            className={clsx(styles.cellSub, styles.noWrap)}
            title={`Source: ${v.source || '—'}\nBy: ${v.created_by || '—'}`}
          >
            {getSourceLabel(v.source)}
          </span>
        );
      case 'actions':
        return (
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <IconButton
              icon="lucide:eye"
              title="View configuration"
              onClick={() => viewConfig(v)}
            />
            <IconButton
              icon="lucide:download"
              title="Download"
              onClick={() => download(v)}
            />
            <IconButton
              icon="lucide:git-compare"
              title={
                v.is_baseline ? 'This is the baseline' : 'Diff against baseline'
              }
              onClick={() => showDiff(undefined, v.id, true)}
              disabled={v.is_baseline}
            />
            <AdminOnly>
              <IconButton
                icon="lucide:flag"
                title={
                  v.is_baseline ? 'Already the baseline' : 'Set as baseline…'
                }
                onClick={() => setBaseline(v)}
                disabled={v.is_baseline}
              />
              <IconButton
                icon="lucide:history"
                title="Restore this version (opens Rollback)"
                onClick={() =>
                  router.push(`/ncm/jobs?tab=restores&device=${deviceId}&version=${v.id}`)
                }
              />
            </AdminOnly>
          </div>
        );
      default:
        return v[col.key];
    }
  };

  const drift = device?.drift;
  const bulkRunning = bulkJob?.status === 'running';
  const jobPercent = bulkJob?.attempted
    ? Math.round((100 * (bulkJob.processed || 0)) / bulkJob.attempted)
    : 100;
  const jobResults = useMemo(
    () =>
      [...(bulkJob?.results || [])].sort(
        (a, b) =>
          (RESULT_ORDER[a.status] ?? 9) - (RESULT_ORDER[b.status] ?? 9) ||
          (a.device_name || '').localeCompare(b.device_name || '')
      ),
    [bulkJob?.results]
  );
  const failedIds = jobResults
    .filter((r) => r.status === 'FAILED')
    .map((r) => r.device_id);

  // ── Header / subheader / footer ───────────────────────────────────────────
  const actions = (
    <WriterOnly>
      <Button
        variant="primary"
        disabled={bulkRunning || !totals.devices}
        title="Back up every NCM-active device now (background, 5 at a time). A new version is stored only if the configuration changed."
        onClick={() => startBulk({ all_ncm_devices: true })}
      >
        <Icon icon="lucide:download-cloud" width={15} /> Back up all
      </Button>
    </WriterOnly>
  );

  const subheader = (
    <>
      <div className={styles.subheaderEnd}>
        <div
          className={styles.segmented}
          title={
            policyInfo?.storage_available === false
              ? policyInfo?.note
              : 'Baseline policy for ALL devices.\nFirst backup: the baseline stays fixed; every later change shows ⚠ until you accept it.\nLatest backup: every new backup becomes the baseline automatically (no ⚠).'
          }
        >
          <span className={styles.segmentedLabel}>
            <Icon icon="lucide:flag" width={13} /> Baseline
          </span>
          {[
            ['KEEP_FIRST', 'First backup'],
            ['LATEST', 'Latest backup'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={clsx(
                styles.segment,
                policy === value && styles.segmentActive
              )}
              disabled={
                !isAdmin ||
                policyBusy ||
                policyInfo?.storage_available === false
              }
              onClick={() => {
                if (policy === value) return;
                setApplyExisting(true);
                setPolicyTarget(value);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <AdminOnly>
          <span className={local.policyGroup}>
            <Button
              variant="ghost"
              size="sm"
              title="One time: make the LATEST backup of every device its baseline now (accept all current configurations as known-good). The policy does not change."
              onClick={() => setBaselineAll('latest')}
            >
              Accept all now
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title="One time: make the FIRST (oldest) backup of every device its baseline again. The policy does not change."
              onClick={() => setBaselineAll('first')}
            >
              Reset to first
            </Button>
          </span>
        </AdminOnly>
      </div>
    </>
  );

  const jobStatus = bulkJob && (
    <span
      className={local.jobStat}
      role="button"
      tabIndex={0}
      title="Bulk backup job: click for per-device results"
      onClick={() => setJobOpen(true)}
      onKeyDown={(e) => e.key === 'Enter' && setJobOpen(true)}
    >
      <Icon
        icon={bulkRunning ? 'lucide:loader-2' : 'lucide:download-cloud'}
        width={13}
        className={bulkRunning ? 'spin' : undefined}
      />
      {bulkRunning ? (
        <>
          Backing up {bulkJob.processed || 0}/{bulkJob.attempted}
          <span className={local.miniTrack}>
            <span
              className={local.miniBar}
              style={{ width: `${jobPercent}%`, display: 'block' }}
            />
          </span>
        </>
      ) : (
        <span>
          {bulkJob.status === 'failed' ? 'Bulk backup stopped' : 'Last bulk'}{' '}
          {timeAgo(bulkJob.finished_at || bulkJob.started_at)}
        </span>
      )}
      {bulkJob.changed > 0 && (
        <span className={styles.warn}>⚠ {bulkJob.changed}</span>
      )}
      {bulkJob.failed > 0 && (
        <span className={styles.bad}>✕ {bulkJob.failed}</span>
      )}
      {!bulkRunning && !bulkJob.changed && !bulkJob.failed && (
        <span className={styles.ok}>✓</span>
      )}
    </span>
  );

  const footer = {
    status: (
      <>
        <FooterStat
          label="devices"
          value={totals.devices ?? allDevices.length}
          hint="NCM-active devices"
          onClick={() => setStateFilter('ALL')}
        />
        <FooterStat
          label="match baseline"
          value={totals.in_sync}
          tone={totals.in_sync ? 'ok' : undefined}
          hint="✓ Latest backup equals the baseline (uptime / clock lines ignored)"
        />
        <FooterStat
          label={`not checked in ${NCM_STALE_HOURS} h`}
          value={staleCount}
          tone={staleCount ? 'warn' : undefined}
          hint={`Devices whose last successful backup check is older than ${NCM_STALE_HOURS} hours (or never). Check their schedules / reachability.`}
        />
        {jobStatus}
      </>
    ),
    actions: (
      <>
        {checked.length > 0 && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setChecked([])}>
              Clear
            </Button>
            <WriterOnly>
              <Button
                size="sm"
                variant="primary"
                disabled={bulkRunning}
                title={
                  bulkRunning ? 'Wait for the running bulk backup' : undefined
                }
                onClick={() => startBulk({ device_ids: checked })}
              >
                <Icon icon="lucide:download-cloud" width={13} /> Back up{' '}
                {checked.length} selected
              </Button>
            </WriterOnly>
          </>
        )}
        <span
          className={styles.muted}
          title={formatDateTime(summaryState.data?.generated_at)}
        >
          {summaryState.data?.generated_at
            ? `Updated ${timeAgo(summaryState.data.generated_at)}`
            : ''}
        </span>
        <RefreshButton loading={summaryState.loading} onClick={reloadAll} />
      </>
    ),
  };

  return (
    <NcmPage
      title="Backups"
      adminNote="Only administrators can change baselines or restore a version. You can view and compare them."
      icon="lucide:archive"
      description="A version is stored only when the configuration changes; ⚠ = latest backup differs from the baseline."
      actions={actions}
      subheader={subheader}
      footer={footer}
    >
      <div className={styles.backupSplit}>
        {/* ── Device list ─────────────────────────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          <div className={styles.panelTitle}>
            <span>
              Devices{' '}
              {devices.length !== allDevices.length && (
                <span className={styles.cellSub}>
                  {devices.length} of {allDevices.length}
                </span>
              )}
            </span>
            <span className={local.listHeadEnd}>
              {checked.length > 0 && (
                <span className={styles.cellSub}>
                  {checked.length} selected
                </span>
              )}
              <label
                className={styles.checkLabel}
                title="Select every device shown (for Back up selected)"
              >
                <input
                  type="checkbox"
                  checked={allVisibleChecked}
                  disabled={!devices.length}
                  onChange={toggleAllVisible}
                />
                All shown
              </label>
            </span>
          </div>
          <div className={styles.panelSearch}>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name, IP, vendor, group…"
            />
          </div>
          <div className={styles.chipRow}>
            {STATE_FILTERS.map((f) =>
              hasDateRange && f.key === PERIOD_FILTER.key ? PERIOD_FILTER : f
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                title={f.hint}
                className={clsx(
                  styles.chip,
                  stateFilter === f.key && styles.chipActive,
                  f.key === 'DRIFT' && stateCounts.DRIFT > 0 && styles.chipWarn
                )}
                onClick={() => setStateFilter(f.key)}
              >
                {f.label}
                {f.key !== 'ALL' && ` ${stateCounts[f.key] ?? 0}`}
              </button>
            ))}
          </div>
          <div className={styles.fillList}>
            {summaryState.loading && !allDevices.length && (
              <span className={styles.muted}>Loading devices…</span>
            )}
            {summaryState.error && (
              <span className={styles.bad}>
                {errorMessage(summaryState.error, 'Could not load devices')}{' '}
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => summaryState.reload()}
                >
                  Retry
                </button>
              </span>
            )}
            {!summaryState.loading &&
              !summaryState.error &&
              !devices.length &&
              (allDevices.length ? (
                <span className={styles.muted}>
                  No device matches.{' '}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => {
                      setSearch('');
                      setStateFilter('ALL');
                    }}
                  >
                    Clear filters
                  </button>
                </span>
              ) : (
                <span className={styles.muted}>
                  No enrolled devices yet.{' '}
                  <Link href="/ncm/devices" className={styles.linkButton}>
                    Enroll devices
                  </Link>
                </span>
              ))}
            {devices.map((d) => (
              <div
                key={d.device_id}
                id={`ncm-backup-dev-${d.device_id}`}
                className={clsx(
                  styles.listItem,
                  local.deviceItem,
                  d.device_id === deviceId && styles.listItemActive
                )}
                onClick={() => setDeviceId(d.device_id)}
              >
                <input
                  type="checkbox"
                  checked={checked.includes(d.device_id)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => toggleChecked(d.device_id)}
                  aria-label={`Select ${d.device_name}`}
                />
                <div
                  className={styles.listItemMain}
                  title={[
                    `${d.device_name} (${d.device_ip})`,
                    `Vendor: ${d.vendor || '—'} · Type: ${d.device_type || '—'} · Group: ${d.device_group || '—'}`,
                    `Versions: ${d.version_count} · Baseline v${d.baseline?.version_number ?? '—'} · Latest v${d.latest?.version_number ?? '—'}`,
                    `Last checked: ${formatDateTime(d.last_backup_at)}`,
                    getBackupErrorText(d),
                    d.state === 'DRIFT'
                      ? `⚠ Latest differs from baseline (+${d.drift?.lines_added}/-${d.drift?.lines_removed})`
                      : d.drift?.status === 'IN_SYNC'
                        ? '✓ Matches baseline'
                        : d.drift?.status === 'NO_BASELINE'
                          ? 'No baseline'
                          : '',
                  ]
                    .filter(Boolean)
                    .join('\n')}
                >
                  <div className={clsx(styles.cellMain, styles.ellipsis)}>
                    {d.last_backup_error && (
                      <span className={styles.bad}>✕ </span>
                    )}
                    {d.state === 'DRIFT' && (
                      <span className={styles.warn}>⚠ </span>
                    )}
                    {d.device_name}
                  </div>
                  <div className={clsx(styles.cellSub, styles.mono)}>
                    {d.device_ip}
                  </div>
                </div>
                <span className={clsx(styles.cellSub, styles.listItemMeta)}>
                  <span>v{d.latest?.version_number ?? '—'}</span>
                  <span>
                    {d.last_backup_at ? timeAgo(d.last_backup_at) : 'never'}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Versions of the selected device ─────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          <div className={styles.panelTitle}>
            <span className={styles.ellipsis}>
              {device ? (
                <>
                  {device.device_name}{' '}
                  <span className={clsx(styles.cellSub, styles.mono)}>
                    {device.device_ip}
                  </span>
                </>
              ) : (
                'Versions'
              )}
            </span>
            {device && (
              <span className={styles.rowActions}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={compare.length !== 2}
                  title="Tick two versions in the table, then compare them"
                  onClick={compareSelected}
                >
                  <Icon icon="lucide:git-compare" width={14} /> Compare{' '}
                  {compare.length}/2
                </Button>
                <WriterOnly>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={backupNow}
                    disabled={backingUp}
                    title="Back up this device now (a version is stored only if the configuration changed)"
                  >
                    <Icon
                      icon={
                        backingUp ? 'lucide:loader-2' : 'lucide:download-cloud'
                      }
                      width={14}
                      className={backingUp ? 'spin' : undefined}
                    />{' '}
                    {backingUp ? 'Backing up…' : 'Back up now'}
                  </Button>
                </WriterOnly>
              </span>
            )}
          </div>

          {device && (
            <div className={styles.statusLine}>
              <span
                className={styles.pill}
                title={`Baseline since ${formatDateTime(device.baseline?.collected_at)}. Changes and compliance compare against it.`}
              >
                Baseline v{device.baseline?.version_number ?? '—'}
              </span>
              <span
                className={styles.pill}
                title={`Latest version collected ${formatDateTime(device.latest?.collected_at)}. ${device.version_count} version(s) in total.`}
              >
                Latest v{device.latest?.version_number ?? '—'}
              </span>
              <span
                className={styles.pill}
                title={`Last successful backup check: ${formatDateTime(device.last_backup_at)}`}
              >
                Checked {timeAgo(device.last_backup_at)}
              </span>
              {device.last_backup_error && (
                <span
                  className={clsx(styles.pill, styles.pillBad)}
                  title={getBackupErrorText(device)}
                >
                  ✕ Last backup failed {timeAgo(device.last_backup_attempt_at)}
                </span>
              )}
              {drift?.status === 'DRIFT' ? (
                <button
                  type="button"
                  className={clsx(styles.pill, styles.pillWarn)}
                  title={`Latest v${drift.version_number} differs from baseline v${drift.baseline_version_number}. Click to see what changed and accept it.`}
                  onClick={() =>
                    showDiff(drift.baseline_version_id, drift.version_id, true)
                  }
                >
                  ⚠ Changed{' '}
                  <LineDelta
                    added={drift.lines_added}
                    removed={drift.lines_removed}
                  />{' '}
                  · view diff
                </button>
              ) : drift?.status === 'IN_SYNC' ? (
                <span
                  className={clsx(styles.pill, styles.pillOk)}
                  title="The latest backup equals the baseline (uptime / clock lines are ignored)."
                >
                  ✓ Matches baseline
                </span>
              ) : (
                <span className={styles.pill}>
                  {drift?.status === 'NO_BASELINE'
                    ? 'No baseline'
                    : 'No backup'}
                </span>
              )}
              <span className={styles.statusLineEnd}>
                <FilterSelect
                  value={source}
                  onChange={setSource}
                  options={SOURCE_OPTIONS}
                  placeholder="Any source"
                />
              </span>
            </div>
          )}

          {device && versionsState.error && (
            <div className={styles.notice}>
              Could not load versions: {errorMessage(versionsState.error)}
            </div>
          )}
          {device ? (
            <DataTable
              className={styles.fillTable}
              columns={columns}
              data={versions}
              keyExtractor={(v) => v.id}
              renderCell={renderCell}
              isLoading={versionsState.loading}
              emptyTitle={
                hasDateRange ? 'No versions in the selected period' : 'No versions'
              }
              emptyMessage={
                source
                  ? 'No version from this source. Choose "Any source".'
                  : hasDateRange
                    ? 'This device stored no configuration in that time. A version is stored only when the configuration changes.'
                    : 'No configuration versions yet. Use "Back up now".'
              }
            />
          ) : (
            <div className={styles.fillScroll}>
              <span className={styles.muted}>
                {deviceId && !summaryState.loading && allDevices.length
                  ? `Device #${deviceId} is not enrolled in NCM, so it has no backups. `
                  : 'Select a device on the left to see its versions.'}
                {deviceId && !summaryState.loading && allDevices.length ? (
                  <Link href="/ncm/devices" className={styles.linkButton}>
                    Enroll it
                  </Link>
                ) : null}
              </span>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={Boolean(viewer)}
        onClose={() => setViewer(null)}
        title={viewer?.title}
        className={styles.wideModal}
      >
        {viewer && (
          <div className={styles.form}>
            {(viewer.summary || viewer.accept) && (
              <div className={local.jobSummary}>
                {viewer.summary && (
                  <>
                    <span className={styles.ok}>
                      +{viewer.summary.lines_added} added
                    </span>
                    <span className={styles.bad}>
                      -{viewer.summary.lines_removed} removed
                    </span>
                  </>
                )}
                {viewer.accept && (
                  <span className={local.jobSummaryEnd}>
                    <AdminOnly>
                      <Button
                        size="sm"
                        variant="secondary"
                        title="Restore an older version instead (opens Rollback)"
                        onClick={() =>
                          router.push(`/ncm/jobs?tab=restores&device=${deviceId}`)
                        }
                      >
                        <Icon icon="lucide:history" width={13} /> Roll back…
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        title="Accept this configuration as known-good: it becomes the baseline (nothing is sent to the device)"
                        onClick={() => {
                          const v = viewer.accept;
                          setViewer(null);
                          applyBaseline(v);
                        }}
                      >
                        <Icon icon="lucide:flag" width={13} /> Accept v
                        {viewer.accept.version_number} as baseline
                      </Button>
                    </AdminOnly>
                  </span>
                )}
              </div>
            )}
            {viewer.diff !== undefined ? (
              <DiffView
                diff={viewer.diff}
                emptyText="The two versions are identical."
              />
            ) : (
              <CodeView text={viewer.text} />
            )}
          </div>
        )}
      </Modal>

      {/* Bulk job: per-device results */}
      <Modal
        isOpen={jobOpen && Boolean(bulkJob)}
        onClose={() => setJobOpen(false)}
        title={bulkRunning ? 'Backing up devices…' : 'Bulk backup results'}
        className={styles.mediumModal}
      >
        {bulkJob && (
          <div className={styles.form}>
            <div className={local.jobSummary}>
              <strong>
                {bulkJob.processed || 0}/{bulkJob.attempted} done
              </strong>
              <span className={styles.warn}>⚠ {bulkJob.changed} changed</span>
              <span className={styles.ok}>✓ {bulkJob.unchanged} unchanged</span>
              <span className={styles.bad}>✕ {bulkJob.failed} failed</span>
              <span className={styles.muted}>{bulkJob.skipped} skipped</span>
              <span className={local.jobSummaryEnd}>
                {!bulkRunning && failedIds.length > 0 && (
                  <WriterOnly>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => startBulk({ device_ids: failedIds })}
                    >
                      <Icon icon="lucide:rotate-cw" width={13} /> Retry{' '}
                      {failedIds.length} failed
                    </Button>
                  </WriterOnly>
                )}
                {!bulkRunning && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setJobOpen(false);
                      setBulkJob(null);
                    }}
                  >
                    Dismiss
                  </Button>
                )}
              </span>
            </div>
            {bulkJob.attempted > 0 && (
              <div className={local.jobTrack}>
                <div
                  className={styles.progressBar}
                  style={{ width: `${jobPercent}%` }}
                />
              </div>
            )}
            {bulkJob.error && <div className={styles.bad}>{bulkJob.error}</div>}
            <DataTable
              height="sm"
              columns={[
                { key: 'device', label: 'Device' },
                { key: 'status', label: 'Result' },
                { key: 'detail', label: 'Detail' },
              ]}
              data={jobResults}
              keyExtractor={(r) => r.device_id}
              onRowClick={(r) => {
                setDeviceId(r.device_id);
                setJobOpen(false);
              }}
              renderCell={(r, col) => {
                if (col.key === 'device')
                  return (
                    <div title="Open this device's versions">
                      <div className={styles.cellMain}>
                        {r.device_name || `#${r.device_id}`}
                      </div>
                      <div className={clsx(styles.cellSub, styles.mono)}>
                        {r.device_ip}
                      </div>
                    </div>
                  );
                if (col.key === 'status')
                  return r.status === 'FAILED' ? (
                    <span className={styles.bad}>✕ failed</span>
                  ) : r.status === 'CHANGED' ? (
                    <span className={styles.warn}>⚠ changed</span>
                  ) : r.status === 'UNCHANGED' ? (
                    <span className={styles.ok}>✓ unchanged</span>
                  ) : (
                    <span className={styles.muted}>
                      {(r.status || '').toLowerCase()}
                    </span>
                  );
                return (
                  <span className={styles.cellSub}>
                    {r.status === 'CHANGED'
                      ? `new version v${r.version_number} (+${r.lines_added || 0}/-${r.lines_removed || 0})`
                      : r.reason || '—'}
                  </span>
                );
              }}
              emptyTitle="No devices"
              emptyMessage="This job has no devices."
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(baselineAll)}
        title={
          baselineAll === 'first'
            ? 'Reset every baseline to the first backup'
            : 'Accept all current configurations'
        }
        message={`The ${baselineAll === 'first' ? 'first (oldest)' : 'latest'} successful backup of every enrolled device becomes its baseline, replacing any existing baseline.`}
        changes={[
          baselineAll === 'first'
            ? 'Changes made since the first backup show ⚠ again'
            : 'All current ⚠ "changed from baseline" warnings clear',
          'Changes and compliance compare against the new baselines',
          'The baseline policy does not change; nothing is sent to devices',
        ]}
        confirmLabel="Set baselines"
        onConfirm={runBaselineAll}
        onClose={() => setBaselineAll(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(policyTarget)}
        title="Change the baseline policy"
        busy={policyBusy}
        message={
          policyTarget === 'LATEST'
            ? 'Every new backup becomes the baseline of its device automatically. Applies to all devices.'
            : 'The baseline stays fixed: new backups no longer become the baseline. Applies to all devices.'
        }
        changes={
          policyTarget === 'LATEST'
            ? [
                'A changed configuration is accepted as the new baseline as soon as it is backed up',
                'No ⚠ "changed from baseline" warning for new changes (each version still shows +/- vs the previous one)',
                'You can still set any version as baseline by hand (🏳 on a version)',
              ]
            : [
                'Current baselines stay as they are (use "Reset to first" to go back to the first backups)',
                'Every later change shows ⚠ until you accept it (🏳 on a version, or "Accept all now")',
                'A device without a baseline still gets its first backup as baseline',
              ]
        }
        warning={
          policyTarget === 'LATEST'
            ? 'Changes will no longer be flagged against a known-good configuration.'
            : undefined
        }
        confirmLabel="Change policy"
        onConfirm={savePolicy}
        onClose={() => setPolicyTarget(null)}
      >
        {policyTarget === 'LATEST' && (
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={applyExisting}
              onChange={(e) => setApplyExisting(e.target.checked)}
            />
            Also make the latest backup of every device its baseline now
          </label>
        )}
      </ConfirmDialog>

      {confirmDialog}
    </NcmPage>
  );
};

export default ConfigBackups;
