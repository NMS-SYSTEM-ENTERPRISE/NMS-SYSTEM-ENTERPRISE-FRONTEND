'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import {
  createPolicyApi,
  createRuleApi,
  disablePolicyApi,
  disableRuleApi,
  getDeviceFilterOptionsApi,
  listComplianceResultsApi,
  listPoliciesApi,
  listRulesApi,
  runComplianceApi,
  updatePolicyApi,
  updateRuleApi,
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
  DevicePicker,
  FooterStat,
  FilterSelect,
  FormRow,
  IconButton,
  NcmPage,
  PageTabs,
  SearchBox,
  StatusBadge,
  useDeviceNames,
  useLoader,
} from '../shared/components';
import { errorMessage, formatDateTime, timeAgo } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import local from './compliance.module.css';
import {
  filtersToForm,
  mergeOptions,
  splitIps,
  TargetPreview,
  getTargetProblem,
} from '../schedules';

/** Who a policy checks: every enrolled device, one device, or devices matching filters. */
const TARGET_MODES = [
  { value: 'ALL', label: 'All devices', scope: 'GLOBAL' },
  { value: 'DEVICE', label: 'One device', scope: 'DEVICE' },
  {
    value: 'FILTER',
    label: 'Devices by type / group / vendor / IP',
    scope: 'DEVICE_FILTER',
  },
];
const policyToForm = (p) => ({
  ...p,
  target_mode: p.target_device_id
    ? 'DEVICE'
    : p.target_filters
      ? 'FILTER'
      : 'ALL',
  device_id: p.target_device_id || null,
  ...filtersToForm(p.target_filters),
});
/** The policy form in the shape TargetPreview / getTargetProblem expect (schedule targets). */
const previewForm = (f) => ({
  ...f,
  schedule_scope: TARGET_MODES.find((m) => m.value === f.target_mode)?.scope,
});

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const SEVERITY_OPTIONS = SEVERITIES.map((s) => ({
  value: s,
  label: s[0] + s.slice(1).toLowerCase(),
}));
const RULE_TYPES = [
  {
    value: 'MUST_EXIST',
    label: 'Must exist',
    hint: 'Pattern (regex) must match at least one line',
  },
  {
    value: 'MUST_NOT_EXIST',
    label: 'Must not exist',
    hint: 'Pattern (regex) must not match any line',
  },
  {
    value: 'REGEX_MATCH',
    label: 'Regex match',
    hint: 'Configuration must match the regular expression',
  },
  {
    value: 'VALUE_MATCH',
    label: 'Value match',
    hint: 'First capture group of the pattern must equal the expected value',
  },
];
const getRuleTypeLabel = (t) => RULE_TYPES.find((x) => x.value === t)?.label || t;

/** One-click examples for the rule form (fill the fields; nothing is saved until Save). */
const RULE_EXAMPLES = [
  {
    name: 'SSH v2 enabled',
    rule_type: 'MUST_EXIST',
    pattern: '^ip ssh( protocol| version) 2',
    severity: 'HIGH',
    description: 'Management access must use SSH version 2.',
  },
  {
    name: 'Telnet server disabled',
    rule_type: 'MUST_NOT_EXIST',
    pattern: '^ip telnet server enable',
    severity: 'HIGH',
    description: 'Telnet sends passwords in clear text.',
  },
  {
    name: "No 'public' SNMP community",
    rule_type: 'MUST_NOT_EXIST',
    pattern: '^snmp-server community "?public"?(\\s|$)',
    severity: 'CRITICAL',
    description: "The default SNMP community 'public' must not be configured.",
  },
  {
    name: 'NTP / SNTP server configured',
    rule_type: 'MUST_EXIST',
    pattern: '^(ntp|sntp) server',
    severity: 'MEDIUM',
    description: 'Clocks must be synchronised for correct logs.',
  },
  {
    name: 'Timezone is IST',
    rule_type: 'VALUE_MATCH',
    pattern: '^clock timezone.*zone (\\S+)',
    expected_value: 'IST',
    severity: 'LOW',
    description: 'Devices use the IST timezone.',
  },
];

