'use client';

import { Button } from '@/components/ui/button';
import {
  listComplianceResultsApi,
  listPoliciesApi,
  runComplianceApi,
} from '@/networking/ncm/ncm-apis';
import { useDateRange } from '@/contexts/date-range';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  WriterOnly,
  DataTable,
  DevicePicker,
  FooterStat,
  FilterSelect,
  IconButton,
  NcmPage,
  StatusBadge,
  useLoader,
} from '../shared/components';
import { errorMessage, formatDateTime, timeAgo } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import local from './compliance.module.css';
import { EvaluateAllButton } from './evaluate-all';

/** Which devices pass or fail the rules. The rules are set in Settings > NCM Settings > Compliance Policies. */
const Compliance = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Links to this screen: ?device=ID, ?status=…, ?policy_id=…&rule_id=…
  const [resultsFilter, setResultsFilter] = useState(() => {
    const deviceId = Number(searchParams.get('device')) || null;
    const status = searchParams.get('status');
    if (!deviceId && status == null) return null;
    return {
      device_id: deviceId,
      policy_id: searchParams.get('policy_id'),
      rule_id: searchParams.get('rule_id'),
      status: status ?? '',
      key: 'url',
    };
  });
  const [refreshTick, setRefreshTick] = useState(0); // bumps when results may have changed

  // Totals per status: one small request.
  // Its single item is the newest result (ordered by evaluated_at desc) = "last evaluated".
  const { hasDateRange, startTime, endTime } = useDateRange();
  const timeParams = useMemo(
    () => (startTime ? { start_time: startTime, end_time: endTime } : {}),
    [startTime, endTime]
  );
  const summaryState = useLoader(
    () =>
      listComplianceResultsApi({
        latest_only: true,
        page_size: 1,
        ...timeParams,
      }),
    [timeParams]
  );
  const summary = summaryState.data?.summary || {};
  const statusCounts = summary.by_status || {};
  const lastEvaluated = summaryState.data?.items?.[0]?.evaluated_at;
  const refreshAll = () => {
    summaryState.reload(true);
    setRefreshTick((t) => t + 1);
  };

  const openResults = (f) => setResultsFilter({ ...f, key: Date.now() });

  // Before the first answer the numbers are unknown, not 0
  const isLoaded = Boolean(summaryState.data);
  const failingDevices = isLoaded ? summary.devices_failing || 0 : null;
  const page = {
    title: 'Compliance',
    icon: 'lucide:shield-check',
    description:
      "Checks the latest backup of every device against your rules. Nothing is changed on the devices.",
    actions: (
      <Button
        variant="secondary"
        title="Open the policies and rules in Settings"
        onClick={() => router.push('/settings/ncm/compliance-policies')}
      >
        <Icon icon="lucide:scroll-text" width={15} /> Policies
      </Button>
    ),
    footerStatus: summaryState.error ? (
      <span className={styles.bad}>
        {errorMessage(summaryState.error, 'Could not load the totals')}
      </span>
    ) : (
      <>
        <FooterStat
          value={isLoaded ? (summary.devices_evaluated ?? 0) : null}
          label="checked"
          hint={
            hasDateRange
              ? 'Devices with a result in the selected period. Click to list all results.'
              : 'Enrolled devices with a result for the active rules (latest check). Click to list all results.'
          }
          onClick={() => openResults({ status: '' })}
        />
        <FooterStat
          value={failingDevices}
          label="failing"
          tone={failingDevices ? 'bad' : isLoaded ? 'ok' : undefined}
          hint="Devices that fail at least one rule. Click to list them."
          onClick={() => openResults({ status: 'NON_COMPLIANT' })}
        />
        <FooterStat
          value={isLoaded ? statusCounts.NON_COMPLIANT || 0 : null}
          label="failing checks"
          tone={statusCounts.NON_COMPLIANT ? 'bad' : undefined}
          hint={
            isLoaded
              ? `Device × rule checks: ${statusCounts.NON_COMPLIANT || 0} failing, ${statusCounts.COMPLIANT || 0} passing${statusCounts.ERROR ? `, ${statusCounts.ERROR} errored` : ''}`
              : 'Loading…'
          }
        />
        {statusCounts.ERROR ? (
          <FooterStat
            value={statusCounts.ERROR}
            label="errors"
            tone="warn"
            hint="Checks that could not be evaluated (e.g. invalid pattern). Click to list them."
            onClick={() => openResults({ status: 'ERROR' })}
          />
        ) : null}
        {!isLoaded ? null : hasDateRange ? (
          <span>in the selected period</span>
        ) : (
          <span
            title={
              lastEvaluated
                ? `Newest result: ${formatDateTime(lastEvaluated)}. Compliance also runs automatically after every backup that finds a change.`
                : 'No device has been evaluated yet'
            }
          >
            {lastEvaluated
              ? `last evaluated ${timeAgo(lastEvaluated)}`
              : 'never evaluated'}
          </span>
        )}
      </>
    ),
  };

  return (
    <ComplianceResults
      key={resultsFilter?.key || 'all'}
      page={page}
      initial={resultsFilter}
      refreshTick={refreshTick}
      onEvaluated={() => summaryState.reload(true)}
      onEvaluatedAll={refreshAll}
      timeParams={timeParams}
    />
  );
};

