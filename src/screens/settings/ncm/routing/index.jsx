'use client';

/**
 * NCM · Routing — how NCM reaches each device over SSH.
 *   Devices:        access mode per device (Direct / Jump host / Auto) + route policy
 *   Route policies: ordered jump host chains with timeouts
 *   Jump hosts:     bastion servers NCM logs in to first
 * Nothing on this page changes a network device; it only decides the SSH path.
 */
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  addPolicyJumpHostApi,
  createJumpHostApi,
  createRoutePolicyApi,
  deleteJumpHostApi,
  deleteRoutePolicyApi,
  listDeviceRoutingApi,
  listJumpHostsApi,
  listRoutePoliciesApi,
  previewDeviceRouteApi,
  removePolicyJumpHostApi,
  testJumpHostApi,
  updateDeviceRoutingApi,
  updateJumpHostApi,
  updateRoutePolicyApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  DataTable,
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
  useLoader,
  useNcmAdmin,
  useUrlParams,
} from '@/screens/ncm/shared/components';
import { errorMessage, formatDateTime, timeAgo } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './routing.module.css';

const MODES = {
  DIRECT: {
    label: 'Direct',
    tone: 'neutral',
    icon: 'lucide:arrow-right',
    hint: 'NCM connects straight to the device.',
  },
  JUMP_HOST: {
    label: 'Jump host',
    tone: 'active',
    icon: 'lucide:route',
    hint: 'NCM always connects through the jump hosts of the route policy.',
  },
  AUTO: {
    label: 'Auto',
    tone: 'ok',
    icon: 'lucide:shuffle',
    hint: 'Direct first. If a route policy is set and the device cannot be reached, NCM retries through it.',
  },
};
const getModeInfo = (m) => MODES[(m || 'AUTO').toUpperCase()] || MODES.AUTO;

const TABS = [
  {
    key: 'devices',
    label: 'Devices',
    icon: 'lucide:server',
    hint: 'Which path NCM uses for each device',
  },
  {
    key: 'policies',
    label: 'Route Policies',
    icon: 'lucide:git-branch',
    hint: 'Ordered jump host chains',
  },
  {
    key: 'jump-hosts',
    label: 'Jump Hosts',
    icon: 'lucide:server-cog',
    hint: 'Bastion servers NCM logs in to first',
  },
];

const ModeBadge = ({ mode }) => {
  const m = getModeInfo(mode);
  return <StatusBadge label={m.label} tone={m.tone} icon={m.icon} hint={m.hint} />;
};

/* ═════════════════════════════ Devices tab ═════════════════════════════ */

const PAGE_SIZE = 200;

