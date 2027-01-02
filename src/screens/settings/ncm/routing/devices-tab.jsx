'use client';

import { Button } from '@/components/ui/button';
import {
  listDeviceRoutingApi,
  previewDeviceRouteApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import {
  AdminOnly,
  DataTable,
  FilterSelect,
  FooterStat,
  IconButton,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useLoader,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './routing.module.css';
import { SetRouteModal } from './set-route-modal';

export const MODES = {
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

export const getModeInfo = (m) => MODES[(m || 'AUTO').toUpperCase()] || MODES.AUTO;

const ModeBadge = ({ mode }) => {
  const m = getModeInfo(mode);
  return <StatusBadge label={m.label} tone={m.tone} icon={m.icon} hint={m.hint} />;
};

/* ═════════════════════════════ Devices tab ═════════════════════════════ */

const PAGE_SIZE = 200;

export const DevicesTab = ({ policies, hasPolicies, ask, setFooter, initialPolicy }) => {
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
