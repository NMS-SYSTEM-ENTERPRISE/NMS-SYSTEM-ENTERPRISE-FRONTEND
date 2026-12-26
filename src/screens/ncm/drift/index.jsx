'use client';

import { Button } from '@/components/ui/button';
import {
  getBaselinePolicyApi,
  listDriftResultsApi,
  runDriftApi,
} from '@/networking/ncm/ncm-apis';
import { useDateRange } from '@/contexts/date-range';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  WriterOnly,
  ConfirmDialog,
  DataTable,
  DiffView,
  FilterSelect,
  FooterStat,
  IconButton,
  NcmPage,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useLoader,
} from '../shared/components';
import { errorMessage, formatDateTime, timeAgo } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import { BaselinePolicyDialog, POLICY_TEXT } from './baseline-policy';
import driftStyles from './drift.module.css';

/** Status chips (client-side filter on the latest result per device). */
const STATUS_CHIPS = [
  { key: '', label: 'All' },
  {
    key: 'DRIFT_DETECTED',
    label: '⚠ Changed',
    hint: 'Latest backup differs from the baseline',
  },
  {
    key: 'NO_DRIFT',
    label: '✓ Matches',
    hint: 'Latest backup equals the baseline',
  },
  {
    key: 'PENDING',
    label: 'No baseline',
    hint: 'No baseline / backup to compare yet',
  },
];
const STATUS_KEYS = STATUS_CHIPS.map((c) => c.key);
const DAY_MS = 86400000;

const formatVersions = (r) =>
  r.baseline_version_number
    ? `Baseline v${r.baseline_version_number} → latest v${r.current_version_number ?? '—'}`
    : 'No baseline';

const getItemClass = (r) =>
  r.status === 'DRIFT_DETECTED'
    ? driftStyles.itemDrift
    : r.status === 'NO_DRIFT'
      ? driftStyles.itemOk
      : driftStyles.itemPending;

