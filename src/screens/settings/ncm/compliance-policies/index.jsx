'use client';

/** Settings > NCM Settings: what the device configurations are checked for. The results are on the NCM Compliance screen. */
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
  updatePolicyApi,
  updateRuleApi,
} from '@/networking/ncm/ncm-apis';
import { EvaluateAllButton } from '@/screens/ncm/compliance/evaluate-all';
import {
  AdminOnly,
  ConfirmDialog,
  DataTable,
  DevicePicker,
  FooterStat,
  FormRow,
  IconButton,
  NcmPage,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useDeviceNames,
  useLoader,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  filtersToForm,
  getTargetProblem,
  mergeOptions,
  splitIps,
  TargetPreview,
} from '@/screens/ncm/shared/device-targets';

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
      title={`${failCount} of ${c.devices_evaluated} devices fail this policy${failCount ? '. Click to see them in Compliance.' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        if (failCount) onClick();
      }}
    >
      {failCount ? `✕ ${failCount} / ${c.devices_evaluated}` : `✓ ${c.devices_evaluated}`}
    </button>
  );
};

const CompliancePolicies = () => {
  const router = useRouter();
  const openResults = (filters) =>
    router.push(`/ncm/compliance?${new URLSearchParams(filters)}`);
  // One small request: the newest result comes with the totals per policy and rule
  const summaryState = useLoader(
    () => listComplianceResultsApi({ latest_only: true, page_size: 1 }),
    []
  );
  const summary = summaryState.data?.summary || {};
  const reloadSummary = () => summaryState.reload(true);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('true'); // 'true' | 'false' | ''
  const [selectedId, setSelectedId] = useState(null);
  const [policyForm, setPolicyForm] = useState(null);
  const [ruleForm, setRuleForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [disable, setDisable] = useState(null); // {policy} | {policy, rule}
  const [isDisabling, setIsDisabling] = useState(false);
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
  // While they load or after an error `rules` can still be those of the policy chosen before
  const activeRules = rulesState.loading || rulesState.error ? null : rules.filter((r) => r.active);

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
      await policiesState.reload(true); // a policy that is not in the list yet cannot be selected
      if (!policyForm.id) {
        // The search or the Disabled filter would hide the new policy
        setSearch('');
        setActiveFilter('true');
      }
      setSelectedId(res.id);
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
        `Rule "${body.name}" saved. Use Evaluate all to check the devices against it.`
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
    setIsDisabling(true);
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
      setIsDisabling(false);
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
            {!policiesState.data
              ? '—'
              : v === ''
              ? allPolicies.length
              : allPolicies.filter((p) => String(p.active) === v).length}
          </button>
        ))}
      </div>
      <div className={styles.toolbarField}>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search policies…"
        />
      </div>
    </>
  );

  return (
    <NcmPage
      title="Compliance Policies"
      icon="lucide:scroll-text"
      description="The rules every device configuration is checked against."
      actions={
        <AdminOnly>
          <Button variant="primary" onClick={newPolicy}>
            <Icon icon="lucide:plus" width={16} /> New policy
          </Button>
        </AdminOnly>
      }
      subheader={<div className={styles.subheaderEnd}>{filters}</div>}
      footer={{
        status: summaryState.error ? (
          <span className={styles.bad}>
            {errorMessage(summaryState.error, 'Could not load the totals')}
          </span>
        ) : (
          <>
            <FooterStat value={summaryState.data ? summary.devices_evaluated ?? 0 : null} label="devices checked" />
            <FooterStat
              value={summaryState.data ? summary.devices_failing || 0 : null}
              label="failing"
              tone={summary.devices_failing ? 'bad' : 'ok'}
              hint="Devices that fail at least one rule. Click to list them."
              onClick={() => openResults({ status: 'NON_COMPLIANT' })}
            />
          </>
        ),
        actions: (
          <>
            <EvaluateAllButton onEvaluated={reloadSummary} />
            <RefreshButton
              loading={policiesState.loading || rulesState.loading || summaryState.loading}
              onClick={() => {
                policiesState.reload();
                rulesState.reload();
                summaryState.reload();
              }}
            />
          </>
        ),
      }}
    >
      <div className={styles.backupSplit}>
        {/* ── Policy list ─────────────────────────────────────────── */}
        <div className={clsx(styles.panel, styles.fillPanel)}>
          <div className={styles.panelTitle}>
            <span>
              Policies{' '}
              <span className={styles.cellSub}>({policiesState.data ? activeCount : '—'} active)</span>
            </span>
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
              {rulesState.error && !rulesState.loading ? (
                <div className={styles.notice}>
                  Could not load the rules of this policy: {errorMessage(rulesState.error)}{' '}
                  <button type="button" className={styles.linkButton} onClick={() => rulesState.reload()}>
                    Retry
                  </button>
                </div>
              ) : (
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
                emptyMessage="Add a rule to say what this policy checks."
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
                    const errorCount = n.ERROR || 0;
                    const total = (n.COMPLIANT || 0) + failCount + errorCount;
                    if (!total)
                      return (
                        <span
                          className={styles.muted}
                          title="Not checked yet. Use Evaluate all."
                        >
                          not checked
                        </span>
                      );
                    return (
                      <button
                        type="button"
                        className={clsx(
                          styles.linkButton,
                          failCount ? styles.bad : errorCount ? styles.warn : styles.ok
                        )}
                        title={`${failCount} of ${total} devices fail this rule${errorCount ? `, ${errorCount} could not be checked` : ''}. Click to see them in Compliance.`}
                        onClick={() =>
                          openResults({
                            policy_id: selected.id,
                            rule_id: r.id,
                            status: failCount ? 'NON_COMPLIANT' : errorCount ? 'ERROR' : '',
                          })
                        }
                      >
                        {failCount
                          ? `✕ ${failCount} failing`
                          : errorCount
                            ? `⚠ ${errorCount} not checked`
                            : `✓ all ${total} pass`}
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
              )}
            </>
          ) : (
            <span className={styles.muted}>
              {allPolicies.length
                ? 'Select a policy to see its rules.'
                : policiesState.data && 'No policies yet.'}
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
          ruleForm?.id ? 'Edit Rule' : `New rule for ${selected?.name || ''}`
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
        warning="It moves to Settings > Recycle Bin. Restore it there to evaluate it again."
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
                  `Policy "${disable.policy.name}" (${targetName(disable.policy)}): active → disabled`,
                  !activeRules
                    ? 'Its active rules are disabled too'
                    : `Its ${activeRules.length} active rule(s) are disabled too${
                    activeRules.length
                      ? `: ${activeRules
                          .slice(0, 6)
                          .map((r) => r.name)
                          .join(
                            ', '
                          )}${activeRules.length > 6 ? ', …' : ''}`
                      : ''
                  }`,
                  'Past results are kept in the history',
                  'Nothing is changed on any device',
                ]
        }
        confirmLabel="Disable"
        danger
        busy={isDisabling}
        onConfirm={disableItem}
        onClose={() => setDisable(null)}
      />
    </NcmPage>
  );
};

export default CompliancePolicies;
