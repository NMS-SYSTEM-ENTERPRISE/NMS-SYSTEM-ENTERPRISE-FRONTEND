'use client';

/**
 * NCM · sFlow — sFlow export on Aruba CX switches.
 * Flow: Check (read-only "show sflow") → Configure: Preview (dry run, per device) → confirm → Apply
 * (config + verify + write memory). Devices already set correctly are skipped.
 */
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  configureSflowApi,
  discoverSflowApi,
  listSflowDevicesApi,
  listSflowJobsApi,
} from '@/networking/ncm/ncm-apis';
import { useDateRange } from '@/contexts/date-range';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  WriterOnly,
  DataTable,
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
  useUrlParams,
} from '../shared/components';
import { errorMessage, formatDateTime, timeAgo } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import local from './sflow.module.css';

// Flow collector = the NMS server this UI is served from (management server or client server).
// Unknown when the page is opened by name or on the server itself: the switches need its address.
const PAGE_HOST = typeof window !== 'undefined' ? window.location?.hostname || '' : '';
const DEFAULTS = {
  collector_ip: /^(\d{1,3}\.){3}\d{1,3}$/.test(PAGE_HOST) && !PAGE_HOST.startsWith('127.') ? PAGE_HOST : '',
  collector_port: 6343,
  sampling_rate: 4096,
  polling_interval: 30,
};

const STATE = {
  CONFIGURED: { label: 'Enabled', tone: 'ok', hint: 'sFlow is on (seen on the device at the last check).' },
  VERIFIED: { label: 'Enabled', tone: 'ok', hint: 'Configured by NCM and verified on the device.' },
  NOT_CONFIGURED: { label: 'Not configured', tone: 'neutral', hint: 'sFlow is off on the device.' },
  FAILED: { label: 'Failed', tone: 'critical', hint: 'The last configure attempt failed. See History.' },
  UNSUPPORTED: { label: 'Unsupported', tone: 'medium', hint: 'NCM cannot automate sFlow on this device.' },
  UNKNOWN: { label: 'Not checked', tone: 'neutral', hint: 'Click Check to read the current sFlow settings.' },
};
const getSflowState = (d) => STATE[d.configuration_status] || STATE.UNKNOWN;
const isEnabled = (d) => ['CONFIGURED', 'VERIFIED'].includes(d.configuration_status);

const TABS = [
  { key: 'devices', label: 'Devices', icon: 'lucide:server', hint: 'Aruba CX switches managed by NCM' },
  { key: 'history', label: 'History', icon: 'lucide:history', hint: 'Every preview and configure run' },
];

const CHIPS = [
  { key: '', label: 'All' },
  { key: 'enabled', label: 'Enabled', test: isEnabled },
  { key: 'off', label: 'Not configured', test: (d) => d.configuration_status === 'NOT_CONFIGURED' },
  { key: 'unknown', label: 'Not checked', test: (d) => !d.configuration_status || d.configuration_status === 'UNKNOWN' },
  { key: 'failed', label: 'Failed', test: (d) => ['FAILED', 'UNSUPPORTED'].includes(d.configuration_status) },
];

/** Result of one configure job, in words. */
const getJobOutcome = (job) => {
  if (!job) return { label: '—', tone: 'unknown' };
  const configResult = job.configuration_result || {};
  if (job.status === 'DRY_RUN') return { label: 'Will change', tone: 'medium', commands: configResult.commands_to_apply || [] };
  if (job.status === 'COMPLETED' && configResult.skipped) return { label: 'Already correct', tone: 'ok', commands: [] };
  if (job.status === 'COMPLETED' && job.dry_run) return { label: 'Previewed', tone: 'neutral', commands: [] };
  if (job.status === 'COMPLETED') return { label: 'Applied & verified', tone: 'ok', commands: configResult.commands_applied || [] };
  if (job.status === 'UNSUPPORTED') return { label: 'Unsupported', tone: 'medium', error: job.error_message };
  if (job.status === 'FAILED') return { label: 'Failed', tone: 'critical', error: job.error_message || job.error_code, commands: configResult.commands_applied || [] };
  return { label: job.status, tone: 'active' };
};

