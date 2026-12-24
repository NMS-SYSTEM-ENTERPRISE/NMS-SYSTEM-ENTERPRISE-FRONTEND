'use client';

import { Modal } from '@/components/ui/modal';
import {
  createVCenter,
  deleteVCenter,
  getVCenter,
  syncVCenter,
  testVCenter,
  updateVCenter,
} from '@/networking/network-monitoring/virtualization-apis';
import { AdminOnly, NotAdmin, useNcmAdmin } from '@/screens/ncm/shared/admin';
import { useConfirm } from '@/screens/ncm/shared/confirm';
import { useUrlParams } from '@/screens/ncm/shared/hooks';
import { errorMessage, formatDateTime, timeAgo } from '@/screens/ncm/shared/ncm-utils';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { FooterStat, FormRow, IconButton } from '@/screens/ncm/shared/primitives';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { plural, VCENTER_STATUS } from '../shared/format';
import { Page } from '../shared/frame';
import { Badge, List } from '../shared/parts';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';

const NEW = { name: '', host: '', port: 443, username: '', password: '', verify_ssl: false, enabled: true };

const VCenterForm = ({ vcenter, onClose, onSaved }) => {
  const [form, setForm] = useState({ ...NEW, ...vcenter });
  const [busy, setBusy] = useState(null); // test | save
  const [test, setTest] = useState(null);
  const isEdit = Boolean(vcenter.id);
  const sameLogin = isEdit && ['host', 'port', 'username'].every((k) => String(form[k]) === String(vcenter[k]));
  const complete = form.name.trim() && form.host.trim() && form.port && form.username.trim()
    && (form.password || sameLogin);

  const set = (field) => (e) => {
    setTest(null);
    setForm((f) => ({ ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  };
  const body = () => ({
    name: form.name, host: form.host, port: Number(form.port), username: form.username,
    password: form.password || null, verify_ssl: form.verify_ssl, enabled: form.enabled,
  });

  const runTest = async () => {
    setBusy('test');
    setTest(null);
    try {
      const { version, hosts, vms } = await testVCenter({ ...body(), vcenter_id: vcenter.id });
      setTest({ ok: true, text: `Login works. vCenter ${version}, ${plural(hosts, 'host')}, ${plural(vms, 'virtual machine')}.` });
    } catch (e) {
      setTest({ ok: false, text: errorMessage(e, 'The test failed') });
    } finally {
      setBusy(null);
    }
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy('save');
    try {
      await (isEdit ? updateVCenter(vcenter.id, body()) : createVCenter(body()));
      toast.success(isEdit ? 'vCenter saved' : 'vCenter added');
      onSaved();
    } catch (e) {
      setTest({ ok: false, text: errorMessage(e, 'The vCenter could not be saved') });
      setBusy(null);
    }
  };

  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title={isEdit ? `Edit ${vcenter.name}` : 'Add vCenter'}>
      <form className={ncm.form} onSubmit={save} autoComplete="off">
        <div className={clsx(ncm.notice, ncm.noticeInfo)}>
          A user with the Read-only role is enough to show the data. To start, stop or create virtual machines
          from the NMS, the user also needs the rights for that in the vCenter.
        </div>
        <FormRow label="Name" required>
          <input className={ncm.input} value={form.name} onChange={set('name')} maxLength={255} />
        </FormRow>
        <div className={ncm.formGrid}>
          <FormRow label="Address" required hint="IP address or name">
            <input className={ncm.input} value={form.host} onChange={set('host')} maxLength={255} />
          </FormRow>
          <FormRow label="Port" required>
            <input className={ncm.input} type="number" min={1} max={65535} value={form.port} onChange={set('port')} />
          </FormRow>
          <FormRow label="User name" required hint="For example nms@vsphere.local">
            <input className={ncm.input} value={form.username} onChange={set('username')} maxLength={255}
              autoComplete="off" />
          </FormRow>
          <FormRow label="Password" required={!sameLogin} hint={sameLogin ? 'Empty: keep the stored password' : undefined}>
            <input className={ncm.input} type="password" value={form.password} onChange={set('password')}
              maxLength={255} autoComplete="new-password" />
          </FormRow>
        </div>
        <label className={ncm.checkboxRow}>
          <input type="checkbox" checked={form.verify_ssl} onChange={set('verify_ssl')} />
          Check the certificate (leave off for a self-signed certificate)
        </label>
        <label className={ncm.checkboxRow}>
          <input type="checkbox" checked={form.enabled} onChange={set('enabled')} />
          Read this vCenter every minute
        </label>
        {test && (
          <div className={clsx(ncm.notice, test.ok && ncm.noticeInfo)} role="status">
            <span className={test.ok ? styles.testOk : undefined}>{test.text}</span>
          </div>
        )}
        <div className={ncm.formActions}>
          <button type="button" className={ncm.toolBtn} onClick={onClose} disabled={Boolean(busy)}>Cancel</button>
          <button type="button" className={ncm.toolBtn} onClick={runTest} disabled={Boolean(busy) || !complete}>
            <Icon icon={busy === 'test' ? 'lucide:loader-2' : 'lucide:plug'} width={14}
              className={busy === 'test' ? 'spin' : undefined} />
            Test login
          </button>
          <button type="submit" className={clsx(ncm.toolBtn, ncm.toolBtnPrimary)} disabled={Boolean(busy) || !complete}>
            {busy === 'save' && <Icon icon="lucide:loader-2" width={14} className="spin" />}
            {busy === 'save' ? 'Reading the vCenter…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

const VCenters = () => {
  const { vcenters, loading, reload } = useVCenters();
  const isAdmin = useNcmAdmin();
  const [url, setUrl] = useUrlParams();
  const [form, setForm] = useState(null);
  const [syncing, setSyncing] = useState(null);
  const [ask, dialog] = useConfirm();

  // "Add vCenter" on the other pages leads here
  useEffect(() => {
    if (url.add && isAdmin) {
      setForm({});
      setUrl({ add: null });
    }
  }, [url.add, isAdmin, setUrl]);

  const edit = (v) =>
    getVCenter(v.id).then(setForm, (e) => toast.error(errorMessage(e, 'The vCenter could not be opened')));
  const sync = async (v) => {
    setSyncing(v.id);
    try {
      await syncVCenter(v.id);
      toast.success(`${v.name} was read`);
    } catch (e) {
      toast.error(errorMessage(e, 'The vCenter could not be read'));
    } finally {
      setSyncing(null);
      reload(true);
    }
  };
  const remove = (v) =>
    ask({
      title: `Delete ${v.name}?`,
      danger: true,
      warning: 'The stored history of this vCenter is deleted for good.',
      changes: [
        `${plural(v.host_count, 'host')} and ${plural(v.vm_count, 'virtual machine')} disappear from the NMS`,
        'Their usage history and events are deleted',
        'Nothing changes in the vCenter itself',
      ],
      confirmLabel: 'Delete',
      onConfirm: () =>
        deleteVCenter(v.id).then(
          () => {
            toast.success(`${v.name} deleted`);
            reload(true);
          },
          (e) => toast.error(errorMessage(e, 'The vCenter could not be deleted'))
        ),
    });

  const columns = [
    { key: 'name', label: 'Name', sortBy: (v) => v.name },
    { key: 'host', label: 'Address', render: (v) => (v.port === 443 ? v.host : `${v.host}:${v.port}`) },
    { key: 'status', label: 'Status',
      render: (v) => (
        <>
          {v.enabled
            ? <Badge of={VCENTER_STATUS} value={v.status} />
            : <Badge of={{ off: { label: 'Switched off', tone: 'neutral' } }} value="off" />}
          {v.last_error && <span className={styles.sub}>{v.last_error}</span>}
        </>
      ) },
    { key: 'version', label: 'Version', render: (v) => (v.version ? `${v.version}, build ${v.build}` : '—') },
    { key: 'host_count', label: 'Hosts' },
    { key: 'vm_count', label: 'Virtual machines' },
    { key: 'last_sync_at', label: 'Last read',
      render: (v) => <span title={formatDateTime(v.last_sync_at)}>{timeAgo(v.last_sync_at)}</span> },
    ...(isAdmin
      ? [{ key: 'actions', label: 'Actions', align: 'right',
          render: (v) => (
            <span className={ncm.rowActions}>
              <IconButton small icon="lucide:refresh-cw" title="Read now" spinning={syncing === v.id}
                disabled={syncing != null} onClick={() => sync(v)} />
              <IconButton small icon="lucide:pencil" title="Edit" onClick={() => edit(v)} />
              <IconButton small danger icon="lucide:trash-2" title="Delete" onClick={() => remove(v)} />
            </span>
          ) }]
      : []),
  ];

  return (
    <Page
      title="vCenters"
      icon="lucide:plug"
      needsVCenter={false}
      status={<FooterStat value={vcenters.length} label={vcenters.length === 1 ? 'vCenter' : 'vCenters'} />}
      actions={
        <AdminOnly>
          <button type="button" className={clsx(ncm.toolBtn, ncm.toolBtnPrimary)} onClick={() => setForm({})}>
            <Icon icon="lucide:plus" width={14} /> Add vCenter
          </button>
        </AdminOnly>
      }
    >
      <NotAdmin>
        <p className={ncm.adminNote}>Only administrators can add, change or delete a vCenter.</p>
      </NotAdmin>
      <List columns={columns} rows={vcenters} isLoading={loading} emptyTitle="No vCenter"
        emptyMessage="No vCenter added yet." />
      {form && (
        <VCenterForm
          vcenter={form}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            reload(true);
          }}
        />
      )}
      {dialog}
    </Page>
  );
};

export default VCenters;