const SetRouteModal = ({ devices, policies, hasPolicies, onClose, onDone, ask }) => {
  const single = devices.length === 1 ? devices[0] : null;
  const [mode, setMode] = useState(single ? single.access_mode || 'AUTO' : 'AUTO');
  const [policyId, setPolicyId] = useState(single?.route_policy_id ? String(single.route_policy_id) : '');
  const [saving, setSaving] = useState(false);
  const usablePolicies = policies.filter((p) => p.enabled && p.jump_hosts?.some((j) => j.enabled));
  const policy = policies.find((p) => String(p.id) === policyId);

  const submit = () => {
    if (mode === 'JUMP_HOST' && !policyId) return toast.error('Choose a route policy');
    const target = `${getModeInfo(mode).label}${mode !== 'DIRECT' && policy ? ` via "${policy.name}"` : ''}`;
    const targetLabel = single ? `${single.display_name || single.ip_address}` : `${devices.length} devices`;
    ask({
      title: `Set route for ${targetLabel}`,
      warning:
        mode === 'JUMP_HOST'
          ? 'Backups, deployments and rollbacks of these devices will only connect through the jump host. If it is down they fail.'
          : 'Applies to the next backup, deployment or rollback.',
      changes: [
        `Route: ${target}`,
        mode === 'AUTO' && !policyId && 'No fallback: Auto without a policy behaves like Direct',
        mode === 'DIRECT' && 'Any route policy assignment is cleared',
        'Nothing is changed on the devices themselves',
      ].filter(Boolean),
      confirmLabel: 'Set route',
      onConfirm: async () => {
        setSaving(true);
        try {
          const res = await updateDeviceRoutingApi({
            device_ids: devices.map((d) => d.device_id),
            access_mode: mode,
            route_policy_id: mode === 'DIRECT' || !policyId ? null : Number(policyId),
          });
          toast.success(`Route updated for ${res.updated} device${res.updated === 1 ? '' : 's'}`);
          onDone();
        } catch (e) {
          toast.error(errorMessage(e, 'Could not set the route'));
        } finally {
          setSaving(false);
        }
      },
    });
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title={single ? `Route for ${single.display_name || single.ip_address}` : `Route for ${devices.length} devices`}
    >
      <div className={styles.form}>
        <FormRow label="Access mode" required>
          <div className={local.modeCards}>
            {Object.entries(MODES).map(([k, m]) => (
              <label key={k} className={clsx(local.modeCard, mode === k && local.modeCardOn)}>
                <input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} />
                <Icon icon={m.icon} width={16} />
                <div>
                  <div className={styles.cellMain}>{m.label}</div>
                  <div className={styles.cellSub}>{m.hint}</div>
                </div>
              </label>
            ))}
          </div>
        </FormRow>
        {mode !== 'DIRECT' && (
          <FormRow
            label={mode === 'AUTO' ? 'Fallback route policy' : 'Route policy'}
            required={mode === 'JUMP_HOST'}
            hint={
              !hasPolicies
                ? 'The route policies are not loaded, so only Direct can be set now'
                : usablePolicies.length
                ? mode === 'AUTO'
                  ? 'Optional: used only when the device cannot be reached directly'
                  : undefined
                : 'No usable policy yet: create a jump host and a route policy first'
            }
          >
            <select className={styles.nativeSelect} value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
              <option value="">{mode === 'AUTO' ? 'None (direct only)' : 'Choose a policy…'}</option>
              {policies.map((p) => {
                const ok = usablePolicies.includes(p);
                return (
                  <option key={p.id} value={p.id} disabled={!ok && mode === 'JUMP_HOST'}>
                    {p.name}
                    {p.jump_hosts?.length ? ` — ${p.jump_hosts.map((j) => j.name).join(' → ')}` : ' — no jump hosts'}
                    {!p.enabled ? ' (disabled)' : ''}
                  </option>
                );
              })}
            </select>
          </FormRow>
        )}
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} disabled={saving || (mode !== 'DIRECT' && !hasPolicies)}>
            {saving ? 'Saving…' : 'Set route'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const DevicesTab = ({ policies, hasPolicies, ask, setFooter, initialPolicy }) => {
  const isAdmin = useNcmAdmin();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('');
  const [policyFilter, setPolicyFilter] = useState(initialPolicy || '');
  const [enrolled, setEnrolled] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]); // the devices themselves: a filter can take them out of the list
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState({});

  useEffect(() => setPage(1), [search, mode, policyFilter, enrolled]);
  const { data, loading, error, reload } = useLoader(
    () =>
      listDeviceRoutingApi({
        search: search || undefined,
        access_mode: mode || undefined,
        route_policy_id: policyFilter || undefined,
        enrolled: enrolled === '' ? undefined : enrolled,
        page,
        page_size: PAGE_SIZE,
      }),
    [search, mode, policyFilter, enrolled, page]
  );
  const rows = useMemo(() => data?.items || [], [data]);
  const counts = data?.mode_counts || {};
  const total = data?.total ?? 0;
  const allCount = (counts.DIRECT || 0) + (counts.JUMP_HOST || 0) + (counts.AUTO || 0);

  const isSelected = (id) => selected.some((d) => d.device_id === id);
  const allOnPage = rows.length > 0 && rows.every((r) => isSelected(r.device_id));
  const toggleAll = () =>
    setSelected((s) =>
      allOnPage
        ? s.filter((d) => !rows.some((r) => r.device_id === d.device_id))
        : [...s, ...rows.filter((r) => !s.some((d) => d.device_id === r.device_id))]
    );
  const toggleDevice = (device) =>
    setSelected((s) =>
      s.some((d) => d.device_id === device.device_id) ? s.filter((d) => d.device_id !== device.device_id) : [...s, device]
    );

  const runPreview = async (d) => {
    setPreview((p) => ({ ...p, [d.device_id]: { loading: true } }));
    try {
      const r = await previewDeviceRouteApi(d.device_id);
      setPreview((p) => ({ ...p, [d.device_id]: r }));
    } catch (e) {
      setPreview((p) => ({ ...p, [d.device_id]: { ok: false, message: errorMessage(e) } }));
    }
  };

  useEffect(() => {
    setFooter({
      status: (
        <>
          <FooterStat label="devices" value={data ? allCount : null} />
          <FooterStat label="direct" value={data ? counts.DIRECT || 0 : null} />
          <FooterStat label="auto" value={data ? counts.AUTO || 0 : null} tone="ok" />
          <FooterStat label="via jump host" value={data ? counts.JUMP_HOST || 0 : null} />
          {(search || mode || policyFilter || enrolled) && (
            <span>
              Showing {rows.length} of {total}
            </span>
          )}
        </>
      ),
      actions: <RefreshButton loading={loading} onClick={() => reload()} />,
    });
  }, [data, loading, rows.length, total, search, mode, policyFilter, enrolled]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedRows = selected.map((d) => rows.find((r) => r.device_id === d.device_id) || d);

  const columns = [
    isAdmin && {
      key: 'select',
      width: 44,
      label: <input type="checkbox" checked={allOnPage} onChange={toggleAll} aria-label="Select page" />,
    },
    { key: 'device', label: 'Device', width: 220 },
    { key: 'platform', label: 'Platform', width: 140 },
    { key: 'access_mode', label: 'Access mode', width: 130 },
    { key: 'policy', label: 'Route policy' },
    { key: 'route', label: 'Effective route' },
    { key: 'actions', label: '', align: 'right', width: 90 },
  ].filter(Boolean);

  const renderCell = (d, col) => {
    switch (col.key) {
      case 'select':
        return (
          <input
            type="checkbox"
            checked={isSelected(d.device_id)}
            onChange={() => toggleDevice(d)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${d.display_name}`}
          />
        );
      case 'device':
        return (
          <div>
            <div className={clsx(styles.cellMain, styles.ellipsis)}>{d.display_name || '—'}</div>
            <div className={clsx(styles.cellSub, styles.mono)}>{d.ip_address}</div>
          </div>
        );
      case 'platform':
        return (
          <div>
            <div className={styles.ellipsis}>{d.vendor || '—'}</div>
            <div
              className={styles.cellSub}
              title={d.ncm_status === 'ACTIVE' ? undefined : 'Not managed by NCM yet. A route set now is used when the device is enrolled.'}
            >
              {d.ncm_status === 'ACTIVE' ? `${d.platform || '—'} · ${d.connection_method || 'SSH'}` : 'Not in NCM yet'}
            </div>
          </div>
        );
      case 'access_mode':
        return <ModeBadge mode={d.access_mode} />;
      case 'policy':
        return d.policy_name ? (
          <span>
            {d.policy_name}
            {d.policy_enabled === false && <span className={clsx(styles.cellSub, styles.bad)}> · disabled</span>}
          </span>
        ) : (
          <span className={styles.muted}>—</span>
        );
      case 'route': {
        const p = preview[d.device_id];
        if (!p)
          return (
            <button
              type="button"
              className={styles.linkButton}
              onClick={(e) => {
                e.stopPropagation();
                runPreview(d);
              }}
              title="Work out the path NCM will use (no connection is made)"
            >
              Show route
            </button>
          );
        if (p.loading) return <span className={styles.muted}>Checking…</span>;
        return (
          <span className={clsx(styles.cellSub, p.ok ? styles.ok : styles.bad)} title={p.message}>
            {p.ok ? '✓ ' : '✕ '}
            {p.message}
          </span>
        );
      }
      case 'actions':
        return (
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <AdminOnly>
              <IconButton icon="lucide:route" title="Set route" onClick={() => setEditing([d])} />
            </AdminOnly>
          </div>
        );
      default:
        return d[col.key] ?? '—';
    }
  };

  const chips = [
    { key: '', label: 'All', n: allCount },
    { key: 'AUTO', label: 'Auto', n: counts.AUTO || 0 },
    { key: 'DIRECT', label: 'Direct', n: counts.DIRECT || 0 },
    { key: 'JUMP_HOST', label: 'Jump host', n: counts.JUMP_HOST || 0 },
  ];

  return (
    <>
      <div className={clsx(styles.subheaderEnd, local.filterRow)}>
        <div className={styles.chipRow}>
          {chips.map((c) => (
            <button
              key={c.key || 'all'}
              type="button"
              className={clsx(styles.chip, mode === c.key && styles.chipActive)}
              onClick={() => setMode(c.key)}
              title={c.key ? getModeInfo(c.key).hint : undefined}
            >
              {c.label} {data ? c.n : '—'}
            </button>
          ))}
        </div>
        <FilterSelect
          value={policyFilter}
          onChange={(v) => setPolicyFilter(v || '')}
          options={policies.map((p) => ({ value: String(p.id), label: p.name }))}
          placeholder="Route policy"
        />
        <FilterSelect
          value={enrolled}
          onChange={(v) => setEnrolled(v || '')}
          options={[
            { value: 'true', label: 'Managed in NCM' },
            { value: 'false', label: 'Not in NCM yet' },
          ]}
          placeholder="NCM status"
        />
        <SearchBox value={search} onChange={setSearch} placeholder="Search device name or IP…" />
      </div>

      {selected.length > 0 && (
        <div className={local.bulkBar}>
          <span className={styles.cellMain}>{selected.length} selected</span>
          <button type="button" className={styles.linkButton} onClick={() => setSelected([])}>
            Clear
          </button>
          <Button variant="primary" size="sm" onClick={() => setEditing(selectedRows)}>
            <Icon icon="lucide:route" width={14} /> Set route…
          </Button>
        </div>
      )}

      {error && <div className={styles.notice}>Could not load devices: {errorMessage(error)}</div>}

      <DataTable
        height="lg"
        className={local.fillTable}
        columns={columns}
        data={rows}
        keyExtractor={(d) => d.device_id}
        renderCell={renderCell}
        onRowClick={isAdmin ? (d) => setEditing([d]) : undefined}
        isLoading={loading && !data}
        emptyTitle={!data ? 'Devices could not be loaded' : search || mode || policyFilter || enrolled ? 'No device matches' : 'No NCM devices'}
        emptyMessage={!data ? 'Use Refresh to try again.' : search || mode || policyFilter || enrolled ? 'Clear the filters.' : 'Enroll devices in NCM first.'}
      />
      {data && data.total_pages > 1 && (
        <div className={local.pager}>
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className={styles.cellSub}>
            Page {page} of {data.total_pages}
          </span>
          <Button variant="secondary" size="sm" disabled={page >= data.total_pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}

      {editing && (
        <SetRouteModal
          devices={editing}
          policies={policies}
          hasPolicies={hasPolicies}
          ask={ask}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            setSelected([]);
            setPreview({});
            reload(true);
          }}
        />
      )}
    </>
  );
};

/* ═════════════════════════════ Policies tab ═════════════════════════════ */

const EMPTY_POLICY = {
  name: '',
  description: '',
  enabled: true,
  connection_timeout: 30,
  auth_timeout: 15,
  max_retries: 1,
  chain: [],
};

const PolicyModal = ({ initial, jumpHosts, hasJumpHosts, onClose, onSaved }) => {
  const [form, setForm] = useState(initial);
  const [add, setAdd] = useState('');
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial.id);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const available = jumpHosts.filter((j) => !form.chain.some((c) => c.jump_host_id === j.id));
  const moveJumpHost = (i, d) =>
    setForm((f) => {
      const c = [...f.chain];
      [c[i], c[i + d]] = [c[i + d], c[i]];
      return { ...f, chain: c };
    });

  const save = async () => {
    if (!form.name.trim()) return toast.error('Policy name is required');
    const numbers = ['connection_timeout', 'auth_timeout', 'max_retries'].map((k) => Number(form[k]));
    if (numbers.some((n) => !Number.isInteger(n) || n < 0 || n > 600)) return toast.error('Timeouts and retries must be whole numbers 0–600');
    const body = {
      name: form.name.trim(),
      description: form.description?.trim() || (isEdit ? '' : null), // the API ignores null in an update
      enabled: form.enabled,
      connection_timeout: numbers[0],
      auth_timeout: numbers[1],
      max_retries: numbers[2],
    };
    setSaving(true);
    let isPolicySaved = false;
    try {
      let id = initial.id;
      if (isEdit) await updateRoutePolicyApi(id, body);
      else id = (await createRoutePolicyApi(body)).policy_id;
      isPolicySaved = true;
      // Sync the jump host chain: remove dropped/re-ordered, then add in order
      const savedChain = initial.chain || [];
      const newChain = form.chain.map((c, i) => ({ ...c, order_num: i }));
      const isSameHop = (a, b) => a && b && a.jump_host_id === b.jump_host_id && a.order_num === b.order_num;
      for (const b of savedChain) {
        const w = newChain.find((x) => x.jump_host_id === b.jump_host_id);
        if (!isSameHop(b, w)) await removePolicyJumpHostApi(id, b.jump_host_id);
      }
      for (const w of newChain) {
        const b = savedChain.find((x) => x.jump_host_id === w.jump_host_id);
        if (!isSameHop(b, w)) await addPolicyJumpHostApi(id, w.jump_host_id, w.order_num);
      }
      toast.success(`Route policy "${body.name}" ${isEdit ? 'updated' : 'created'}`);
      onSaved();
    } catch (e) {
      if (isPolicySaved) {
        toast.error(
          `Route policy "${body.name}" was only partly saved: its jump hosts are not complete. Open it again and check them. (${errorMessage(e)})`,
          { duration: 15000 }
        );
        onSaved(); // the saved part is different from this form: start again from what is stored
      } else toast.error(errorMessage(e, 'Saving the route policy failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title={isEdit ? 'Edit Route Policy' : 'New Route Policy'}
      className={styles.mediumModal}
    >
      <div className={styles.form}>
        <div className={styles.formGrid}>
          <FormRow label="Policy name" required full>
            <input className={styles.input} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Site-B via bastion" />
          </FormRow>
          <FormRow label="Description" full>
            <input className={styles.input} value={form.description || ''} onChange={(e) => set('description', e.target.value)} />
          </FormRow>
          <FormRow label="Connect timeout (s)">
            <input className={styles.input} type="number" min={1} value={form.connection_timeout} onChange={(e) => set('connection_timeout', e.target.value)} />
          </FormRow>
          <FormRow label="Login timeout (s)">
            <input className={styles.input} type="number" min={1} value={form.auth_timeout} onChange={(e) => set('auth_timeout', e.target.value)} />
          </FormRow>
          <FormRow label="Jump hosts, in order" full hint="NCM uses the first enabled jump host in the list.">
            <div className={local.chain}>
              {form.chain.length === 0 && <div className={styles.muted}>No jump host yet.</div>}
              {form.chain.map((c, i) => {
                const j = jumpHosts.find((x) => x.id === c.jump_host_id) || c;
                return (
                  <div key={c.jump_host_id} className={local.chainItem}>
                    <span className={local.chainNum}>{i + 1}</span>
                    <div className={local.chainMain}>
                      <div className={styles.cellMain}>{j.name}</div>
                      <div className={clsx(styles.cellSub, styles.mono)}>
                        {j.hostname}:{j.port}
                        {j.enabled === false ? ' · disabled' : ''}
                      </div>
                    </div>
                    <IconButton icon="lucide:arrow-up" title="Move up" disabled={i === 0} onClick={() => moveJumpHost(i, -1)} />
                    <IconButton icon="lucide:arrow-down" title="Move down" disabled={i === form.chain.length - 1} onClick={() => moveJumpHost(i, 1)} />
                    <IconButton icon="lucide:x" title="Remove" danger onClick={() => set('chain', form.chain.filter((x) => x.jump_host_id !== c.jump_host_id))} />
                  </div>
                );
              })}
              <div className={local.chainAdd}>
                <select className={styles.nativeSelect} value={add} onChange={(e) => setAdd(e.target.value)} disabled={!available.length}>
                  <option value="">{available.length ? 'Add a jump host…' : !hasJumpHosts ? 'The jump hosts are not loaded' : jumpHosts.length ? 'All jump hosts added' : 'Create a jump host first'}</option>
                  {available.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name} ({j.hostname}:{j.port}){j.enabled ? '' : ' — disabled'}
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!add}
                  onClick={() => {
                    set('chain', [...form.chain, { jump_host_id: Number(add) }]);
                    setAdd('');
                  }}
                >
                  <Icon icon="lucide:plus" width={14} /> Add
                </Button>
              </div>
            </div>
          </FormRow>
          <label className={styles.checkboxRow}>
            <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
            Enabled (a disabled policy is never used; Jump host devices on it cannot connect)
          </label>
        </div>
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save policy'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const PoliciesTab = ({ policiesState, jumpHosts, hasJumpHosts, ask, setFooter, openDevices, isCreating, onCreateOpened }) => {
  const isAdmin = useNcmAdmin();
  const { data, loading, error, reload } = policiesState;
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const policies = useMemo(() => data?.items || [], [data]);
  useEffect(() => {
    if (!isCreating) return;
    setForm({ ...EMPTY_POLICY });
    onCreateOpened();
  }, [isCreating, onCreateOpened]);

  const rows = policies.filter(
    (p) => !search || [p.name, p.description].filter(Boolean).some((v) => v.toLowerCase().includes(search.toLowerCase()))
  );

  useEffect(() => {
    setFooter({
      status: (
        <>
          <FooterStat label="route policies" value={data ? policies.length : null} />
          <FooterStat label="enabled" value={data ? policies.filter((p) => p.enabled).length : null} tone="ok" />
          <FooterStat label="devices assigned" value={data ? policies.reduce((s, p) => s + (p.device_count || 0), 0) : null} />
        </>
      ),
      actions: <RefreshButton loading={loading} onClick={() => reload()} />,
    });
  }, [data, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEdit = (p) =>
    setForm({
      ...EMPTY_POLICY,
      ...p,
      chain: (p.jump_hosts || []).map((j) => ({ jump_host_id: j.jump_host_id, order_num: j.order_num, name: j.name, hostname: j.hostname, port: j.port, enabled: j.enabled })),
    });

  const remove = (p) =>
    ask({
      title: `Delete route policy "${p.name}"`,
      danger: true,
      warning: p.device_count
        ? `${p.device_count} device(s) use this policy. Move them to another policy or to Direct first — the delete will be refused.`
        : 'No device uses this policy.',
      changes: [`Policy ${p.name} and its jump host order move to Settings > Recycle Bin and can be restored there (the jump hosts themselves are kept)`, 'Nothing is changed on any device'],
      confirmLabel: 'Delete policy',
      onConfirm: async () => {
        try {
          await deleteRoutePolicyApi(p.id);
          toast.success(`Route policy "${p.name}" deleted`);
          reload(true);
        } catch (e) {
          toast.error(errorMessage(e, 'Delete failed'));
        }
      },
    });

  const toggle = (p) =>
    ask({
      title: `${p.enabled ? 'Disable' : 'Enable'} route policy "${p.name}"`,
      danger: p.enabled && p.device_count > 0,
      warning: p.enabled && p.device_count ? `${p.device_count} device(s) use it. Jump host devices on it cannot connect while it is disabled; Auto devices lose their fallback.` : undefined,
      changes: [`Status: ${p.enabled ? 'enabled → disabled' : 'disabled → enabled'}`, 'Nothing is changed on any device'],
      confirmLabel: p.enabled ? 'Disable' : 'Enable',
      onConfirm: async () => {
        try {
          await updateRoutePolicyApi(p.id, { enabled: !p.enabled });
          toast.success(`Route policy ${p.enabled ? 'disabled' : 'enabled'}`);
          reload(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  const columns = [
    { key: 'name', label: 'Policy', width: 220 },
    { key: 'chain', label: 'Jump hosts (in order)' },
    { key: 'device_count', label: 'Devices', width: 110 },
    { key: 'timeouts', label: 'Timeouts', width: 150 },
    { key: 'enabled', label: 'Status', width: 110 },
    { key: 'actions', label: '', align: 'right', width: 110 },
  ];
  const renderCell = (p, col) => {
    switch (col.key) {
      case 'name':
        return (
          <div title={p.description || undefined}>
            <div className={styles.cellMain}>{p.name}</div>
            {p.description && <div className={clsx(styles.cellSub, styles.ellipsis)}>{p.description}</div>}
          </div>
        );
      case 'chain':
        return p.jump_hosts?.length ? (
          <span className={local.chainInline}>
            {p.jump_hosts.map((j, i) => (
              <span key={j.jump_host_id} className={clsx(!j.enabled && styles.muted)} title={`${j.hostname}:${j.port}${j.enabled ? '' : ' (disabled)'}`}>
                {i > 0 && ' → '}
                {j.name}
              </span>
            ))}
          </span>
        ) : (
          <span className={styles.bad}>No jump host — cannot be used</span>
        );
      case 'device_count':
        return p.device_count ? (
          <button
            type="button"
            className={styles.linkButton}
            onClick={(e) => {
              e.stopPropagation();
              openDevices(p.id);
            }}
          >
            {p.device_count} device{p.device_count > 1 ? 's' : ''}
          </button>
        ) : (
          <span className={styles.muted}>None</span>
        );
      case 'timeouts':
        return (
          <span className={styles.cellSub}>
            connect {p.connection_timeout}s · login {p.auth_timeout}s
          </span>
        );
      case 'enabled':
        return p.enabled ? <StatusBadge label="Enabled" tone="ok" /> : <StatusBadge label="Disabled" tone="neutral" />;
      case 'actions':
        return (
          <AdminOnly>
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <IconButton icon="lucide:pencil" title="Edit" onClick={() => openEdit(p)} />
            <IconButton icon={p.enabled ? 'lucide:pause' : 'lucide:play'} title={p.enabled ? 'Disable' : 'Enable'} onClick={() => toggle(p)} />
            <IconButton icon="lucide:trash-2" title="Delete" danger onClick={() => remove(p)} />
          </div>
          </AdminOnly>
        );
      default:
        return p[col.key];
    }
  };

  return (
    <>
      <div className={clsx(styles.subheaderEnd, local.filterRow)}>
        <span className={clsx(styles.cellSub, local.grow)}>A route policy is an ordered list of jump hosts. Assign it to devices on the Devices tab.</span>
        <SearchBox value={search} onChange={setSearch} placeholder="Search policies…" />
      </div>
      {error && <div className={styles.notice}>Could not load route policies: {errorMessage(error)}</div>}
      <DataTable
        height="lg"
        columns={columns}
        data={rows}
        keyExtractor={(p) => p.id}
        renderCell={renderCell}
        onRowClick={isAdmin ? openEdit : undefined}
        isLoading={loading && !data}
        emptyTitle={!data ? 'Route policies could not be loaded' : policies.length ? 'No policy matches' : 'No route policies'}
        emptyMessage={!data ? 'Use Refresh to try again.' : policies.length ? 'Clear the search.' : 'Not needed while NCM reaches the devices directly.'}
      />
      {form && (
        <PolicyModal
          initial={form}
          jumpHosts={jumpHosts}
          hasJumpHosts={hasJumpHosts}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            reload(true);
          }}
        />
      )}
    </>
  );
};

/* ═════════════════════════════ Jump hosts tab ═════════════════════════════ */

const EMPTY_JUMP_HOST = { name: '', hostname: '', port: 22, username: '', password: '', site: '', enabled: true };

const JumpHostsTab = ({ jumpHostsState, ask, setFooter, onChanged, isCreating, onCreateOpened }) => {
  const isAdmin = useNcmAdmin();
  const { data, loading, error, reload } = jumpHostsState;
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tests, setTests] = useState({});
  const hosts = useMemo(() => data?.items || [], [data]);
  useEffect(() => {
    if (!isCreating) return;
    setForm({ ...EMPTY_JUMP_HOST });
    onCreateOpened();
  }, [isCreating, onCreateOpened]);
  const rows = hosts.filter(
    (j) => !search || [j.name, j.hostname, j.site, j.username].filter(Boolean).some((v) => v.toLowerCase().includes(search.toLowerCase()))
  );
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    setFooter({
      status: (
        <>
          <FooterStat label="jump hosts" value={data ? hosts.length : null} />
          <FooterStat label="enabled" value={data ? hosts.filter((j) => j.enabled).length : null} tone="ok" />
        </>
      ),
      actions: <RefreshButton loading={loading} onClick={() => reload()} />,
    });
  }, [data, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const runTest = async (j) => {
    setTests((t) => ({ ...t, [j.id]: { loading: true } }));
    try {
      const r = await testJumpHostApi(j.id);
      setTests((t) => ({ ...t, [j.id]: r }));
      r.success ? toast.success(`${j.name}: ${r.message}`) : toast.error(`${j.name}: ${r.error}`);
    } catch (e) {
      setTests((t) => ({ ...t, [j.id]: { success: false, error: errorMessage(e) } }));
    }
  };

  const save = async () => {
    const isEdit = Boolean(form.id);
    if (!form.name.trim() || !form.hostname.trim()) return toast.error('Name and host are required');
    if (!form.username.trim()) return toast.error('Username is required');
    if (!isEdit && !form.password) return toast.error('Password is required');
    const port = Number(form.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return toast.error('Port must be 1–65535');
    const body = {
      name: form.name.trim(),
      hostname: form.hostname.trim(),
      port,
      username: form.username.trim(),
      site: form.site?.trim() || (isEdit ? '' : null), // the API ignores null in an update
      enabled: form.enabled,
      platform: 'linux',
    };
    if (form.password) body.password = form.password;
    setSaving(true);
    try {
      if (isEdit) await updateJumpHostApi(form.id, body);
      else await createJumpHostApi(body);
      toast.success(`Jump host "${body.name}" ${isEdit ? 'updated' : 'created'}`);
      setForm(null);
      reload(true);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the jump host failed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = (j) =>
    ask({
      title: `Delete jump host "${j.name}"`,
      danger: true,
      warning: j.policies?.length
        ? `Used by ${j.policies.length} route polic${j.policies.length > 1 ? 'ies' : 'y'} (${j.policies.map((p) => p.name).join(', ')}). It is removed from them; a policy left without jump hosts cannot be used.`
        : 'Not used by any route policy.',
      changes: [`${j.name} (${j.hostname}:${j.port}) moves to Settings > Recycle Bin and can be restored there`, 'Nothing is changed on any device'],
      confirmLabel: 'Delete jump host',
      onConfirm: async () => {
        try {
          await deleteJumpHostApi(j.id);
          toast.success(`Jump host "${j.name}" deleted`);
          reload(true);
          onChanged();
        } catch (e) {
          toast.error(errorMessage(e, 'Delete failed'));
        }
      },
    });

  const columns = [
    { key: 'name', label: 'Jump host', width: 200 },
    { key: 'host', label: 'Host : port', width: 180 },
    { key: 'username', label: 'Login', width: 150 },
    { key: 'policies', label: 'Used by' },
    { key: 'enabled', label: 'Status', width: 110 },
    { key: 'test', label: 'Last test' },
    { key: 'actions', label: '', align: 'right', width: 140 },
  ];
  const renderCell = (j, col) => {
    switch (col.key) {
      case 'name':
        return (
          <div>
            <div className={styles.cellMain}>{j.name}</div>
            {j.site && <div className={styles.cellSub}>{j.site}</div>}
          </div>
        );
      case 'host':
        return (
          <span className={styles.mono}>
            {j.hostname}:{j.port}
          </span>
        );
      case 'username':
        return (
          <div>
            <div className={styles.mono}>{j.username || '—'}</div>
            <div className={styles.cellSub}>{j.has_password ? 'Password ✓' : 'No password'}</div>
          </div>
        );
      case 'policies':
        return j.policies?.length ? j.policies.map((p) => p.name).join(', ') : <span className={styles.muted}>No policy</span>;
      case 'enabled':
        return j.enabled ? <StatusBadge label="Enabled" tone="ok" /> : <StatusBadge label="Disabled" tone="neutral" />;
      case 'test': {
        const t = tests[j.id];
        if (!t) return <span className={styles.muted}>—</span>;
        if (t.loading) return <span className={styles.muted}>Testing…</span>;
        return (
          <span className={clsx(styles.cellSub, t.success ? styles.ok : styles.bad)} title={t.error || t.server}>
            {t.success ? `✓ Login OK · ${t.elapsed_ms} ms` : `✕ ${t.error}`}
          </span>
        );
      }
      case 'actions':
        return (
          <AdminOnly>
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <IconButton icon="lucide:plug" title="Test SSH login (no commands are run)" onClick={() => runTest(j)} />
            <IconButton
              icon="lucide:pencil"
              title="Edit"
              onClick={() => setForm({ ...EMPTY_JUMP_HOST, ...j, password: '', site: j.site || '', username: j.username || '' })}
            />
            <IconButton icon="lucide:trash-2" title="Delete" danger onClick={() => remove(j)} />
          </div>
          </AdminOnly>
        );
      default:
        return j[col.key];
    }
  };

  return (
    <>
      <div className={clsx(styles.subheaderEnd, local.filterRow)}>
        <span className={clsx(styles.cellSub, local.grow)}>NCM logs in to the jump host over SSH and tunnels to the device from there.</span>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, host, site…" />
      </div>
      {error && <div className={styles.notice}>Could not load jump hosts: {errorMessage(error)}</div>}
      <DataTable
        height="lg"
        columns={columns}
        data={rows}
        keyExtractor={(j) => j.id}
        renderCell={renderCell}
        onRowClick={
          isAdmin
            ? (j) => setForm({ ...EMPTY_JUMP_HOST, ...j, password: '', site: j.site || '', username: j.username || '' })
            : undefined
        }
        isLoading={loading && !data}
        emptyTitle={!data ? 'Jump hosts could not be loaded' : hosts.length ? 'No jump host matches' : 'No jump hosts'}
        emptyMessage={!data ? 'Use Refresh to try again.' : hosts.length ? 'Clear the search.' : 'Not needed while NCM reaches the devices directly.'}
      />
      <Modal isOpen={Boolean(form)} onClose={() => !saving && setForm(null)} title={form?.id ? 'Edit Jump Host' : 'New Jump Host'}>
        {form && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow label="Name" required full>
                <input className={styles.input} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. bastion-site-b" />
              </FormRow>
              <FormRow label="Host / IP" required>
                <input className={styles.input} value={form.hostname} onChange={(e) => set('hostname', e.target.value)} />
              </FormRow>
              <FormRow label="SSH port" required>
                <input className={styles.input} type="number" min={1} max={65535} value={form.port} onChange={(e) => set('port', e.target.value)} />
              </FormRow>
              <FormRow label="Username" required>
                <input className={styles.input} autoComplete="off" value={form.username} onChange={(e) => set('username', e.target.value)} />
              </FormRow>
              <FormRow label="Password" required={!form.id} hint={form.id && form.has_password ? 'Leave blank to keep the current password' : undefined}>
                <input className={styles.input} type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} />
              </FormRow>
              <FormRow label="Site" full>
                <input className={styles.input} value={form.site} onChange={(e) => set('site', e.target.value)} />
              </FormRow>
              <label className={styles.checkboxRow}>
                <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
                Enabled (disabled jump hosts are skipped)
              </label>
            </div>
            {form.updated_at && <div className={styles.cellSub}>Updated {timeAgo(form.updated_at)} · {formatDateTime(form.updated_at)}</div>}
            <div className={styles.formActions}>
              <Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>
                Cancel
              </Button>
              <Button variant="primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save jump host'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

/* ═════════════════════════════ Page ═════════════════════════════ */

/** Data of another tab that this tab needs and that could not be loaded. */
const LoadNotice = ({ what, state }) => (
  <div className={styles.notice}>
    Could not load the {what}: {errorMessage(state.error)}{' '}
    <button type="button" className={styles.linkButton} onClick={() => state.reload()}>
      Retry
    </button>
  </div>
);

const Routing = () => {
  const [params, setParams] = useUrlParams();
  const tab = TABS.some((t) => t.key === params.tab) ? params.tab : 'devices';
  const [ask, confirmDialog] = useConfirm();
  const [footer, setFooter] = useState({});
  const [createIn, setCreateIn] = useState(null); // the tab whose empty form has to open
  const clearCreate = useCallback(() => setCreateIn(null), []);
  const policiesState = useLoader(() => listRoutePoliciesApi({ page_size: 500 }), []);
  const jumpHostsState = useLoader(() => listJumpHostsApi({ page_size: 500 }), []);
  const policies = useMemo(() => policiesState.data?.items || [], [policiesState.data]);
  const jumpHosts = useMemo(() => jumpHostsState.data?.items || [], [jumpHostsState.data]);

  const openTab = (key, extra = {}) =>
    setParams({ tab: key === 'devices' ? null : key, policy: null, ...extra }, { push: true });
  const tabs = TABS.map((t) => ({
    ...t,
    count: t.key === 'policies' ? (policiesState.data ? policies.length : null) : t.key === 'jump-hosts' ? (jumpHostsState.data ? jumpHosts.length : null) : null,
  }));

  const newButton =
    tab === 'policies' ? (
      <AdminOnly>
        <Button variant="primary" size="sm" onClick={() => setCreateIn('policies')}>
          <Icon icon="lucide:plus" width={14} /> New route policy
        </Button>
      </AdminOnly>
    ) : tab === 'jump-hosts' ? (
      <AdminOnly>
        <Button variant="primary" size="sm" onClick={() => setCreateIn('jump-hosts')}>
          <Icon icon="lucide:plus" width={14} /> New jump host
        </Button>
      </AdminOnly>
    ) : null;

  return (
    <NcmPage
      title="Routing"
      adminNote="Only administrators can change routes, route policies and jump hosts."
      icon="lucide:route"
      description="How NCM reaches each device over SSH: directly or through a jump host."
      actions={newButton}
      tabs={<PageTabs tabs={tabs} value={tab} onChange={openTab} />}
      footer={footer}
    >
      {tab === 'devices' && policiesState.error && (
        <LoadNotice what="route policies" state={policiesState} />
      )}
      {tab === 'policies' && jumpHostsState.error && (
        <LoadNotice what="jump hosts" state={jumpHostsState} />
      )}
      {tab === 'devices' && <DevicesTab policies={policies} hasPolicies={Boolean(policiesState.data)} ask={ask} setFooter={setFooter} initialPolicy={params.policy} />}
      {tab === 'policies' && (
        <PoliciesTab
          policiesState={policiesState}
          jumpHosts={jumpHosts}
          hasJumpHosts={Boolean(jumpHostsState.data)}
          ask={ask}
          setFooter={setFooter}
          isCreating={createIn === 'policies'}
          onCreateOpened={clearCreate}
          openDevices={(id) => openTab('devices', { policy: id })}
        />
      )}
      {tab === 'jump-hosts' && (
        <JumpHostsTab
          jumpHostsState={jumpHostsState}
          ask={ask}
          setFooter={setFooter}
          isCreating={createIn === 'jump-hosts'}
          onCreateOpened={clearCreate}
          onChanged={() => policiesState.reload(true)}
        />
      )}
      {confirmDialog}
    </NcmPage>
  );
};

export default Routing;
