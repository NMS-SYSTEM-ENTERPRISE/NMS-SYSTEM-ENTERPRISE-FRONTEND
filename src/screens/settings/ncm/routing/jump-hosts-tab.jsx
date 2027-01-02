'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createJumpHostApi,
  deleteJumpHostApi,
  testJumpHostApi,
  updateJumpHostApi,
} from '@/networking/ncm/ncm-apis';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  DataTable,
  FooterStat,
  FormRow,
  IconButton,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import {
  errorMessage,
  formatDateTime,
  timeAgo,
} from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './routing.module.css';

/* ═════════════════════════════ Jump hosts tab ═════════════════════════════ */

const EMPTY_JUMP_HOST = { name: '', hostname: '', port: 22, username: '', password: '', site: '', enabled: true };

export const JumpHostsTab = ({ jumpHostsState, ask, setFooter, onChanged, isCreating, onCreateOpened }) => {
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