// ── Results ─────────────────────────────────────────────────────────────────
const RESULT_CHIPS = [
  { key: 'NON_COMPLIANT', label: '✕ Failing' },
  { key: 'COMPLIANT', label: '✓ Passing' },
  { key: 'ERROR', label: 'Error' },
  { key: '', label: 'All' },
];
const VIEWS = [
  {
    key: 'device',
    label: 'By device',
    hint: 'One row per device with the rules it fails (or passes)',
  },
  { key: 'checks', label: 'All checks', hint: 'One row per device × rule' },
];
const SEVERITY_RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const STATUS_PILL = {
  NON_COMPLIANT: styles.pillBad,
  COMPLIANT: styles.pillOk,
  ERROR: styles.pillWarn,
};
const MAX_GROUP_PAGES = 10; // "By device" loads up to 10 × 500 checks

/** Short, readable outcome of one check (the full message / pattern is in the hover). */
const getResultDetail = (r) => {
  const found =
    r.actual_value && !['Not found', 'No match'].includes(r.actual_value) ? r.actual_value : null;
  if (r.status === 'ERROR') return 'Could not evaluate (see hover)';
  // Without a value to compare, expected_value holds the pattern: "Must match: …",
  // "Must NOT match: …" or "Regex pattern: …"
  if (r.expected_value && !/^(Must (NOT )?match|Regex pattern):/.test(r.expected_value))
    return r.status === 'COMPLIANT'
      ? `${r.expected_value} as expected`
      : `Expected ${r.expected_value}, found ${found || 'nothing'}`;
  const forbidden =
    /MUST_NOT_EXIST/.test(r.message || '') ||
    /^Must NOT match:/.test(r.expected_value || '');
  if (r.status === 'COMPLIANT')
    return forbidden ? 'Not present' : found ? `Found: ${found}` : 'Present';
  return forbidden
    ? `Found: ${found || 'forbidden line'}`
    : 'Required line is missing';
};
const getResultHint = (r) =>
  `${r.rule_name || `Rule #${r.rule_id}`} · ${(r.severity || '?').toLowerCase()} severity · policy ${r.policy_name || `#${r.policy_id}`}\n${getResultDetail(r)}${r.message ? `\n${r.message}` : ''}`;

/** Results of the current filters grouped per device, worst first. */
const groupByDevice = (items) => {
  const map = new Map();
  items.forEach((r) => {
    let g = map.get(r.device_id);
    if (!g) {
      g = {
        device_id: r.device_id,
        device_name: r.device_name,
        device_ip: r.device_ip,
        rows: [],
        fail: 0,
        pass: 0,
        err: 0,
        last: r.evaluated_at,
        since: r.created_at,
      };
      map.set(r.device_id, g);
    }
    g.rows.push(r);
    if (r.status === 'NON_COMPLIANT') g.fail += 1;
    else if (r.status === 'COMPLIANT') g.pass += 1;
    else g.err += 1;
    if (r.evaluated_at > g.last) g.last = r.evaluated_at;
    if (r.created_at > g.since) g.since = r.created_at;
  });
  const rank = { NON_COMPLIANT: 0, ERROR: 1, COMPLIANT: 2 };
  return [...map.values()]
    .map((g) => ({
      ...g,
      rows: g.rows.sort(
        (a, b) =>
          rank[a.status] - rank[b.status] ||
          (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0)
      ),
      worst: Math.max(
        0,
        ...g.rows
          .filter((r) => r.status === 'NON_COMPLIANT')
          .map((r) => SEVERITY_RANK[r.severity] || 0)
      ),
    }))
    .sort(
      (a, b) =>
        b.fail - a.fail ||
        b.worst - a.worst ||
        b.err - a.err ||
        String(a.device_name || a.device_ip).localeCompare(
          String(b.device_name || b.device_ip)
        )
    );
};

