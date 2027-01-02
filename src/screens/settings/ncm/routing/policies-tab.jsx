'use client';

import {
  deleteRoutePolicyApi,
  updateRoutePolicyApi,
} from '@/networking/ncm/ncm-apis';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  DataTable,
  FooterStat,
  IconButton,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './routing.module.css';
import { EMPTY_POLICY, PolicyModal } from './policy-modal';

export const PoliciesTab = ({ policiesState, jumpHosts, hasJumpHosts, ask, setFooter, openDevices, isCreating, onCreateOpened }) => {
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