/* ═════════════════════════ Configure (preview → apply) ═════════════════════════ */

const ConfigureModal = ({ devices, onClose, onDone, ask }) => {
  const single = devices.length === 1 ? devices[0] : null;
  const [form, setForm] = useState({ ...DEFAULTS, agent_ip: single?.ip_address || '' });
  const [phase, setPhase] = useState('edit'); // edit | previewing | previewed | applying | done
  const [results, setResults] = useState({}); // device_id -> { job | error }
  const [current, setCurrent] = useState(null);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (phase === 'previewed') setPhase('edit'); // settings changed: preview again
  };
  const busy = phase === 'previewing' || phase === 'applying';

  const validate = () => {
    const ip = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (!ip.test(form.collector_ip.trim())) return 'Collector IP must be an IPv4 address';
    if (single && form.agent_ip && !ip.test(form.agent_ip.trim())) return 'Agent IP must be an IPv4 address';
    const port = Number(form.collector_port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return 'Collector port must be 1–65535';
    const s = Number(form.sampling_rate);
    if (!Number.isInteger(s) || s < 1 || s > 1000000) return 'Sampling rate must be 1–1000000';
    const p = Number(form.polling_interval);
    if (!Number.isInteger(p) || p < 0 || p > 3600) return 'Polling interval must be 0–3600 s';
    return null;
  };

  const buildRequestBody = (d, dryRun) => ({
    device_id: d.device_id,
    collector_ip: form.collector_ip.trim(),
    collector_port: Number(form.collector_port),
    sampling_rate: Number(form.sampling_rate),
    polling_interval: Number(form.polling_interval),
    agent_ip: single ? form.agent_ip.trim() || null : null, // bulk: each switch uses its own IP
    dry_run: dryRun,
  });

  const runAll = async (list, dryRun) => {
    for (const d of list) {
      setCurrent(d.device_id);
      try {
        const job = await configureSflowApi(buildRequestBody(d, dryRun));
        setResults((r) => ({ ...r, [d.device_id]: { job } }));
      } catch (e) {
        setResults((r) => ({ ...r, [d.device_id]: { error: errorMessage(e) } }));
      }
    }
    setCurrent(null);
  };

  const preview = async () => {
    const err = validate();
    if (err) return toast.error(err);
    setResults({});
    setPhase('previewing');
    await runAll(devices, true);
    setPhase('previewed');
  };

  const devicesToChange = devices.filter((d) => results[d.device_id]?.job?.status === 'DRY_RUN');

  const apply = () => {
    const commands = results[devicesToChange[0]?.device_id]?.job?.configuration_result?.commands_to_apply || [];
    ask({
      title: `Configure sFlow on ${devicesToChange.length} switch${devicesToChange.length > 1 ? 'es' : ''}`,
      danger: true,
      warning:
        'Changes the running configuration, verifies it with "show sflow" and saves it (write memory). Each switch is locked while it is configured.',
      changes: [
        ...devicesToChange.slice(0, 6).map((d) => `${d.display_name || d.ip_address} (${d.ip_address})`),
        devicesToChange.length > 6 && `…and ${devicesToChange.length - 6} more`,
        `Commands: ${commands.join(' ; ')}${single ? '' : ' (agent-ip = each switch’s own IP)'}`,
      ].filter(Boolean),
      confirmLabel: 'Configure sFlow',
      onConfirm: async () => {
        setPhase('applying');
        setResults((r) => {
          const n = { ...r };
          devicesToChange.forEach((d) => delete n[d.device_id]);
          return n;
        });
        await runAll(devicesToChange, false);
        setPhase('done');
        onDone(false);
      },
    });
  };

  const counts = useMemo(() => {
    const c = { change: 0, ok: 0, bad: 0 };
    Object.values(results).forEach((r) => {
      const o = r.error ? { tone: 'critical' } : getJobOutcome(r.job);
      if (o.tone === 'ok') c.ok += 1;
      else if (o.tone === 'medium' && r.job?.status === 'DRY_RUN') c.change += 1;
      else c.bad += 1;
    });
    return c;
  }, [results]);

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : () => onClose(phase === 'done' ? counts : null)}
      title={single ? `Configure sFlow · ${single.display_name || single.ip_address}` : `Configure sFlow · ${devices.length} switches`}
      className={styles.wideModal}
    >
      <div className={styles.form}>
        <ol className={local.steps}>
          <li className={clsx(phase === 'edit' && local.stepOn)}>1 Settings</li>
          <li className={clsx(['previewing', 'previewed'].includes(phase) && local.stepOn)}>2 Preview (no change)</li>
          <li className={clsx(['applying', 'done'].includes(phase) && local.stepOn)}>3 Apply</li>
        </ol>
        <div className={styles.formGrid}>
          <FormRow label="Collector IP" required>
            <input className={styles.input} value={form.collector_ip} disabled={busy} onChange={(e) => set('collector_ip', e.target.value)} />
          </FormRow>
          <FormRow label="Collector UDP port" required>
            <input className={styles.input} type="number" value={form.collector_port} disabled={busy} onChange={(e) => set('collector_port', e.target.value)} />
          </FormRow>
          <FormRow label="Sampling rate (1 in N packets)" required>
            <input className={styles.input} type="number" value={form.sampling_rate} disabled={busy} onChange={(e) => set('sampling_rate', e.target.value)} />
          </FormRow>
          <FormRow label="Counter polling (s)" required>
            <input className={styles.input} type="number" value={form.polling_interval} disabled={busy} onChange={(e) => set('polling_interval', e.target.value)} />
          </FormRow>
          {single ? (
            <FormRow label="Agent IP" hint="Source address in the sFlow datagrams; normally the switch's management IP" full>
              <input className={styles.input} value={form.agent_ip} disabled={busy} onChange={(e) => set('agent_ip', e.target.value)} />
            </FormRow>
          ) : (
            <div className={clsx(styles.cellSub, local.full)}>Agent IP: each switch uses its own management IP.</div>
          )}
        </div>

        {Object.keys(results).length > 0 || busy ? (
          <div className={local.resultList}>
            {devices.map((d) => {
              const r = results[d.device_id];
              const running = current === d.device_id;
              const o = r ? (r.error ? { label: 'Failed', tone: 'critical', error: r.error } : getJobOutcome(r.job)) : null;
              return (
                <div key={d.device_id} className={local.resultRow}>
                  <div className={local.resultDevice}>
                    <div className={styles.cellMain}>{d.display_name || d.ip_address}</div>
                    <div className={clsx(styles.cellSub, styles.mono)}>{d.ip_address}</div>
                  </div>
                  <div className={local.resultBody}>
                    {running ? (
                      <span className={styles.muted}>
                        <Icon icon="lucide:loader-2" width={13} className="spin" /> {phase === 'applying' ? 'Configuring, verifying, saving…' : 'Reading the switch…'}
                      </span>
                    ) : o ? (
                      <>
                        <StatusBadge label={o.label} tone={o.tone} />
                        {o.error && <div className={clsx(styles.cellSub, styles.bad)}>{o.error}</div>}
                        {o.error && o.commands?.length > 0 && (
                          <div className={styles.cellSub}>These commands were already sent to the switch:</div>
                        )}
                        {o.commands?.length > 0 && <pre className={local.cmds}>{o.commands.join('\n')}</pre>}
                      </>
                    ) : (
                      <span className={styles.muted}>Waiting…</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={clsx(styles.notice, styles.noticeInfo)}>
            Preview logs in to {single ? 'the switch' : `each of the ${devices.length} switches`}, reads <span className={styles.mono}>show sflow</span> and lists the commands that would be sent. Nothing is changed until you confirm Apply.
          </div>
        )}

        {phase === 'previewed' && (
          <div className={styles.cellSub}>
            {counts.change} to change · {counts.ok} already correct{counts.bad ? ` · ${counts.bad} cannot be configured` : ''}
          </div>
        )}

        <div className={styles.formActions}>
          <Button variant="secondary" onClick={() => onClose(phase === 'done' ? counts : null)} disabled={busy}>
            {phase === 'done' ? 'Close' : 'Cancel'}
          </Button>
          {phase !== 'done' && (
            <Button variant={phase === 'previewed' ? 'secondary' : 'primary'} onClick={preview} disabled={busy}>
              <Icon icon={phase === 'previewing' ? 'lucide:loader-2' : 'lucide:eye'} width={15} className={phase === 'previewing' ? 'spin' : undefined} />{' '}
              {phase === 'previewing' ? 'Previewing…' : phase === 'previewed' ? 'Preview again' : 'Preview changes'}
            </Button>
          )}
          {(phase === 'previewed' || phase === 'applying') && (
            <Button variant="primary" onClick={apply} disabled={busy || !devicesToChange.length} title={devicesToChange.length ? undefined : 'Nothing to change'}>
              <Icon icon={phase === 'applying' ? 'lucide:loader-2' : 'lucide:check'} width={15} className={phase === 'applying' ? 'spin' : undefined} />{' '}
              {phase === 'applying' ? 'Applying…' : devicesToChange.length ? `Apply to ${devicesToChange.length}` : 'Nothing to change'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

/* ═════════════════════════════ Devices tab ═════════════════════════════ */

const DevicesTab = ({ state, ask, setFooter }) => {
  const { data, loading, error, reload } = state;
  const [search, setSearch] = useState('');
  const [chip, setChip] = useState('');
  const [selected, setSelected] = useState([]);
  const [checking, setChecking] = useState({}); // device_id -> true | error string
  const [configuring, setConfiguring] = useState(null);
  const devices = useMemo(() => data || [], [data]);

  const chipCounts = useMemo(() => {
    const c = {};
    CHIPS.forEach((k) => (c[k.key] = k.test ? devices.filter(k.test).length : devices.length));
    return c;
  }, [devices]);

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    const test = CHIPS.find((c) => c.key === chip)?.test;
    return devices
      .filter((d) => !test || test(d))
      .filter((d) => !q || [d.display_name, d.ip_address, d.model, d.collector_ip].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
  }, [devices, search, chip]);

  const check = async (list) => {
    let failedCount = 0;
    for (const d of list) {
      setChecking((c) => ({ ...c, [d.device_id]: true }));
      try {
        const r = await discoverSflowApi(d.device_id);
        setChecking((c) => ({ ...c, [d.device_id]: r.supports_sflow ? false : r.unsupported_reason || 'Not supported' }));
      } catch (e) {
        failedCount += 1;
        setChecking((c) => ({ ...c, [d.device_id]: errorMessage(e, 'Check failed') }));
      }
    }
    reload(true);
    if (failedCount && list.length > 1) toast.warning(`Checked ${list.length - failedCount} of ${list.length} switches, ${failedCount} failed`);
    else if (list.length > 1) toast.success(`Checked ${list.length} switches`);
  };

  useEffect(() => {
    setFooter({
      status: (
        <>
          <FooterStat label="Aruba CX switches" value={data ? devices.length : null} />
          <FooterStat label="sFlow enabled" value={data ? chipCounts.enabled : null} tone="ok" />
          <FooterStat label="not configured" value={data ? chipCounts.off : null} />
          <FooterStat label="not checked" value={data ? chipCounts.unknown : null} onClick={() => setChip('unknown')} />
          {(search || chip) && (
            <span>
              Showing {rows.length} of {devices.length}
            </span>
          )}
        </>
      ),
      actions: <RefreshButton loading={loading} onClick={() => reload()} />,
    });
  }, [data, loading, rows.length, chipCounts, search, chip]); // eslint-disable-line react-hooks/exhaustive-deps

  const isAllSelected = rows.length > 0 && rows.every((r) => selected.includes(r.device_id));
  const toggleAll = () => setSelected(isAllSelected ? [] : rows.map((r) => r.device_id));
  const toggleDevice = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const selectedRows = devices.filter((d) => selected.includes(d.device_id));
  const isChecking = Object.values(checking).some((v) => v === true);

  const columns = [
    { key: 'select', width: 44, label: <input type="checkbox" checked={isAllSelected} onChange={toggleAll} aria-label="Select all" /> },
    { key: 'device', label: 'Switch' },
    { key: 'model', label: 'Model / OS' },
    { key: 'state', label: 'sFlow' },
    { key: 'collector', label: 'Collector · agent' },
    { key: 'rates', label: 'Sampling · polling' },
    { key: 'checked', label: 'Last checked' },
    { key: 'actions', label: '', align: 'right', width: 90 },
  ];

  const renderCell = (d, col) => {
    const st = getSflowState(d);
    switch (col.key) {
      case 'select':
        return <input type="checkbox" checked={selected.includes(d.device_id)} onChange={() => toggleDevice(d.device_id)} onClick={(e) => e.stopPropagation()} aria-label={`Select ${d.display_name}`} />;
      case 'device':
        return (
          <div>
            <div className={clsx(styles.cellMain, styles.ellipsis)}>{d.display_name || '—'}</div>
            <div className={clsx(styles.cellSub, styles.mono)}>{d.ip_address}</div>
          </div>
        );
      case 'model':
        return d.model || d.os_version ? (
          <div title={d.model}>
            <div className={styles.ellipsis}>{d.model || '—'}</div>
            <div className={clsx(styles.cellSub, styles.mono)}>{d.os_version || ''}</div>
          </div>
        ) : (
          <span className={styles.muted}>—</span>
        );
      case 'state': {
        const c = checking[d.device_id];
        if (c === true)
          return (
            <span className={styles.muted}>
              <Icon icon="lucide:loader-2" width={13} className="spin" /> Checking…
            </span>
          );
        return (
          <div>
            <StatusBadge label={st.label} tone={st.tone} hint={d.last_error || st.hint} />
            {d.operational_status && isEnabled(d) && <div className={styles.cellSub}>{d.operational_status === 'RUNNING' ? 'Running' : 'Stopped'}</div>}
            {typeof c === 'string' && <div className={clsx(styles.cellSub, styles.bad, styles.ellipsis)} title={c}>{c}</div>}
          </div>
        );
      }
      case 'collector':
        return d.collector_ip ? (
          <div>
            <span
              className={clsx(styles.mono, DEFAULTS.collector_ip && d.collector_ip !== DEFAULTS.collector_ip && styles.warn)}
              title={DEFAULTS.collector_ip && d.collector_ip !== DEFAULTS.collector_ip ? `Not the NMS collector (${DEFAULTS.collector_ip})` : undefined}
            >
              {d.collector_ip}:{d.collector_port || '—'}
            </span>
            <div className={clsx(styles.cellSub, styles.mono, styles.noWrap)}>agent {d.agent_ip || '—'}</div>
          </div>
        ) : (
          <span className={styles.muted}>—</span>
        );
      case 'rates':
        return d.sampling_rate ? (
          <span className={styles.cellSub}>
            1:{d.sampling_rate} · {d.polling_interval ?? '—'}s
          </span>
        ) : (
          <span className={styles.muted}>—</span>
        );
      case 'checked':
        return d.last_checked_at ? (
          <span className={styles.cellSub} title={formatDateTime(d.last_checked_at)}>
            {timeAgo(d.last_checked_at)}
          </span>
        ) : (
          <span className={styles.muted}>Never</span>
        );
      case 'actions':
        return (
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <WriterOnly>
              <IconButton icon="lucide:scan-search" title='Check: read "show sflow" (no change)' disabled={checking[d.device_id] === true} onClick={() => check([d])} />
            </WriterOnly>
            <AdminOnly>
              <IconButton icon="lucide:settings-2" title="Configure sFlow…" onClick={() => setConfiguring([d])} />
            </AdminOnly>
          </div>
        );
      default:
        return d[col.key] ?? '—';
    }
  };

  return (
    <>
      <div className={clsx(styles.subheaderEnd, local.filterRow)}>
        <div className={styles.chipRow}>
          {CHIPS.map((c) => (
            <button key={c.key || 'all'} type="button" className={clsx(styles.chip, chip === c.key && styles.chipActive)} onClick={() => setChip(c.key)}>
              {c.label} {chipCounts[c.key] ?? 0}
            </button>
          ))}
        </div>
        <SearchBox value={search} onChange={setSearch} placeholder="Search switch, IP, model, collector…" />
      </div>

      {selected.length > 0 && (
        <div className={local.bulkBar}>
          <span className={styles.cellMain}>{selected.length} selected</span>
          <button type="button" className={styles.linkButton} onClick={() => setSelected([])}>
            Clear
          </button>
          <WriterOnly>
            <Button variant="secondary" size="sm" disabled={isChecking} onClick={() => check(selectedRows)}>
              <Icon icon="lucide:scan-search" width={14} /> Check {selected.length}
            </Button>
          </WriterOnly>
          <AdminOnly>
            <Button variant="primary" size="sm" onClick={() => setConfiguring(selectedRows)}>
              <Icon icon="lucide:settings-2" width={14} /> Configure {selected.length}…
            </Button>
          </AdminOnly>
        </div>
      )}

      {error && <div className={styles.notice}>Could not load switches: {errorMessage(error)}</div>}

      <DataTable
        height="lg"
        className={styles.fitTable}
        columns={columns}
        data={rows}
        keyExtractor={(d) => d.device_id}
        renderCell={renderCell}
        onRowClick={(d) => toggleDevice(d.device_id)}
        isLoading={loading && !data}
        emptyTitle={devices.length ? 'No switch matches' : 'No Aruba CX switches in NCM'}
        emptyMessage={devices.length ? 'Clear the search or choose All.' : 'sFlow automation supports Aruba CX switches that are enrolled and Managed in NCM.'}
      />

      {configuring && (
        <ConfigureModal
          devices={configuring}
          ask={ask}
          onDone={() => reload(true)}
          onClose={(counts) => {
            setConfiguring(null);
            setSelected([]);
            reload(true);
            if (counts?.bad) toast.warning(`sFlow configure finished: ${counts.ok} correct, ${counts.bad} failed or not supported — see the results in History`);
            else if (counts) toast.success('sFlow configure finished — see the results in History');
          }}
        />
      )}
    </>
  );
};

/* ═════════════════════════════ History tab ═════════════════════════════ */

const HistoryTab = ({ names, setFooter }) => {
  const { hasDateRange, timeParams } = useDateRange();
  const { data, loading, error, reload } = useLoader(() => listSflowJobsApi({ limit: 300, ...timeParams }), [timeParams]);
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState(null);
  const jobs = useMemo(() => data || [], [data]);
  const failed = (j) => ['FAILED', 'UNSUPPORTED'].includes(j.status);
  const filtered = jobs.filter(
    (j) => !kind || (kind === 'apply' && !j.dry_run) || (kind === 'preview' && j.dry_run) || (kind === 'failed' && failed(j))
  );

  useEffect(() => {
    setFooter({
      status: (
        <>
          <FooterStat label="runs" value={data ? jobs.length : null} />
          <FooterStat label="applied" value={data ? jobs.filter((j) => !j.dry_run && j.status === 'COMPLETED').length : null} tone="ok" />
          <FooterStat label="failed" value={data ? jobs.filter((j) => ['FAILED', 'UNSUPPORTED'].includes(j.status)).length : null} tone="bad" />
        </>
      ),
      actions: <RefreshButton loading={loading} onClick={() => reload()} />,
    });
  }, [data, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const formatJobDuration = (j) => (j.started_at && j.completed_at ? `${Math.max(0, Math.round((new Date(j.completed_at) - new Date(j.started_at)) / 1000))} s` : '—');
  const columns = [
    { key: 'id', label: 'Run', width: 70 },
    { key: 'device', label: 'Switch', width: 200 },
    { key: 'type', label: 'Type', width: 110 },
    { key: 'outcome', label: 'Result', width: 170 },
    { key: 'settings', label: 'Settings' },
    { key: 'started', label: 'Started', width: 140 },
    { key: 'dur', label: 'Took', width: 70 },
  ];
  const renderCell = (j, col) => {
    const o = getJobOutcome(j);
    switch (col.key) {
      case 'id':
        return <span className={styles.mono}>#{j.id}</span>;
      case 'device': {
        const n = names[j.device_id];
        return (
          <div>
            <div className={clsx(styles.cellMain, styles.ellipsis)}>{n?.display_name || `Device ${j.device_id}`}</div>
            <div className={clsx(styles.cellSub, styles.mono)}>{n?.ip_address || ''}</div>
          </div>
        );
      }
      case 'type':
        return j.dry_run ? <span className={styles.cellSub}>Preview</span> : <span>Configure</span>;
      case 'outcome':
        return (
          <div>
            <StatusBadge label={o.label} tone={o.tone} />
            {o.error && <div className={clsx(styles.cellSub, styles.bad, styles.ellipsis)} title={o.error}>{o.error}</div>}
          </div>
        );
      case 'settings':
        return (
          <span className={clsx(styles.cellSub, styles.mono)}>
            {j.collector_ip}:{j.collector_port} · 1:{j.sampling_rate} · {j.polling_interval}s{j.agent_ip ? ` · agent ${j.agent_ip}` : ''}
          </span>
        );
      case 'started':
        return (
          <span className={styles.cellSub} title={formatDateTime(j.started_at || j.created_at)}>
            {hasDateRange ? formatDateTime(j.started_at || j.created_at) : timeAgo(j.started_at || j.created_at)}
          </span>
        );
      case 'dur':
        return <span className={styles.cellSub}>{formatJobDuration(j)}</span>;
      default:
        return j[col.key];
    }
  };

  const o = open ? getJobOutcome(open) : null;
  const configResult = open?.configuration_result || {};
  return (
    <>
      <div className={clsx(styles.subheaderEnd, local.filterRow)}>
        <div className={styles.chipRow}>
          {[
            ['', 'All', jobs.length],
            ['apply', 'Configure', jobs.filter((j) => !j.dry_run).length],
            ['preview', 'Preview', jobs.filter((j) => j.dry_run).length],
            ['failed', 'Failed', jobs.filter((j) => ['FAILED', 'UNSUPPORTED'].includes(j.status)).length],
          ].map(([k, l, n]) => (
            <button key={k || 'all'} type="button" className={clsx(styles.chip, kind === k && styles.chipActive)} onClick={() => setKind(k)}>
              {l} {n}
            </button>
          ))}
        </div>
      </div>
      {error && <div className={styles.notice}>Could not load history: {errorMessage(error)}</div>}
      <DataTable
        height="lg"
        columns={columns}
        data={filtered}
        keyExtractor={(j) => j.id}
        renderCell={renderCell}
        onRowClick={setOpen}
        isLoading={loading && !data}
        emptyTitle={hasDateRange ? 'No runs in the selected period' : 'No runs'}
        emptyMessage="Previews and configure runs appear here."
      />
      <Modal isOpen={Boolean(open)} onClose={() => setOpen(null)} title={open ? `sFlow run #${open.id}` : ''} className={styles.mediumModal}>
        {open && (
          <div className={styles.form}>
            <dl className={local.dl}>
              <dt>Switch</dt>
              <dd>{names[open.device_id]?.display_name || open.device_id} <span className={styles.mono}>{names[open.device_id]?.ip_address}</span></dd>
              <dt>Type</dt>
              <dd>{open.dry_run ? 'Preview (no change)' : 'Configure'}</dd>
              <dt>Result</dt>
              <dd>
                <StatusBadge label={o.label} tone={o.tone} /> {open.error_code && <span className={styles.mono}>{open.error_code}</span>}
              </dd>
              {open.error_message && (
                <>
                  <dt>Error</dt>
                  <dd className={styles.bad}>{open.error_message}</dd>
                </>
              )}
              <dt>Settings</dt>
              <dd className={styles.mono}>
                collector {open.collector_ip}:{open.collector_port}, sampling 1:{open.sampling_rate}, polling {open.polling_interval}s, agent {open.agent_ip || '—'}
              </dd>
              <dt>Before</dt>
              <dd className={styles.mono}>
                {open.discovery_result?.current_config
                  ? open.discovery_result.current_config.enabled
                    ? `enabled, collector ${open.discovery_result.current_config.collector_ip}:${open.discovery_result.current_config.collector_port}`
                    : 'sFlow off'
                  : open.discovery_result?.unsupported_reason || '—'}
              </dd>
              <dt>Started</dt>
              <dd>{formatDateTime(open.started_at || open.created_at)} · took {formatJobDuration(open)}</dd>
            </dl>
            {o.commands?.length > 0 && (
              <>
                <div className={styles.cellMain}>{open.dry_run ? 'Commands that would be sent' : 'Commands sent'}</div>
                <pre className={local.cmds}>{o.commands.join('\n')}</pre>
              </>
            )}
            {configResult.output && (
              <>
                <div className={styles.cellMain}>Device output</div>
                <pre className={local.cmds}>{configResult.output}</pre>
              </>
            )}
            {open.verification_result && (
              <div className={clsx(styles.cellSub, open.verification_result.verification_passed ? styles.ok : styles.bad)}>
                Verification: {open.verification_result.verification_passed ? 'passed (show sflow matches)' : `failed${open.verification_result.error ? `: ${open.verification_result.error}` : ''}`}
              </div>
            )}
            <div className={styles.formActions}>
              <Button variant="secondary" onClick={() => setOpen(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

/* ═════════════════════════════ Page ═════════════════════════════ */

const SFlow = () => {
  const [params, setParams] = useUrlParams();
  const tab = params.tab === 'history' ? 'history' : 'devices';
  const [ask, confirmDialog] = useConfirm();
  const [footer, setFooter] = useState({});
  const devicesState = useLoader(listSflowDevicesApi, []);
  const names = useMemo(() => Object.fromEntries((devicesState.data || []).map((d) => [d.device_id, d])), [devicesState.data]);

  return (
    <NcmPage
      title="sFlow"
      adminNote="Only administrators can configure sFlow. You can view the switches."
      icon="lucide:activity"
      description="Makes the Aruba CX switches send their traffic data to Traffic Flow."
      tabs={<PageTabs tabs={TABS} value={tab} onChange={(k) => setParams({ tab: k === 'devices' ? null : k }, { push: true })} />}
      footer={footer}
    >
      {tab === 'devices' ? <DevicesTab state={devicesState} ask={ask} setFooter={setFooter} /> : <HistoryTab names={names} setFooter={setFooter} />}
      {confirmDialog}
    </NcmPage>
  );
};

export default SFlow;