const TABS = [
  {
    key: 'policies',
    label: 'Policies',
    hint: 'WHAT to check: policies are groups of rules',
    icon: 'lucide:scroll-text',
  },
  {
    key: 'results',
    label: 'Results',
    hint: 'WHICH devices pass or fail the rules (latest check)',
    icon: 'lucide:clipboard-check',
  },
];

/** One Compliance screen: Policies tab (rules) + Results tab (which devices pass/fail).
 *  Opens on Results; ?tab=policies opens Policies. */
const Compliance = () => {
  const searchParams = useSearchParams();
  // Deep links: /ncm/compliance?device=ID (that device's results), ?tab=results|policies&status=…
  const urlDevice = Number(searchParams.get('device')) || null;
  const urlTab = searchParams.get('tab');
  const [tab, setTab] = useState(
    urlDevice || urlTab === 'results' || searchParams.get('status') != null
      ? 'results'
      : urlTab === 'policies'
        ? 'policies'
        : 'results'
  );
  const [resultsFilter, setResultsFilter] = useState(() =>
    urlDevice || searchParams.get('status') != null
      ? {
          device_id: urlDevice,
          status:
            searchParams.get('status') ?? (urlDevice ? '' : 'NON_COMPLIANT'),
          key: 'url',
        }
      : null
  );
  const [newPolicyRequest, setNewPolicyRequest] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0); // bumps when results may have changed

  // Latest-state totals (per policy / rule / status): one small request shared by both tabs.
  // Its single item is the newest result (ordered by evaluated_at desc) = "last evaluated".
  // The Results tab follows the range in the top bar, the policies are always the current ones.
  const { hasDateRange, startTime, endTime } = useDateRange({
    enabled: tab === 'results',
  });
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

  const openResults = (f) => {
    setResultsFilter({ ...f, key: Date.now() });
    setTab('results');
  };
  const switchTab = (key) => {
    setResultsFilter(null);
    setTab(key);
  };

  const runAll = async () => {
    setConfirmAll(false);
    setRunningAll(true);
    try {
      const res = await runComplianceApi();
      toast.success(
        res.message ||
          'Evaluation started for all devices (background). Results refresh automatically.'
      );
      [5000, 15000, 30000].forEach((ms) => setTimeout(refreshAll, ms));
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start the evaluation'));
    } finally {
      setRunningAll(false);
    }
  };

  const failingDevices = summary.devices_failing || 0;
  const page = {
    title: 'Compliance',
    icon: 'lucide:shield-check',
    description:
      "Checks the latest backup of every device against your rules. Nothing is changed on the devices.",
    actions: (
      <AdminOnly>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setNewPolicyRequest(true);
            setTab('policies');
          }}
        >
          <Icon icon="lucide:plus" width={14} /> New policy
        </Button>
      </AdminOnly>
    ),
    tabs: <PageTabs tabs={TABS} value={tab} onChange={switchTab} />,
    footerStatus: summaryState.error ? (
      <span className={styles.bad}>
        {errorMessage(summaryState.error, 'Could not load the totals')}
      </span>
    ) : (
      <>
        <FooterStat
          value={summary.devices_evaluated ?? 0}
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
          tone={failingDevices ? 'bad' : 'ok'}
          hint="Devices that fail at least one rule. Click to list them."
          onClick={() => openResults({ status: 'NON_COMPLIANT' })}
        />
        <FooterStat
          value={statusCounts.NON_COMPLIANT || 0}
          label="failing checks"
          tone={statusCounts.NON_COMPLIANT ? 'bad' : undefined}
          hint={`Device × rule checks: ${statusCounts.NON_COMPLIANT || 0} failing, ${statusCounts.COMPLIANT || 0} passing${statusCounts.ERROR ? `, ${statusCounts.ERROR} errored` : ''}`}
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
        {hasDateRange ? (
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
    evaluateAll: (
      <AdminOnly>
        <Button
          variant="secondary"
          size="sm"
          disabled={runningAll}
          title="Check every enrolled device against all active policies now (background, read-only)"
          onClick={() => setConfirmAll(true)}
        >
          <Icon
            icon={runningAll ? 'lucide:loader-2' : 'lucide:play'}
            width={13}
            className={runningAll ? 'spin' : undefined}
          />{' '}
          Evaluate all
        </Button>
      </AdminOnly>
    ),
  };

  return (
    <>
      {tab === 'policies' ? (
        <PoliciesTab
          page={page}
          summary={summary}
          reloadSummary={() => summaryState.reload(true)}
          openResults={openResults}
          newPolicyRequest={newPolicyRequest}
          onNewPolicyHandled={() => setNewPolicyRequest(false)}
        />
      ) : (
        <ResultsTab
          key={resultsFilter?.key || 'all'}
          page={page}
          initial={resultsFilter}
          refreshTick={refreshTick}
          onEvaluated={() => summaryState.reload(true)}
          timeParams={timeParams}
        />
      )}
      <ConfirmDialog
        isOpen={confirmAll}
        title="Evaluate all devices"
        message="All active policies are checked against every enrolled device's latest backup."
        changes={[
          'Runs in the background; the counts refresh automatically',
          'Reads stored backups only: nothing is sent to or changed on the devices',
        ]}
        confirmLabel="Evaluate all"
        onConfirm={runAll}
        onClose={() => setConfirmAll(false)}
      />
    </>
  );
};

/** Page frame for one tab: shared header + tabs + footer totals, tab-specific filters/actions. */
const CompliancePage = ({ page, filters, footerActions, children }) => (
  <NcmPage
    title={page.title}
    adminNote="Only administrators can change policies and rules or evaluate all devices."
    icon={page.icon}
    description={page.description}
    actions={page.actions}
    subheader={
      <>
        {page.tabs}
        {filters && <div className={styles.subheaderEnd}>{filters}</div>}
      </>
    }
    footer={{
      status: page.footerStatus,
      actions: (
        <>
          {footerActions}
          {page.evaluateAll}
        </>
      ),
    }}
  >
    {children}
  </NcmPage>
);
/** "✕ 8 / 105" (devices failing / evaluated) on a policy; click opens the failing devices. */
const PolicyCount = ({ c, onClick }) => {
  if (!c?.devices_evaluated)
    return (
      <span className={styles.muted} title="Not evaluated yet">
        —
      </span>
    );
  const failCount = c.devices_failing || 0;
  return (
    <button
      type="button"
      className={clsx(styles.pill, failCount ? styles.pillBad : styles.pillOk)}
      title={`${failCount} of ${c.devices_evaluated} devices fail this policy${failCount ? '. Click to see them in Results.' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        if (failCount) onClick();
      }}
    >
      {failCount ? `✕ ${failCount} / ${c.devices_evaluated}` : `✓ ${c.devices_evaluated}`}
    </button>
  );
};

// ── Policies & rules ────────────────────────────────────────────────────────
const PoliciesTab = ({
  page,
  summary,
  reloadSummary,
  openResults,
  newPolicyRequest,
  onNewPolicyHandled,
}) => {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('true'); // 'true' | 'false' | ''
  const [selectedId, setSelectedId] = useState(null);
  const [policyForm, setPolicyForm] = useState(null);
  const [ruleForm, setRuleForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [disable, setDisable] = useState(null); // {policy} | {policy, rule}
  const deviceNames = useDeviceNames();

  // All policies once; search / status filter locally (policies are few)
  const policiesState = useLoader(
    () => listPoliciesApi({ page_size: 500 }),
    []
  );
  const allPolicies = policiesState.data?.items || [];
  const activeCount = allPolicies.filter((p) => p.active).length;
  const policies = useMemo(() => {
    const q = search.toLowerCase();
    return allPolicies
      .filter((p) => activeFilter === '' || String(p.active) === activeFilter)
      .filter(
        (p) =>
          !q ||
          [p.name, p.description]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(q))
      );
  }, [allPolicies, search, activeFilter]);
  const selected = allPolicies.find((p) => p.id === selectedId);
  useEffect(() => {
    if (!policies.some((p) => p.id === selectedId) && policies.length)
      setSelectedId(policies[0].id);
  }, [policies, selectedId]);

  const rulesState = useLoader(
    () =>
      selectedId
        ? listRulesApi(selectedId, { page_size: 500 })
        : Promise.resolve({ items: [] }),
    [selectedId]
  );
  const rules = rulesState.data?.items || [];

  const newPolicy = () =>
    setPolicyForm(
      policyToForm({
        name: '',
        description: '',
        severity: 'MEDIUM',
        target_device_id: null,
        target_filters: null,
      })
    );
  // Device types / groups / vendors for the policy form (loaded once)
  const { data: filterOptions } = useLoader(
    () => getDeviceFilterOptionsApi(),
    []
  );
  const setPolicyField = (k, v) => setPolicyForm((f) => ({ ...f, [k]: v }));
  // "New policy" in the page header (may arrive from the Results tab)
  useEffect(() => {
    if (!newPolicyRequest) return;
    newPolicy();
    onNewPolicyHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newPolicyRequest]);

  const savePolicy = async () => {
    if (!policyForm.name.trim()) return toast.error('Policy name is required');
    const problem =
      policyForm.target_mode !== 'ALL' &&
      getTargetProblem(previewForm(policyForm));
    if (problem) return toast.error(problem);
    setSaving(true);
    const mode = policyForm.target_mode;
    const body = {
      name: policyForm.name.trim(),
      description: policyForm.description || null,
      severity: policyForm.severity,
      target_device_id: mode === 'DEVICE' ? policyForm.device_id : null,
      target_filters:
        mode === 'FILTER'
          ? {
              device_types: policyForm.filter_types || [],
              device_groups: policyForm.filter_groups || [],
              vendors: policyForm.filter_vendors || [],
              ip_addresses: splitIps(policyForm.filter_ips),
            }
          : null,
    };
    try {
      const res = policyForm.id
        ? await updatePolicyApi({
            policy_id: policyForm.id,
            ...body,
            target_device_id: body.target_device_id || 0,
          })
        : await createPolicyApi(body);
      toast.success(`Policy "${res.name}" saved`);
      setPolicyForm(null);
      setSelectedId(res.id);
      policiesState.reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the policy failed'));
    } finally {
      setSaving(false);
    }
  };

  const saveRule = async () => {
    if (!ruleForm.name.trim() || !ruleForm.pattern.trim())
      return toast.error('Rule name and pattern are required');
    if (ruleForm.rule_type === 'VALUE_MATCH' && !ruleForm.expected_value)
      return toast.error('Value match rules need an expected value');
    // The pattern is validated server-side with Python's `re`.
    setSaving(true);
    const body = {
      name: ruleForm.name.trim(),
      description: ruleForm.description || null,
      rule_type: ruleForm.rule_type,
      pattern: ruleForm.pattern,
      expected_value:
        ruleForm.rule_type === 'VALUE_MATCH'
          ? ruleForm.expected_value || null
          : null,
      severity: ruleForm.severity,
    };
    try {
      if (ruleForm.id)
        await updateRuleApi({
          policy_id: selectedId,
          rule_id: ruleForm.id,
          ...body,
        });
      else await createRuleApi(selectedId, body);
      toast.success(
        `Rule "${body.name}" saved. Click Evaluate all (bottom right) to check every device against it.`
      );
      setRuleForm(null);
      rulesState.reload(true);
      reloadSummary();
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the rule failed'));
    } finally {
      setSaving(false);
    }
  };

  const disableItem = async () => {
    try {
      if (disable.rule)
        await disableRuleApi(disable.policy.id, disable.rule.id);
      else await disablePolicyApi(disable.policy.id);
      toast.success(
        disable.rule ? 'Rule disabled' : 'Policy and its rules disabled'
      );
      policiesState.reload(true);
      rulesState.reload(true);
      reloadSummary();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDisable(null);
    }
  };

  const ruleType = RULE_TYPES.find((t) => t.value === ruleForm?.rule_type);
  const targetName = (p) =>
    p.target_device_id
      ? deviceNames[p.target_device_id]?.name || `Device #${p.target_device_id}`
      : p.target_summary || 'All devices';

  const filters = (
    <>
      <div className={styles.chipRow}>
        {[
          ['true', 'Active'],
          ['false', 'Disabled'],
          ['', 'All'],
        ].map(([v, label]) => (
          <button
            key={label}
            type="button"
            className={clsx(
              styles.chip,
              activeFilter === v && styles.chipActive
            )}
            onClick={() => setActiveFilter(v)}
          >
            {label}{' '}
            {v === ''
              ? allPolicies.length
              : allPolicies.filter((p) => String(p.active) === v).length}
          </button>
        ))}
      </div>
      <div className={local.search}>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search policies…"
        />
      </div>
    </>
  );

  return (
    <CompliancePage page={page} filters={filters}>
      <div className={styles.backupSplit}>
        {/* ── Policy list ─────────────────────────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          <div className={styles.panelTitle}>
            <span>
              Policies{' '}
              <span className={styles.cellSub}>({activeCount} active)</span>
            </span>
            <AdminOnly>
              <IconButton
                icon="lucide:plus"
                title="New policy"
                onClick={newPolicy}
              />
            </AdminOnly>
          </div>
          <div className={styles.fillList}>
            {policiesState.loading && !allPolicies.length && (
              <span className={styles.muted}>Loading…</span>
            )}
            {policiesState.error && (
              <span className={styles.bad}>
                {errorMessage(policiesState.error, 'Could not load policies')}
              </span>
            )}
            {!policiesState.loading &&
              !policiesState.error &&
              !policies.length && (
                <span className={styles.muted}>
                  {allPolicies.length
                    ? 'No policy matches.'
                    : 'No policies yet. Create one to start checking devices.'}
                </span>
              )}
            {policies.map((p) => (
              <div
                key={p.id}
                className={clsx(
                  styles.listItem,
                  p.id === selectedId && styles.listItemActive
                )}
                title={`${p.name} (${p.severity.toLowerCase()} severity)\nApplies to: ${targetName(p)}${p.description ? `\n${p.description}` : ''}`}
                onClick={() => setSelectedId(p.id)}
              >
                <div className={styles.listItemMain}>
                  <div className={clsx(styles.cellMain, styles.ellipsis)}>
                    {p.name}
                  </div>
                  <div className={clsx(styles.cellSub, styles.ellipsis)}>
                    {targetName(p)}
                  </div>
                </div>
                <span className={styles.listItemMeta}>
                  {!p.active ? (
                    <Badge variant="neutral">disabled</Badge>
                  ) : (
                    <PolicyCount
                      c={summary.by_policy?.[p.id]}
                      onClick={() =>
                        openResults({
                          policy_id: p.id,
                          status: 'NON_COMPLIANT',
                        })
                      }
                    />
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Selected policy: its rules ──────────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          {selected ? (
            <>
              <div className={styles.panelTitle}>
                <span
                  className={styles.ellipsis}
                  title={selected.description || ''}
                >
                  {selected.name}{' '}
                  <span className={styles.cellSub}>
                    · {targetName(selected)}
                  </span>
                </span>
                <span className={clsx(styles.rowActions, styles.noWrap)}>
                  <AdminOnly>
                    <IconButton
                      icon="lucide:pencil"
                      title="Edit policy"
                      onClick={() => setPolicyForm(policyToForm(selected))}
                    />
                    {selected.active && (
                      <IconButton
                        icon="lucide:ban"
                        title="Disable policy (and its rules)"
                        danger
                        onClick={() => setDisable({ policy: selected })}
                      />
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!selected.active}
                      onClick={() =>
                        setRuleForm({
                          name: '',
                          description: '',
                          rule_type: 'MUST_EXIST',
                          pattern: '',
                          expected_value: '',
                          severity: selected.severity,
                        })
                      }
                    >
                      <Icon icon="lucide:plus" width={14} /> New rule
                    </Button>
                  </AdminOnly>
                </span>
              </div>
              <DataTable
                className={clsx(styles.fillTable, styles.fitTable)}
                columns={[
                  { key: 'name', label: 'Rule' },
                  { key: 'check', label: 'Check' },
                  { key: 'severity', label: 'Severity' },
                  { key: 'devices', label: 'Devices' },
                  { key: 'actions', label: '', align: 'right' },
                ]}
                data={rules}
                isLoading={rulesState.loading}
                keyExtractor={(r) => r.id}
                emptyTitle="No rules yet"
                emptyMessage="Add a rule (+ Rule) to define what this policy checks. Examples are offered in the form."
                renderCell={(r, c) => {
                  if (c.key === 'name')
                    return (
                      <div
                        style={{ opacity: r.active ? 1 : 0.5 }}
                        title={r.description || ''}
                      >
                        <div className={styles.cellMain}>
                          {r.name}
                          {!r.active && ' (disabled)'}
                        </div>
                      </div>
                    );
                  if (c.key === 'check')
                    return (
                      <span
                        className={styles.cellSub}
                        title={`${getRuleTypeLabel(r.rule_type)}: ${r.pattern}${r.expected_value ? `\nExpected: ${r.expected_value}` : ''}`}
                      >
                        {getRuleTypeLabel(r.rule_type)}{' '}
                        <code className={styles.mono}>
                          {r.pattern.length > 40
                            ? `${r.pattern.slice(0, 40)}…`
                            : r.pattern}
                        </code>
                        {r.expected_value && ` = ${r.expected_value}`}
                      </span>
                    );
                  if (c.key === 'severity')
                    return <StatusBadge status={r.severity} dot={false} />;
                  if (c.key === 'devices') {
                    const n = summary.by_rule?.[r.id] || {};
                    const failCount = n.NON_COMPLIANT || 0;
                    const total = (n.COMPLIANT || 0) + failCount + (n.ERROR || 0);
                    if (!total)
                      return (
                        <span
                          className={styles.muted}
                          title="Not evaluated yet: click Evaluate all (bottom right)"
                        >
                          not checked
                        </span>
                      );
                    return (
                      <button
                        type="button"
                        className={clsx(
                          styles.linkButton,
                          failCount ? styles.bad : styles.ok
                        )}
                        title={`${failCount} of ${total} devices fail this rule. Click to see them in Results.`}
                        onClick={() =>
                          openResults({
                            policy_id: selected.id,
                            rule_id: r.id,
                            rule_name: r.name,
                            status: failCount ? 'NON_COMPLIANT' : '',
                          })
                        }
                      >
                        {failCount ? `✕ ${failCount} failing` : `✓ all ${total} pass`}
                      </button>
                    );
                  }
                  return (
                    <div className={clsx(styles.rowActions, styles.noWrap)}>
                      <AdminOnly>
                        <IconButton
                          icon="lucide:pencil"
                          title="Edit rule"
                          onClick={() =>
                            setRuleForm({
                              ...r,
                              expected_value: r.expected_value || '',
                            })
                          }
                        />
                        {r.active && (
                          <IconButton
                            icon="lucide:ban"
                            title="Disable rule"
                            danger
                            onClick={() =>
                              setDisable({ policy: selected, rule: r })
                            }
                          />
                        )}
                      </AdminOnly>
                    </div>
                  );
                }}
              />
            </>
          ) : (
            <span className={styles.muted}>
              {allPolicies.length
                ? 'Select a policy to see its rules.'
                : 'No policies yet: click New policy to create one.'}
            </span>
          )}
        </div>
      </div>

      <Modal
        isOpen={Boolean(policyForm)}
        onClose={() => !saving && setPolicyForm(null)}
        title={policyForm?.id ? 'Edit Policy' : 'New Compliance Policy'}
      >
        {policyForm && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow label="Name" required>
                <input
                  className={styles.input}
                  value={policyForm.name}
                  placeholder="e.g. SNMP security"
                  onChange={(e) => setPolicyField('name', e.target.value)}
                />
              </FormRow>
              <FormRow label="Severity">
                <select
                  className={styles.nativeSelect}
                  value={policyForm.severity}
                  onChange={(e) => setPolicyField('severity', e.target.value)}
                >
                  {SEVERITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={policyForm.description || ''}
                  placeholder="What this policy is for (optional)"
                  onChange={(e) => setPolicyField('description', e.target.value)}
                />
              </FormRow>
              <FormRow label="Applies to" full>
                <div className={styles.segmented}>
                  {TARGET_MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      className={clsx(
                        styles.segment,
                        policyForm.target_mode === m.value &&
                          styles.segmentActive
                      )}
                      onClick={() => setPolicyField('target_mode', m.value)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </FormRow>
              {policyForm.target_mode === 'DEVICE' && (
                <FormRow label="Device" required full>
                  <DevicePicker
                    value={policyForm.device_id}
                    onChange={(v) => setPolicyField('device_id', v)}
                    activeOnly
                  />
                </FormRow>
              )}
              {policyForm.target_mode === 'FILTER' &&
                [
                  ['filter_vendors', 'Vendors', 'vendors', 'Any vendor'],
                  ['filter_types', 'Device types', 'device_types', 'Any type'],
                  [
                    'filter_groups',
                    'Device groups',
                    'device_groups',
                    'Any group',
                  ],
                ].map(([key, label, optKey, ph]) => (
                  <FormRow key={key} label={label}>
                    <SelectComponent
                      isMulti
                      options={mergeOptions(
                        filterOptions?.[optKey],
                        policyForm[key]
                      )}
                      value={policyForm[key]}
                      placeholder={ph}
                      onChange={(e) => setPolicyField(key, e.target.value)}
                      menuPortalTarget={
                        typeof document !== 'undefined' ? document.body : null
                      }
                    />
                  </FormRow>
                ))}
              {policyForm.target_mode === 'FILTER' && (
                <FormRow label="IP addresses / ranges">
                  <input
                    className={clsx(styles.input, styles.mono)}
                    value={policyForm.filter_ips}
                    onChange={(e) => setPolicyField('filter_ips', e.target.value)}
                    placeholder="Any IP, or e.g. 192.168.100.0/24"
                  />
                </FormRow>
              )}
            </div>
            <div className={clsx(styles.notice, styles.noticeInfo)}>
              {policyForm.target_mode === 'ALL' ? (
                <TargetPreview form={previewForm(policyForm)} />
              ) : policyForm.target_mode === 'FILTER' &&
                getTargetProblem(previewForm(policyForm)) ? (
                <span>
                  Pick at least one vendor, type, group or IP. A device must
                  match every field you fill (any of the values within a field).
                </span>
              ) : (
                <TargetPreview form={previewForm(policyForm)} />
              )}
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setPolicyForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={savePolicy} disabled={saving}>
                {saving ? 'Saving…' : 'Save Policy'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(ruleForm)}
        onClose={() => !saving && setRuleForm(null)}
        title={
          ruleForm?.id ? 'Edit Rule' : `New Rule — ${selected?.name || ''}`
        }
      >
        {ruleForm && (
          <div className={styles.form}>
            {!ruleForm.id && (
              <div className={styles.chipRow}>
                <span className={styles.muted}>Examples:</span>
                {RULE_EXAMPLES.map((ex) => (
                  <button
                    key={ex.name}
                    type="button"
                    className={styles.chip}
                    title={`${ex.rule_type}: ${ex.pattern}${ex.expected_value ? ` = ${ex.expected_value}` : ''}`}
                    onClick={() =>
                      setRuleForm((f) => ({
                        ...f,
                        ...ex,
                        expected_value: ex.expected_value || '',
                      }))
                    }
                  >
                    {ex.name}
                  </button>
                ))}
              </div>
            )}
            <div className={styles.formGrid}>
              <FormRow label="Name" required full>
                <input
                  className={styles.input}
                  value={ruleForm.name}
                  onChange={(e) =>
                    setRuleForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="e.g. SSH server enabled"
                />
              </FormRow>
              <FormRow label="Check type" required hint={ruleType?.hint}>
                <select
                  className={styles.nativeSelect}
                  value={ruleForm.rule_type}
                  onChange={(e) =>
                    setRuleForm((f) => ({ ...f, rule_type: e.target.value }))
                  }
                >
                  {RULE_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow label="Severity">
                <select
                  className={styles.nativeSelect}
                  value={ruleForm.severity}
                  onChange={(e) =>
                    setRuleForm((f) => ({ ...f, severity: e.target.value }))
                  }
                >
                  {SEVERITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow label="Pattern (regular expression)" required full>
                <input
                  className={`${styles.input} ${styles.mono}`}
                  value={ruleForm.pattern}
                  onChange={(e) =>
                    setRuleForm((f) => ({ ...f, pattern: e.target.value }))
                  }
                  placeholder={
                    ruleForm.rule_type === 'VALUE_MATCH'
                      ? '^snmp-server community (\\S+)'
                      : '^ip ssh'
                  }
                />
              </FormRow>
              {ruleForm.rule_type === 'VALUE_MATCH' && (
                <FormRow label="Expected value" required full>
                  <input
                    className={styles.input}
                    value={ruleForm.expected_value}
                    onChange={(e) =>
                      setRuleForm((f) => ({
                        ...f,
                        expected_value: e.target.value,
                      }))
                    }
                  />
                </FormRow>
              )}
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={ruleForm.description || ''}
                  onChange={(e) =>
                    setRuleForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </FormRow>
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setRuleForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={saveRule} disabled={saving}>
                {saving ? 'Saving…' : 'Save Rule'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(disable)}
        title={disable?.rule ? 'Disable rule' : 'Disable policy'}
        warning="Disabling cannot be undone from the UI: to evaluate it again, create a new rule or policy."
        changes={
          !disable
            ? []
            : disable.rule
              ? [
                  `Rule "${disable.rule.name}" (${disable.rule.rule_type}: ${disable.rule.pattern}) in policy "${disable.policy.name}": active → disabled`,
                  'It is no longer evaluated in compliance runs, and its results disappear from the current-state view',
                  'Past results are kept in the history',
                  'Nothing is changed on any device',
                ]
              : [
                  `Policy "${disable.policy.name}" (${disable.policy.target_device_id ? `device ${deviceNames[disable.policy.target_device_id]?.name || `#${disable.policy.target_device_id}`}` : 'all devices'}): active → disabled`,
                  `Its ${rules.filter((r) => r.active).length} active rule(s) are disabled too${
                    rules.filter((r) => r.active).length
                      ? `: ${rules
                          .filter((r) => r.active)
                          .slice(0, 6)
                          .map((r) => r.name)
                          .join(
                            ', '
                          )}${rules.filter((r) => r.active).length > 6 ? ', …' : ''}`
                      : ''
                  }`,
                  'Past results are kept in the history',
                  'Nothing is changed on any device',
                ]
        }
        confirmLabel="Disable"
        danger
        onConfirm={disableItem}
        onClose={() => setDisable(null)}
      />
    </CompliancePage>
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
    r.actual_value && r.actual_value !== 'Not found' ? r.actual_value : null;
  if (r.status === 'ERROR') return 'Could not evaluate (see hover)';
  // MUST_EXIST / MUST_NOT_EXIST results carry "Must (NOT) match: <regex>" as expected_value
  if (r.expected_value && !/^Must (NOT )?match:/.test(r.expected_value))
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

const ResultsTab = ({
  page: frame,
  initial,
  refreshTick,
  onEvaluated,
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
      ? 'No active policy yet: create one (New policy) and add rules.'
      : !checksInScope
        ? hasDateRange
          ? 'Nothing was evaluated for these filters in the selected period.'
          : 'Nothing evaluated for these filters yet: click Evaluate all (bottom right).'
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
    <CompliancePage
      page={frame}
      filters={filterBar}
      footerActions={footerActions}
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
    </CompliancePage>
  );
};

export default Compliance;