const DriftDetection = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlDevice = searchParams.get('device')
    ? Number(searchParams.get('device'))
    : null;
  const urlStatus = searchParams.get('status') || '';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(
    STATUS_KEYS.includes(urlStatus) ? urlStatus : ''
  );
  const [group, setGroup] = useState('');
  const [selectedId, setSelectedId] = useState(urlDevice);
  const [view, setView] = useState('changes'); // changes | history
  const [historyPick, setHistoryPick] = useState(null); // an older check shown in "changes"
  const [running, setRunning] = useState(null); // device id | 'all'
  const [confirmAll, setConfirmAll] = useState(false);
  // Baseline policy (opened from the header; /ncm/settings links here with ?baseline_policy=1)
  const policyState = useLoader(() => getBaselinePolicyApi(), []);
  const [policyOpen, setPolicyOpen] = useState(
    searchParams.get('baseline_policy') === '1'
  );

  // With a range in the top bar: the latest result of every device in that period
  const { hasDateRange, startTime, endTime, timeParams } = useDateRange();

  // One request: the latest result of every device. Search / status / group filter locally.
  const latest = useLoader(
    () => listDriftResultsApi({ latest_only: true, limit: 1000, ...timeParams }),
    [timeParams]
  );
  const all = useMemo(() => latest.data || [], [latest.data]);

  const counts = useMemo(() => {
    const c = { '': all.length, DRIFT_DETECTED: 0, NO_DRIFT: 0, PENDING: 0 };
    all.forEach((r) => {
      c[r.status] = (c[r.status] || 0) + 1;
    });
    return c;
  }, [all]);

  const footerInfo = useMemo(() => {
    const start = hasDateRange ? new Date(startTime) : Date.now() - DAY_MS;
    const end = hasDateRange ? new Date(endTime) : Infinity;
    let lastCheck = null;
    let newDrift = 0;
    all.forEach((r) => {
      const t = new Date(r.detected_at).getTime();
      if (!Number.isNaN(t) && (!lastCheck || t > lastCheck)) lastCheck = t;
      const changedTime = new Date(r.changed_at).getTime();
      if (r.status === 'DRIFT_DETECTED' && changedTime > start && changedTime <= end) newDrift += 1;
    });
    return { lastCheck, newDrift };
  }, [all, hasDateRange, startTime, endTime]);

  const groups = useMemo(
    () => [...new Set(all.map((r) => r.device_group).filter(Boolean))].sort(),
    [all]
  );

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all
      .filter((r) => !status || r.status === status)
      .filter((r) => !group || r.device_group === group)
      .filter(
        (r) =>
          !q ||
          [r.device_name, r.device_ip, r.device_group, r.vendor]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
      )
      .sort(
        (a, b) =>
          // drift first (newest first), then by name
          (b.status === 'DRIFT_DETECTED') - (a.status === 'DRIFT_DETECTED') ||
          (a.status === 'DRIFT_DETECTED'
            ? String(b.changed_at).localeCompare(String(a.changed_at))
            : 0) ||
          (a.device_name || '').localeCompare(b.device_name || '')
      );
  }, [all, search, status, group]);

  // Selected device: kept by device id across reloads; falls back to the first visible row
  const selected =
    rows.find((r) => r.device_id === selectedId) || rows[0] || null;
  const selectedDeviceId = selected?.device_id ?? null;
  // An older check picked from History belongs to one device and period only
  useEffect(() => {
    setHistoryPick(null);
  }, [selectedDeviceId, timeParams]);

  const select = (r) => {
    setSelectedId(r.device_id);
    setHistoryPick(null);
  };

  // History is loaded on demand for the selected device
  const historyDeviceId = view === 'history' ? selectedDeviceId : null;
  const history = useLoader(
    () =>
      historyDeviceId == null
        ? Promise.resolve([])
        : listDriftResultsApi({
            device_id: historyDeviceId,
            latest_only: false,
            limit: 100,
            ...timeParams,
          }),
    [historyDeviceId, timeParams]
  );

  const runForDevice = async (r) => {
    setRunning(r.device_id);
    try {
      const res = await runDriftApi(r.device_id);
      toast.success(
        `${r.device_name || r.device_ip}: ${res.change_summary || res.status}`
      );
      setHistoryPick(null);
      history.reload(true);
      await latest.reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Check failed'));
    } finally {
      setRunning(null);
    }
  };

  const runAll = async () => {
    setConfirmAll(false);
    setRunning('all');
    try {
      const res = await runDriftApi();
      toast.success(res.message || 'Check started');
      history.reload(true);
      // Background job: refresh a few times while it runs
      [5000, 15000, 30000].forEach((ms) =>
        setTimeout(() => latest.reload(true), ms)
      );
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start the check'));
    } finally {
      setRunning(null);
    }
  };

  const changeText = (r) =>
    r.status === 'DRIFT_DETECTED' ? (
      <span>
        <span className={styles.ok}>+{r.lines_added}</span>{' '}
        <span className={styles.bad}>-{r.lines_removed}</span>
      </span>
    ) : r.status === 'NO_DRIFT' ? (
      <span className={styles.ok}>✓ No change</span>
    ) : (
      <span className={styles.muted}>No baseline</span>
    );

  const shownResult = historyPick || selected;
  const emptyText = hasDateRange
    ? 'No device was checked in the selected period.'
    : 'No results yet. Enroll devices or run Check all.';
  const backupsHref = (r) => `/ncm/backups?device=${r.device_id}`;

  const detailBody = () => {
    if (!selected)
      return (
        <div className={driftStyles.state}>
          {latest.loading
            ? 'Loading…'
            : all.length
              ? 'Select a device on the left.'
              : emptyText}
        </div>
      );
    if (view === 'history')
      return (
        <DataTable
          className={styles.fillTable}
          columns={[
            { key: 'changed_at', label: 'Since' },
            { key: 'detected_at', label: 'Last checked' },
            { key: 'status', label: 'Status' },
            { key: 'change', label: 'Change' },
            { key: 'versions', label: 'Versions' },
          ]}
          data={history.error ? [] : history.data || []}
          isLoading={history.loading}
          keyExtractor={(r) => r.id}
          onRowClick={(r) => {
            setHistoryPick(r.id === selected.id ? null : r);
            setView('changes');
          }}
          emptyTitle={history.error ? 'Could not load history' : 'No history'}
          emptyMessage={history.error ? errorMessage(history.error) : ''}
          renderCell={(r, c) => {
            if (c.key === 'changed_at' || c.key === 'detected_at')
              return (
                <span className={styles.cellSub}>
                  {formatDateTime(r[c.key])}
                </span>
              );
            if (c.key === 'status') return <StatusBadge status={r.status} />;
            if (c.key === 'change') return changeText(r);
            return (
              <span className={clsx(styles.cellSub, styles.mono)}>
                {formatVersions(r)}
              </span>
            );
          }}
        />
      );
    // Changes view
    if (shownResult.status === 'DRIFT_DETECTED')
      return (
        <div className={clsx(styles.fillScroll, driftStyles.diffFill)}>
          <DiffView diff={shownResult.diff_text} emptyText="No diff stored." />
        </div>
      );
    return (
      <div className={styles.fillScroll}>
        <div className={driftStyles.state}>
          {shownResult.status === 'NO_DRIFT' ? (
            <>
              <Icon
                icon="lucide:check-circle-2"
                width={20}
                className={styles.ok}
              />
              <span>
                ✓ Latest backup v{shownResult.current_version_number} matches baseline
                v{shownResult.baseline_version_number}. Nothing changed (uptime /
                clock lines ignored).
              </span>
            </>
          ) : (
            <>
              <Icon
                icon="lucide:circle-dashed"
                width={20}
                className={styles.muted}
              />
              <span>
                {shownResult.change_summary || 'No baseline / backup to compare yet.'}{' '}
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => router.push(backupsHref(shownResult))}
                >
                  Open Backups →
                </button>
              </span>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <NcmPage
      title="Changes"
      adminNote="Only administrators can change baselines, check all devices or roll back."
      icon="lucide:git-compare"
      description="What differs between the latest backup of each device and its baseline, the version you trust."
      actions={
        <>
        <Button
          variant="secondary"
          onClick={() => setPolicyOpen(true)}
          title={
            policyState.data
              ? `Baseline policy: ${policyState.data.label}`
              : 'Baseline policy'
          }
        >
          <Icon icon="lucide:flag" width={15} /> Baseline:{' '}
          {POLICY_TEXT[policyState.data?.policy]?.short || '…'}
        </Button>
        <AdminOnly>
          <Button
            variant="primary"
            title="Compare the latest stored backup of every enrolled device with its baseline now (background). It does not take new backups: use Back up all in Backups to fetch fresh configurations."
            onClick={() => setConfirmAll(true)}
            disabled={Boolean(running)}
          >
            <Icon
              icon={running === 'all' ? 'lucide:loader-2' : 'lucide:scan-search'}
              width={15}
              className={running === 'all' ? 'spin' : undefined}
            />{' '}
            Check all
          </Button>
        </AdminOnly>
        </>
      }
      subheader={
        <div className={styles.subheaderEnd}>
          <div className={styles.chipRow}>
            {STATUS_CHIPS.map((c) => (
              <button
                key={c.key || 'all'}
                type="button"
                title={c.hint}
                className={clsx(
                  styles.chip,
                  status === c.key && styles.chipActive,
                  c.key === 'DRIFT_DETECTED' &&
                    counts.DRIFT_DETECTED > 0 &&
                    styles.chipWarn
                )}
                onClick={() => setStatus(c.key)}
              >
                {c.label} {counts[c.key] ?? 0}
              </button>
            ))}
          </div>
          {groups.length > 0 && (
            <FilterSelect
              value={group}
              onChange={(v) => setGroup(v || '')}
              options={groups.map((g) => ({ value: g, label: g }))}
              placeholder="Group"
            />
          )}
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search device, IP, group, vendor…"
          />
        </div>
      }
      footer={{
        status: (
          <>
            <FooterStat
              label={
                hasDateRange
                  ? 'changed in the selected period'
                  : 'changed in the last 24 h'
              }
              value={latest.data ? footerInfo.newDrift : null}
              tone={footerInfo.newDrift ? 'warn' : undefined}
              hint={`Devices whose configuration started to differ from the baseline in the ${hasDateRange ? 'selected period' : 'last 24 hours'}. Click to show changed devices.`}
              onClick={() => setStatus('DRIFT_DETECTED')}
            />
            {!hasDateRange && (
              <span
                title={
                  footerInfo.lastCheck
                    ? formatDateTime(footerInfo.lastCheck)
                    : undefined
                }
              >
                Last check{' '}
                {footerInfo.lastCheck ? timeAgo(footerInfo.lastCheck) : '—'}
              </span>
            )}
            {(search || status || group) && (
              <span>
                Showing {rows.length} of {all.length}
              </span>
            )}
          </>
        ),
        actions: (
          <RefreshButton loading={latest.loading} onClick={() => latest.reload()} />
        ),
      }}
    >
      {latest.error && (
        <div className={styles.notice}>
          Could not load the results: {errorMessage(latest.error)}
        </div>
      )}

      <div className={clsx(styles.backupSplit, driftStyles.split)}>
        {/* ── Devices ── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          <div className={styles.panelTitle}>
            <span>Devices</span>
            <span className={styles.cellSub}>{rows.length}</span>
          </div>
          <div className={styles.fillList}>
            {latest.loading && !latest.data ? (
              <span className={styles.muted}>Loading…</span>
            ) : rows.length === 0 ? (
              <span className={styles.muted}>
                {all.length
                  ? 'No device matches. Change the search or filter.'
                  : emptyText}
              </span>
            ) : (
              rows.map((r) => (
                <div
                  key={r.device_id}
                  className={clsx(
                    styles.listItem,
                    driftStyles.item,
                    getItemClass(r),
                    selected?.device_id === r.device_id && styles.listItemActive
                  )}
                  title={`${r.device_name || ''} (${r.device_ip})${r.device_group ? `\nGroup: ${r.device_group}` : ''}${r.vendor ? `\nVendor: ${r.vendor}` : ''}\n${formatVersions(r)}\n${r.change_summary || ''}`}
                  onClick={() => select(r)}
                >
                  <div className={styles.listItemMain}>
                    <div className={clsx(styles.cellMain, styles.ellipsis)}>
                      {r.device_name || `Device #${r.device_id}`}
                    </div>
                    <div
                      className={clsx(
                        styles.cellSub,
                        styles.mono,
                        styles.ellipsis
                      )}
                    >
                      {r.device_ip}
                      {r.device_group ? ` · ${r.device_group}` : ''}
                    </div>
                  </div>
                  <div className={styles.listItemMeta}>
                    <span className={styles.cellSub}>{changeText(r)}</span>
                    <span
                      className={styles.cellSub}
                      title={`Since ${formatDateTime(r.changed_at)} · last checked ${formatDateTime(r.detected_at)}`}
                    >
                      {hasDateRange
                        ? formatDateTime(r.changed_at)
                        : timeAgo(
                            r.status === 'DRIFT_DETECTED'
                              ? r.changed_at
                              : r.detected_at
                          )}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ── Selected device: what changed / history ── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          {selected && (
            <>
              <div className={driftStyles.detailHead}>
                <div className={styles.listItemMain}>
                  <div className={driftStyles.detailName}>
                    <span className={styles.ellipsis}>
                      {selected.device_name || `Device #${selected.device_id}`}
                    </span>
                    <StatusBadge status={selected.status} />
                  </div>
                  <div className={driftStyles.meta}>
                    <span className={styles.mono}>{selected.device_ip}</span>
                    {selected.device_group && (
                      <span>{selected.device_group}</span>
                    )}
                    {selected.vendor && <span>{selected.vendor}</span>}
                    <span className={styles.mono}>
                      {formatVersions(selected)}
                    </span>
                    <span title={formatDateTime(selected.detected_at)}>
                      {hasDateRange
                        ? `last checked ${formatDateTime(selected.detected_at)}`
                        : `checked ${timeAgo(selected.detected_at)}`}
                    </span>
                  </div>
                </div>
                <div className={driftStyles.detailActions}>
                  <WriterOnly>
                    <IconButton
                      icon="lucide:refresh-cw"
                      title="Re-check now (compares the latest stored backup with the baseline; does not log in to the device)"
                      spinning={running === selected.device_id}
                      disabled={Boolean(running)}
                      onClick={() => runForDevice(selected)}
                    />
                  </WriterOnly>
                  <Button
                    variant="secondary"
                    size="sm"
                    title="Open in Backups: accept the change by setting the new version as baseline, or compare versions"
                    onClick={() => router.push(backupsHref(selected))}
                  >
                    <Icon icon="lucide:archive" width={14} /> Backups
                  </Button>
                  {selected.status === 'DRIFT_DETECTED' && (
                    <AdminOnly>
                      <Button
                        variant="secondary"
                        size="sm"
                        title="Restore the baseline configuration on the device (Rollbacks asks for confirmation first)"
                        onClick={() =>
                          router.push(
                            `/ncm/jobs?tab=restores&device=${selected.device_id}${selected.baseline_config_version_id ? `&version=${selected.baseline_config_version_id}` : ''}`
                          )
                        }
                      >
                        <Icon icon="lucide:history" width={14} /> Roll back
                      </Button>
                    </AdminOnly>
                  )}
                </div>
              </div>
              <div className={styles.statusLine}>
                <div className={styles.segmented}>
                  <button
                    type="button"
                    className={clsx(
                      styles.segment,
                      view === 'changes' && styles.segmentActive
                    )}
                    onClick={() => setView('changes')}
                  >
                    What changed
                  </button>
                  <button
                    type="button"
                    className={clsx(
                      styles.segment,
                      view === 'history' && styles.segmentActive
                    )}
                    title="One row per change of state (repeat checks with the same result only move “Last checked”)"
                    onClick={() => setView('history')}
                  >
                    History
                  </button>
                </div>
                {view === 'changes' && shownResult.status === 'DRIFT_DETECTED' && (
                  <span className={styles.cellSub}>
                    {changeText(shownResult)} lines vs baseline v
                    {shownResult.baseline_version_number} · since{' '}
                    {formatDateTime(shownResult.changed_at)}
                  </span>
                )}
                {historyPick && view === 'changes' && (
                  <span className={clsx(styles.pill, styles.pillWarn)}>
                    Older check · {formatDateTime(historyPick.detected_at)}
                    <button
                      type="button"
                      className={styles.linkButton}
                      onClick={() => setHistoryPick(null)}
                    >
                      back to latest
                    </button>
                  </span>
                )}
                {view === 'history' && (
                  <span className={styles.cellSub}>
                    Click a row to see its diff
                  </span>
                )}
              </div>
            </>
          )}
          {detailBody()}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmAll}
        title="Check all devices for changes"
        message="The latest stored backup of every enrolled device is compared with its baseline, in the background."
        changes={[
          `${(!hasDateRange && all.length) || 'Every'} enrolled device${hasDateRange || all.length === 1 ? '' : 's'}: latest stored backup compared with the baseline`,
          'The results are updated; nothing is changed on any device',
          'No device is contacted; to fetch fresh configurations use Back up all in Backups',
        ]}
        confirmLabel="Check all"
        onConfirm={runAll}
        onClose={() => setConfirmAll(false)}
      />
      <BaselinePolicyDialog
        isOpen={policyOpen}
        onClose={() => setPolicyOpen(false)}
        info={policyState.data}
        onChanged={() => policyState.reload(true)}
      />
    </NcmPage>
  );
};

export default DriftDetection;
