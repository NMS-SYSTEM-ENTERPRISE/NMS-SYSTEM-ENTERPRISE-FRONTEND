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
import { formatCount, VCENTER_STATUS } from '../shared/format';
import { Page } from '../shared/frame';
import { Badge, List } from '../shared/parts';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';

const EMPTY_FORM = { name: '', host: '', port: 443, username: '', password: '', verify_ssl: false, enabled: true };

const VCenterForm = ({ vcenter, onClose, onSaved, onFailed }) => {
  const [form, setForm] = useState({ ...EMPTY_FORM, ...vcenter });
  const [busyAction, setBusyAction] = useState(null); // test | save
  const [testResult, setTestResult] = useState(null);
  const isEdit = Boolean(vcenter.id);
  const isSameLogin = isEdit && ['host', 'port', 'username'].every((k) => String(form[k]) === String(vcenter[k]));
  const isComplete = form.name.trim() && form.host.trim() && form.port && form.username.trim()
    && (form.password || isSameLogin);

  const handleChange = (field) => (e) => {
    setTestResult(null);
    setForm((f) => ({ ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  };
  const buildRequest = () => ({
    name: form.name, host: form.host, port: Number(form.port), username: form.username,
    password: form.password || null, verify_ssl: form.verify_ssl, enabled: form.enabled,
  });

  const handleTest = async () => {
    setBusyAction('test');
    setTestResult(null);
    try {
      const { version, hosts, vms } = await testVCenter({ ...buildRequest(), vcenter_id: vcenter.id });
      setTestResult({ ok: true, text: `Login works. vCenter ${version}, ${formatCount(hosts, 'host')}, ${formatCount(vms, 'virtual machine')}.` });
    } catch (e) {
      setTestResult({ ok: false, text: errorMessage(e, 'The test failed') });
    } finally {
      setBusyAction(null);
    }
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusyAction('save');
    try {
      await (isEdit ? updateVCenter(vcenter.id, buildRequest()) : createVCenter(buildRequest()));
      toast.success(isEdit ? 'vCenter saved' : 'vCenter added');
      onSaved();
    } catch (e) {
      setTestResult({ ok: false, text: errorMessage(e, 'The vCenter could not be saved') });
      setBusyAction(null);
      // It may be stored already, only the first reading failed: the message and the list say so
      onFailed();
    }
  };

  return (
    <Modal isOpen onClose={busyAction ? undefined : onClose} title={isEdit ? `Edit ${vcenter.name}` : 'Add vCenter'}>
      <form className={ncm.form} onSubmit={handleSubmit} autoComplete="off">
        <div className={clsx(ncm.notice, ncm.noticeInfo)}>
          A user with the Read-only role is enough to show the data. To start, stop or create virtual machines
          from the NMS, the user also needs the rights for that in the vCenter.
        </div>
        <FormRow label="Name" required>
          <input className={ncm.input} value={form.name} onChange={handleChange('name')} maxLength={255} />
        </FormRow>
        <div className={ncm.formGrid}>
          <FormRow label="Address" required hint="IP address or name">
            <input className={ncm.input} value={form.host} onChange={handleChange('host')} maxLength={255} />
          </FormRow>
          <FormRow label="Port" required>
            <input className={ncm.input} type="number" min={1} max={65535} value={form.port} onChange={handleChange('port')} />
          </FormRow>
          <FormRow label="User name" required hint="For example nms@vsphere.local">
            <input className={ncm.input} value={form.username} onChange={handleChange('username')} maxLength={255}
              autoComplete="off" />
          </FormRow>
          <FormRow label="Password" required={!isSameLogin} hint={isSameLogin ? 'Empty: keep the stored password' : undefined}>
            <input className={ncm.input} type="password" value={form.password} onChange={handleChange('password')}
              maxLength={255} autoComplete="new-password" />
          </FormRow>
        </div>
        <label className={ncm.checkboxRow}>
          <input type="checkbox" checked={form.verify_ssl} onChange={handleChange('verify_ssl')} />
          Check the certificate (leave off for a self-signed certificate)
        </label>
        <label className={ncm.checkboxRow}>
          <input type="checkbox" checked={form.enabled} onChange={handleChange('enabled')} />
          Read this vCenter every minute
        </label>
        {testResult && (
          <div className={clsx(ncm.notice, testResult.ok && ncm.noticeInfo)} role="status">
            <span className={testResult.ok ? styles.testOk : undefined}>{testResult.text}</span>
          </div>
        )}
        <div className={ncm.formActions}>
          <button type="button" className={ncm.toolBtn} onClick={onClose} disabled={Boolean(busyAction)}>Cancel</button>
          <button type="button" className={ncm.toolBtn} onClick={handleTest} disabled={Boolean(busyAction) || !isComplete}>
            <Icon icon={busyAction === 'test' ? 'lucide:loader-2' : 'lucide:plug'} width={14}
              className={busyAction === 'test' ? 'spin' : undefined} />
            Test login
          </button>
          <button type="submit" className={clsx(ncm.toolBtn, ncm.toolBtnPrimary)} disabled={Boolean(busyAction) || !isComplete}>
            {busyAction === 'save' && <Icon icon="lucide:loader-2" width={14} className="spin" />}
            {busyAction === 'save' ? 'Reading the vCenter…' : 'Save'}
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
  const [syncingId, setSyncingId] = useState(null);
  const [confirm, dialog] = useConfirm();

  // "Add vCenter" on the other pages leads here
  useEffect(() => {
    if (url.add && isAdmin) {
      setForm({});
      setUrl({ add: null });
    }
  }, [url.add, isAdmin, setUrl]);

  const handleEdit = (v) =>
    getVCenter(v.id).then(setForm, (e) => toast.error(errorMessage(e, 'The vCenter could not be opened')));
  const handleSync = async (v) => {
    setSyncingId(v.id);
    try {
      await syncVCenter(v.id);
      toast.success(`${v.name} was read`);
    } catch (e) {
      toast.error(errorMessage(e, 'The vCenter could not be read'));
    } finally {
      setSyncingId(null);
      reload(true);
    }
  };
  const handleDelete = (v) =>
    confirm({
      title: `Delete ${v.name}?`,
      danger: true,
      warning: 'The stored history of this vCenter is deleted permanently. The connection itself can be restored in Settings > Recycle Bin.',
      changes: [
        `${formatCount(v.host_count, 'host')} and ${formatCount(v.vm_count, 'virtual machine')} disappear from the NMS`,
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
            ? <Badge states={VCENTER_STATUS} value={v.status} />
            : <Badge states={{ off: { label: 'Switched off', tone: 'neutral' } }} value="off" />}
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
              <IconButton small icon="lucide:refresh-cw" title="Read now" spinning={syncingId === v.id}
                disabled={syncingId != null} onClick={() => handleSync(v)} />
              <IconButton small icon="lucide:pencil" title="Edit" onClick={() => handleEdit(v)} />
              <IconButton small danger icon="lucide:trash-2" title="Delete" onClick={() => handleDelete(v)} />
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
          onFailed={() => reload(true)}
        />
      )}
      {dialog}
    </Page>
  );
};

export default VCenters;