/** Compact pager for the page footer: "51–59 of 59  ‹ 2/2 ›  50 / page". */
const FooterPager = ({ page, pageSize, total, onPage, onPageSize }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <span className={local.pager}>
      <span className={styles.muted}>
        {total ? (page - 1) * pageSize + 1 : 0}–
        {Math.min(page * pageSize, total)} of {total}
      </span>
      <IconButton
        icon="lucide:chevron-left"
        title="Previous page"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      />
      <span>
        {page}/{pages}
      </span>
      <IconButton
        icon="lucide:chevron-right"
        title="Next page"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      />
      <select
        className={local.pagerSelect}
        value={pageSize}
        aria-label="Rows per page"
        onChange={(e) => onPageSize(Number(e.target.value))}
      >
        {[25, 50, 100, 200].map((n) => (
          <option key={n} value={n}>
            {n} / page
          </option>
        ))}
      </select>
    </span>
  );
};

const ComplianceResults = ({
  page: frame,
  initial,
  refreshTick,
  onEvaluated,
  onEvaluatedAll,
  timeParams,
}) => {
  const hasDateRange = Boolean(timeParams.start_time);
  const router = useRouter();
  const [filters, setFilters] = useState({
    device_id: initial?.device_id || null,
    policy_id: initial?.policy_id || '',
    rule_id: initial?.rule_id || '',
    status: initial ? initial.status || '' : 'NON_COMPLIANT',
  });
  const [view, setView] = useState('device');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [runningDevice, setRunningDevice] = useState(null); // device id being evaluated

  const { data: policyList } = useLoader(
    () => listPoliciesApi({ active: true, page_size: 500 }),
    []
  );
  const policies = policyList?.items || [];

  useEffect(() => setPage(1), [timeParams]);

  // The latest result per device and rule, now or in the period; totals come with the response.
  // "By device" needs every matching check to group them, so it loads all pages (≤ 5000).
  const { data, loading, error, reload } = useLoader(async () => {
    const query = { ...filters, ...timeParams, latest_only: true };
    if (view === 'checks')
      return listComplianceResultsApi({ ...query, page, page_size: pageSize });
    const first = await listComplianceResultsApi({
      ...query,
      page: 1,
      page_size: 500,
    });
    let items = first.items || [];
    for (let p = 2; items.length < first.total && p <= MAX_GROUP_PAGES; p++) {
      const next = await listComplianceResultsApi({
        ...query,
        page: p,
        page_size: 500,
      });
      if (!next.items?.length) break;
      items = items.concat(next.items);
    }
    return { ...first, items };
  }, [filters, timeParams, view, page, pageSize]);
  // Evaluate all (footer) finished in the background: refresh quietly
  useEffect(() => {
    if (refreshTick) reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const items = data?.items || [];
  const total = data?.total || 0;
  const statusCounts = data?.summary?.by_status || {};
  const checksInScope = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const groups = useMemo(
    () => (view === 'device' ? groupByDevice(items) : []),
    [items, view]
  );
  const set = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };
  const getRuleName =
    (initial?.rule_id === filters.rule_id && initial?.rule_name) ||
    items.find((r) => String(r.rule_id) === String(filters.rule_id))?.rule_name;
  const showDevice = (id) => {
    setFilters((f) => ({ ...f, device_id: id, status: '' }));
    setView('checks');
    setPage(1);
  };

  const runDevice = async (id) => {
    setRunningDevice(id);
    try {
      const res = await runComplianceApi(id);
      const errorText = res.errors ? `, ${res.errors} errored` : '';
      toast[res.non_compliant || res.errors ? 'warning' : 'success'](
        `${res.compliant} passing, ${res.non_compliant} failing${errorText} of ${res.total_rules_evaluated} rules`
      );
      reload(true);
      onEvaluated?.();
    } catch (e) {
      toast.error(errorMessage(e, 'Evaluation failed'));
    } finally {
      setRunningDevice(null);
    }
  };
  const backupsLink = (id) => router.push(`/ncm/backups?device=${id}`);

  const emptyMessage = error
    ? errorMessage(error)
    : !policies.length
      ? 'No active policy yet. An administrator adds one with Policies.'
      : !checksInScope
        ? hasDateRange
          ? 'Nothing was evaluated for these filters in the selected period.'
          : 'Nothing evaluated for these filters yet. Use Evaluate all.'
        : filters.status === 'NON_COMPLIANT'
          ? '✓ Nothing failing for these filters.'
          : 'No result matches these filters.';
  const emptyTitle = error
    ? 'Could not load results'
    : filters.status === 'NON_COMPLIANT' && checksInScope
      ? 'All passing'
      : 'No results';

  const filterBar = (
    <>
      <div className={styles.segmented} role="group" aria-label="View">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            title={v.hint}
            className={clsx(
              styles.segment,
              view === v.key && styles.segmentActive
            )}
            onClick={() => {
              setView(v.key);
              setPage(1);
            }}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div className={styles.chipRow}>
        {RESULT_CHIPS.filter(
          (c) => c.key !== 'ERROR' || statusCounts.ERROR || filters.status === 'ERROR'
        ).map((c) => (
          <button
            key={c.key || 'all'}
            type="button"
            className={clsx(
              styles.chip,
              filters.status === c.key && styles.chipActive,
              c.key === 'NON_COMPLIANT' && statusCounts.NON_COMPLIANT && styles.chipWarn
            )}
            title="Device × rule checks with this result (current filters)"
            onClick={() => set('status', c.key)}
          >
            {c.label} {c.key ? (statusCounts[c.key] ?? 0) : checksInScope}
          </button>
        ))}
      </div>
      {filters.rule_id && (
        <button
          type="button"
          className={clsx(styles.chip, styles.chipActive)}
          title="Showing one rule only. Click to show all rules."
          onClick={() => set('rule_id', '')}
        >
          Rule: {getRuleName || `#${filters.rule_id}`} ✕
        </button>
      )}
      {policies.length > 1 && (
        <FilterSelect
          value={filters.policy_id}
          onChange={(v) => set('policy_id', v || '')}
          options={policies.map((p) => ({ value: String(p.id), label: p.name }))}
          placeholder="Policy"
        />
      )}
      <div className={styles.toolbarField}>
        <DevicePicker
          value={filters.device_id}
          onChange={(v) => set('device_id', v)}
          activeOnly
          placeholder="All devices"
        />
      </div>
    </>
  );

  const footerActions = (
    <>
      {view === 'checks' && total > 0 && (
        <FooterPager
          page={page}
          pageSize={pageSize}
          total={total}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      )}
      {view === 'device' && total > items.length && (
        <span
          className={styles.warn}
          title="Narrow the filters (policy, rule or device) or use All checks to page through everything"
        >
          ⚠ first {items.length} of {total} checks grouped
        </span>
      )}
      {filters.device_id && (
        <WriterOnly>
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(runningDevice)}
            title="Check the selected device against all active policies now (reads its latest backup only)"
            onClick={() => runDevice(filters.device_id)}
          >
            <Icon
              icon={runningDevice ? 'lucide:loader-2' : 'lucide:play'}
              width={13}
              className={runningDevice ? 'spin' : undefined}
            />{' '}
            Evaluate device
          </Button>
        </WriterOnly>
      )}
    </>
  );

  const deviceCell = (r) => (
    <div title={`${r.device_name || ''} (${r.device_ip || '?'})`}>
      <div className={clsx(styles.cellMain, styles.ellipsis)}>
        {r.device_name || `Device #${r.device_id}`}
      </div>
      <div className={clsx(styles.cellSub, styles.mono)}>{r.device_ip}</div>
    </div>
  );
  const deviceActions = (id) => (
    <div className={clsx(styles.rowActions, styles.noWrap)}>
      <WriterOnly>
        <IconButton
          icon="lucide:play"
          title="Evaluate this device now (reads its latest backup only)"
          spinning={runningDevice === id}
          disabled={Boolean(runningDevice)}
          onClick={() => runDevice(id)}
        />
      </WriterOnly>
      <IconButton
        icon="lucide:archive"
        title="Open this device's configuration backups"
        onClick={() => backupsLink(id)}
      />
    </div>
  );

  return (
    <NcmPage
      title={frame.title}
      adminNote="Only administrators can evaluate all devices."
      icon={frame.icon}
      description={frame.description}
      actions={frame.actions}
      subheader={<div className={styles.subheaderEnd}>{filterBar}</div>}
      footer={{
        status: frame.footerStatus,
        actions: (
          <>
            {footerActions}
            <EvaluateAllButton onEvaluated={onEvaluatedAll} />
          </>
        ),
      }}
    >
      <div className={local.tableFill}>
        {view === 'device' ? (
          <DataTable
            className={clsx(styles.fillTable, local.grow)}
            columns={[
              { key: 'device', label: 'Device' },
              { key: 'result', label: 'Result' },
              { key: 'rules', label: 'Rules' },
              { key: 'checked', label: hasDateRange ? 'Since' : 'Checked' },
              { key: 'actions', label: '', align: 'right' },
            ]}
            data={groups}
            isLoading={loading}
            keyExtractor={(g) => g.device_id}
            onRowClick={(g) => showDevice(g.device_id)}
            emptyTitle={emptyTitle}
            emptyMessage={emptyMessage}
            renderCell={(g, c) => {
              switch (c.key) {
                case 'device':
                  return deviceCell(g);
                case 'result':
                  return g.fail ? (
                    <span
                      className={clsx(styles.bad, styles.noWrap)}
                      title={`${g.fail} rule(s) failing on this device`}
                    >
                      ✕ {g.fail} failing
                    </span>
                  ) : g.err ? (
                    <span className={styles.warn}>⚠ {g.err} error</span>
                  ) : (
                    <span className={styles.ok}>✓ {g.pass} passing</span>
                  );
                case 'rules':
                  return (
                    <div className={local.rulePills}>
                      {g.rows.slice(0, 5).map((r) => (
                        <span
                          key={r.id}
                          className={clsx(
                            styles.pill,
                            STATUS_PILL[r.status],
                            local.rulePill
                          )}
                          title={getResultHint(r)}
                        >
                          {r.rule_name || `Rule #${r.rule_id}`}
                        </span>
                      ))}
                      {g.rows.length > 5 && (
                        <span
                          className={styles.pill}
                          title={g.rows
                            .slice(5)
                            .map((r) => `${r.rule_name}: ${getResultDetail(r)}`)
                            .join('\n')}
                        >
                          +{g.rows.length - 5}
                        </span>
                      )}
                    </div>
                  );
                case 'checked':
                  return (
                    <span
                      className={clsx(styles.cellSub, styles.noWrap)}
                      title={`Last checked ${formatDateTime(g.last)}`}
                    >
                      {hasDateRange ? formatDateTime(g.since) : timeAgo(g.last)}
                    </span>
                  );
                default:
                  return deviceActions(g.device_id);
              }
            }}
          />
        ) : (
          <DataTable
            className={clsx(styles.fillTable, local.grow)}
            columns={[
              { key: 'device', label: 'Device' },
              { key: 'rule', label: 'Rule' },
              { key: 'status', label: 'Result' },
              { key: 'message', label: 'Details' },
              { key: 'evaluated_at', label: hasDateRange ? 'Since' : 'Checked' },
              { key: 'actions', label: '', align: 'right' },
            ]}
            data={items}
            isLoading={loading}
            keyExtractor={(r) => r.id}
            emptyTitle={emptyTitle}
            emptyMessage={emptyMessage}
            renderCell={(r, c) => {
              switch (c.key) {
                case 'device':
                  return filters.device_id ? (
                    deviceCell(r)
                  ) : (
                    <button
                      type="button"
                      className={local.cellButton}
                      title="Show only this device"
                      onClick={() => showDevice(r.device_id)}
                    >
                      {deviceCell(r)}
                    </button>
                  );
                case 'rule':
                  return (
                    <span
                      title={`Severity: ${(r.severity || '?').toLowerCase()}\nPolicy: ${r.policy_name || r.policy_id}`}
                    >
                      {r.rule_name || `Rule #${r.rule_id}`}
                    </span>
                  );
                case 'status':
                  return <StatusBadge status={r.status} />;
                case 'message':
                  return (
                    <span
                      className={clsx(
                        styles.cellSub,
                        styles.ellipsis,
                        r.status === 'NON_COMPLIANT' && styles.bad
                      )}
                      style={{ display: 'block', maxWidth: 420 }}
                      title={r.message || ''}
                    >
                      {getResultDetail(r)}
                    </span>
                  );
                case 'evaluated_at':
                  return (
                    <span
                      className={clsx(styles.cellSub, styles.noWrap)}
                      title={`Last checked ${formatDateTime(r.evaluated_at)}\nThis result since ${formatDateTime(r.created_at)}`}
                    >
                      {hasDateRange
                        ? formatDateTime(r.created_at)
                        : timeAgo(r.evaluated_at)}
                    </span>
                  );
                default:
                  return deviceActions(r.device_id);
              }
            }}
          />
        )}
      </div>
    </NcmPage>
  );
};

export default Compliance;
