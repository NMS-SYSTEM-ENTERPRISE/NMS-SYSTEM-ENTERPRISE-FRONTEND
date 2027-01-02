'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createCredentialProfileApi,
  deleteCredentialProfileApi,
  getCredentialProfileApi,
  listCredentialProfilesApi,
  testConnectionApi,
  updateCredentialProfileApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  WriterOnly,
  DataTable,
  DevicePicker,
  FooterStat,
  FormRow,
  IconButton,
  NcmPage,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useConfirm,
  useLoader,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import { errorMessage, formatDateTime, timeAgo } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';

const TYPE_OPTIONS = [
  { value: 'SSH', label: 'SSH' },
  { value: 'Telnet', label: 'Telnet' },
];
const DEFAULT_PORT = { SSH: 22, Telnet: 23 };
const EMPTY_FORM = {
  name: '',
  type: 'SSH',
  port: 22,
  username: '',
  password: '',
  secret: '',
  description: '',
  is_active: true,
};

const columns = [
  { key: 'name', label: 'Profile' },
  { key: 'type', label: 'Protocol' },
  { key: 'username', label: 'Username' },
  { key: 'secrets', label: 'Secrets' },
  { key: 'device_count', label: 'Used by' },
  { key: 'is_active', label: 'Status' },
  { key: 'updated_at', label: 'Updated' },
  { key: 'actions', label: '', align: 'right' },
];

const getProtocolKey = (t) => (String(t).toUpperCase() === 'SSH' ? 'SSH' : 'Telnet');

/** Filter chips: protocol and status, counted over all profiles. */
const CHIPS = [
  { key: '', label: 'All' },
  { key: 'SSH', label: 'SSH', test: (p) => getProtocolKey(p.type) === 'SSH' },
  {
    key: 'Telnet',
    label: 'Telnet',
    test: (p) => getProtocolKey(p.type) === 'Telnet',
  },
  {
    key: 'inactive',
    label: 'Inactive',
    hint: 'Inactive profiles are never used for connections',
    test: (p) => !p.is_active,
  },
  {
    key: 'unused',
    label: 'Unused',
    hint: 'Not linked to any active device',
    test: (p) => !p.device_count,
  },
];

/** Log in to one device with a profile. A device that is not enrolled keeps the profile when the login works. */
const TestModal = ({ profile, onClose }) => {
  const [deviceId, setDeviceId] = useState(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const run = async () => {
    if (!deviceId) return toast.error('Choose a device');
    setRunning(true);
    setResult(null);
    try {
      const res = await testConnectionApi({
        device_ids: [Number(deviceId)],
        credential_profile_id: profile.profile_id,
        auto_enroll: false,
      });
      setResult(res.results ? res.results[0] : res);
    } catch (e) {
      setResult({ success: false, message: errorMessage(e, 'Test failed') });
    } finally {
      setRunning(false);
    }
  };
  return (
    <Modal
      isOpen
      onClose={running ? undefined : onClose}
      title={`Test "${profile.name}"`}
    >
      <div className={styles.form}>
        <div className={clsx(styles.notice, styles.noticeInfo)}>
          Logs in with {profile.type}:{profile.port} as{' '}
          <span className={styles.mono}>{profile.username || '—'}</span> and
          runs read-only commands. Nothing is changed on the device. If the
          device is not enrolled and the login works, this profile is linked to
          it with its protocol and port; the device is not enrolled by the test.
        </div>
        <FormRow label="Device" required>
          <DevicePicker
            value={deviceId}
            onChange={(v) => {
              setDeviceId(v);
              setResult(null);
            }}
            placeholder="Choose a device to try…"
          />
        </FormRow>
        {result && (
          <div
            className={clsx(styles.notice, result.success && styles.noticeInfo)}
          >
            <div className={result.success ? styles.ok : styles.bad}>
              {result.success ? '✓ Login OK' : '✕ Login failed'}
              {result.capability ? ` · ${result.capability}` : ''}
              {result.execution_time_ms
                ? ` · ${Math.round(result.execution_time_ms)} ms`
                : ''}
            </div>
            <div className={styles.cellSub}>
              {[result.vendor_detected, result.os_detected]
                .filter(Boolean)
                .join(' · ')}
            </div>
            <div>{result.message}</div>
          </div>
        )}
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose} disabled={running}>
            Close
          </Button>
          <Button
            variant="primary"
            onClick={run}
            disabled={running || !deviceId}
          >
            <Icon
              icon={running ? 'lucide:loader-2' : 'lucide:plug'}
              width={15}
              className={running ? 'spin' : undefined}
            />{' '}
            {running ? 'Testing…' : 'Test login'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const CredentialProfiles = () => {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [chip, setChip] = useState('');
  const [testing, setTesting] = useState(null);
  const [deviceQuery, setDeviceQuery] = useState('');
  const [form, setForm] = useState(null); // null = closed, {...} = open
  const [saving, setSaving] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  const isAdmin = useNcmAdmin();
  const [devicesFor, setDevicesFor] = useState(null);

  const {
    data,
    loading,
    error: loadError,
    reload,
  } = useLoader(
    // One request: every profile (a handful). Chips and search filter locally.
    () => listCredentialProfilesApi({ limit: 1000 }),
    []
  );
  const profiles = useMemo(() => data || [], [data]);

  const chipCounts = useMemo(() => {
    const c = {};
    CHIPS.forEach((k) => {
      c[k.key] = k.test ? profiles.filter(k.test).length : profiles.length;
    });
    return c;
  }, [profiles]);

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    const test = CHIPS.find((c) => c.key === chip)?.test;
    return profiles
      .filter((p) => !test || test(p))
      .filter(
        (p) =>
          !q ||
          [p.name, p.username, p.description, p.type, String(p.port)]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
      )
      .sort(
        (a, b) =>
          b.is_active - a.is_active ||
          (b.device_count || 0) - (a.device_count || 0) ||
          a.name.localeCompare(b.name)
      );
  }, [profiles, search, chip]);

  const totals = useMemo(
    () => ({
      active: profiles.filter((p) => p.is_active).length,
      devices: profiles.reduce((s, p) => s + (p.device_count || 0), 0),
      inactiveInUse: profiles.filter((p) => !p.is_active && p.device_count)
        .length,
    }),
    [profiles]
  );

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const openCreate = () => setForm({ ...EMPTY_FORM });
  const openEdit = (p) =>
    setForm({
      profile_id: p.profile_id,
      name: p.name,
      type: p.type === 'TELNET' ? 'Telnet' : p.type,
      port: p.port,
      username: p.username || '',
      password: '',
      secret: '',
      description: p.description || '',
      is_active: p.is_active,
      has_password: p.has_password,
      has_secret: p.has_secret,
    });

  const onTypeChange = (type) =>
    setForm((f) => ({
      ...f,
      type,
      // Follow the protocol's default port unless the user typed a custom one
      port:
        !f.port || Object.values(DEFAULT_PORT).includes(Number(f.port))
          ? DEFAULT_PORT[type]
          : f.port,
    }));

  const save = async () => {
    const isEdit = Boolean(form.profile_id);
    if (!form.name.trim()) return toast.error('Profile name is required');
    if (!form.username.trim()) return toast.error('Username is required');
    if (!isEdit && !form.password) return toast.error('Password is required');
    const port = Number(form.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      return toast.error('Port must be 1–65535');

    const body = {
      name: form.name.trim(),
      type: form.type,
      port,
      username: form.username.trim(),
      description: form.description?.trim() || null,
      is_active: form.is_active,
    };
    // Blank password/secret on edit = keep the stored value
    if (form.password) body.password = form.password;
    if (form.secret) body.secret = form.secret;

    if (isEdit) {
      // List exactly what the edit changes, and which devices it affects
      const savedProfile = profiles.find((p) => p.profile_id === form.profile_id) || {};
      const n = savedProfile.device_count || 0;
      const usedByText = n ? `${n} active device${n > 1 ? 's' : ''}` : null;
      const isConnectionChanged =
        String(savedProfile.type).toUpperCase() !== body.type.toUpperCase() ||
        Number(savedProfile.port) !== port;
      const changes = [
        savedProfile.name !== body.name && `Name: ${savedProfile.name} → ${body.name}`,
        isConnectionChanged &&
          `Connection: ${savedProfile.type}:${savedProfile.port} → ${body.type}:${port}${usedByText ? ` (the ${usedByText} using it will connect this way from now on)` : ''}`,
        (savedProfile.username || '') !== body.username &&
          `Username: ${savedProfile.username || '—'} → ${body.username}`,
        body.password &&
          `Password replaced${usedByText ? ` (used by ${usedByText} for backups, deployments and rollbacks)` : ''}`,
        body.secret && 'Enable secret replaced',
        (savedProfile.description || null) !== body.description &&
          `Description: ${savedProfile.description || '—'} → ${body.description || '—'}`,
        savedProfile.is_active !== body.is_active &&
          (body.is_active
            ? 'Status: inactive → active'
            : `Status: active → inactive${usedByText ? ` — the ${usedByText} using it can no longer be backed up, deployed to or rolled back until it is reactivated` : ''}`),
      ].filter(Boolean);
      if (!changes.length) return toast.info('Nothing changed');
      return ask({
        title: `Update login profile "${savedProfile.name}"`,
        warning: usedByText
          ? `This profile is used by ${usedByText}. The change applies to all of them.`
          : 'This profile is not used by any active device.',
        changes: [...changes, 'Nothing is changed on any device'],
        confirmLabel: 'Save changes',
        onConfirm: () => saveProfile(isEdit, body),
      });
    }
    return saveProfile(isEdit, body);
  };

  const saveProfile = async (isEdit, body) => {
    setSaving(true);
    try {
      if (isEdit) {
        await updateCredentialProfileApi({
          profile_id: form.profile_id,
          ...body,
        });
        toast.success(`Profile "${body.name}" updated`);
      } else {
        await createCredentialProfileApi(body);
        toast.success(`Profile "${body.name}" created`);
      }
      setForm(null);
      reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Saving the profile failed'));
    } finally {
      setSaving(false);
    }
  };

  const usedBy = (p) =>
    p.device_count
      ? `${p.device_count} active device${p.device_count > 1 ? 's' : ''}`
      : null;

  const confirmDelete = (p) =>
    ask({
      title: `Delete login profile "${p.name}"`,
      danger: true,
      warning: usedBy(p)
        ? `"${p.name}" is used by ${usedBy(p)}. The delete will be refused until those devices use another profile or are unenrolled.`
        : `"${p.name}" moves to Settings > Recycle Bin and can be restored there.`,
      changes: [
        `Delete profile ${p.name} (${p.type}:${p.port}, user ${p.username || '—'}) and its encrypted password${p.has_secret ? ' and enable secret' : ''}`,
        usedBy(p)
          ? `Blocked while ${usedBy(p)} use it`
          : 'No active device uses it. The delete is refused while a device that is not enrolled is linked to it',
        'Nothing is changed on any device',
      ],
      confirmLabel: 'Delete profile',
      onConfirm: async () => {
        try {
          await deleteCredentialProfileApi(p.profile_id);
          toast.success(`Profile "${p.name}" deleted`);
          reload(true);
        } catch (e) {
          toast.error(errorMessage(e, 'Delete failed'));
        }
      },
    });

  const toggleActive = (p) =>
    ask({
      title: `${p.is_active ? 'Deactivate' : 'Activate'} login profile "${p.name}"`,
      danger: p.is_active && Boolean(p.device_count),
      warning: p.is_active
        ? usedBy(p)
          ? `${usedBy(p)} use "${p.name}" to log in. While it is inactive their backups, deployments and rollbacks fail.`
          : 'No active device uses this profile.'
        : `"${p.name}" can be used for connections again.`,
      changes: [
        `Status: ${p.is_active ? 'active → inactive' : 'inactive → active'}`,
        p.is_active
          ? usedBy(p)
            ? `Affects ${usedBy(p)}: they stay enrolled but cannot be reached until the profile is reactivated`
            : 'It can no longer be chosen for enrollment'
          : usedBy(p)
            ? `${usedBy(p)} using it can be reached again`
            : 'It can be chosen for enrollment again',
        'Nothing is changed on any device',
      ],
      confirmLabel: p.is_active ? 'Deactivate' : 'Activate',
      onConfirm: async () => {
        try {
          await updateCredentialProfileApi({
            profile_id: p.profile_id,
            is_active: !p.is_active,
          });
          toast.success(`Profile ${p.is_active ? 'deactivated' : 'activated'}`);
          reload(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  const showDevices = async (p) => {
    setDeviceQuery('');
    const opened = { profile: p, devices: null };
    setDevicesFor(opened);
    try {
      const res = await getCredentialProfileApi(p.profile_id, true);
      // Closed or opened for another profile meanwhile: leave it as it is
      setDevicesFor((current) => (current === opened ? { profile: p, devices: res.devices || [] } : current));
    } catch (e) {
      toast.error(errorMessage(e, `Could not load the devices of "${p.name}"`));
      setDevicesFor((current) => (current === opened ? null : current));
    }
  };

  const renderCell = (p, col) => {
    switch (col.key) {
      case 'name':
        return (
          <div title={p.description || undefined}>
            <div className={styles.cellMain}>{p.name}</div>
            {p.description && (
              <div className={clsx(styles.cellSub, styles.ellipsis)}>
                {p.description}
              </div>
            )}
          </div>
        );
      case 'type':
        return (
          <span className={styles.mono}>
            {getProtocolKey(p.type)} : {p.port}
          </span>
        );
      case 'username':
        return <span className={styles.mono}>{p.username || '—'}</span>;
      case 'secrets':
        return (
          <span
            className={styles.cellSub}
            title="Stored encrypted; never shown or returned by the API"
          >
            {p.has_password ? 'Password ✓' : 'No password'}
            {p.has_secret ? ' · Enable secret ✓' : ''}
          </span>
        );
      case 'device_count':
        return p.device_count ? (
          <button
            type="button"
            className={styles.linkButton}
            title="Show the devices that log in with this profile"
            onClick={(e) => {
              e.stopPropagation();
              showDevices(p);
            }}
          >
            {p.device_count} device{p.device_count > 1 ? 's' : ''}
          </button>
        ) : (
          <span className={styles.muted} title="No active device uses it">
            Unused
          </span>
        );
      case 'is_active':
        return p.is_active ? (
          <StatusBadge
            status="ACTIVE"
            label="Active"
            hint="NCM can log in with this profile."
          />
        ) : (
          <span
            title={
              p.device_count
                ? `${usedBy(p)} use this inactive profile: their backups, deployments and rollbacks fail`
                : 'Never used for connections'
            }
          >
            <StatusBadge status={p.device_count ? 'ERROR' : 'CANCELLED'} />
            {p.device_count ? (
              <div className={clsx(styles.cellSub, styles.bad)}>
                ✕ Inactive, in use
              </div>
            ) : null}
          </span>
        );
      case 'updated_at':
        return (
          <span className={styles.cellSub} title={formatDateTime(p.updated_at)}>
            {timeAgo(p.updated_at)}
          </span>
        );
      case 'actions':
        return (
          <div className={clsx(styles.rowActions, styles.noWrap)}>
            <WriterOnly>
              <IconButton
                icon="lucide:plug"
                title={
                  p.is_active
                    ? 'Test login on a device (read-only)'
                    : 'Activate the profile to test it'
                }
                disabled={!p.is_active}
                onClick={() => setTesting(p)}
              />
            </WriterOnly>
            <AdminOnly>
              <IconButton
                icon="lucide:pencil"
                title="Edit"
                onClick={() => openEdit(p)}
              />
              <IconButton
                icon={p.is_active ? 'lucide:pause' : 'lucide:play'}
                title={p.is_active ? 'Deactivate' : 'Activate'}
                onClick={() => toggleActive(p)}
              />
              <IconButton
                icon="lucide:trash-2"
                title="Delete"
                danger
                onClick={() => confirmDelete(p)}
              />
            </AdminOnly>
          </div>
        );
      default:
        return p[col.key];
    }
  };

  const hasFilters = Boolean(search || chip);
  const deviceRows = (devicesFor?.devices || []).filter((d) => {
    const q = deviceQuery.toLowerCase();
    return (
      !q ||
      [d.hostname, d.ip_address, d.device_group]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  });

  return (
    <NcmPage
      title="Device Login Profiles"
      adminNote="Only administrators can add, change or delete login profiles."
      icon="lucide:key-round"
      description="SSH and Telnet logins NCM uses to reach the devices."
      actions={
        <AdminOnly>
          <Button variant="primary" onClick={openCreate}>
            <Icon icon="lucide:plus" width={16} /> New profile
          </Button>
        </AdminOnly>
      }
      subheader={
        <div className={styles.subheaderEnd}>
          <div className={styles.chipRow}>
            {CHIPS.map((c) => (
              <button
                key={c.key || 'all'}
                type="button"
                title={c.hint}
                className={clsx(
                  styles.chip,
                  chip === c.key && styles.chipActive
                )}
                onClick={() => setChip(c.key)}
              >
                {c.label} {data ? chipCounts[c.key] : '—'}
              </button>
            ))}
          </div>
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search name, username, description…"
          />
        </div>
      }
      footer={{
        status: (
          <>
            <FooterStat
              label={profiles.length === 1 ? 'profile' : 'profiles'}
              value={data ? profiles.length : null}
            />
            <FooterStat
              label="active"
              value={data ? totals.active : null}
              tone="ok"
            />
            <FooterStat
              label="devices log in with them"
              value={data ? totals.devices : null}
              hint="Active NCM devices linked to a profile"
            />
            {totals.inactiveInUse > 0 && (
              <FooterStat
                label="inactive but in use"
                value={totals.inactiveInUse}
                tone="bad"
                hint="Devices using these profiles cannot be reached. Click to list them."
                onClick={() => setChip('inactive')}
              />
            )}
            {hasFilters && (
              <span>
                Showing {rows.length} of {profiles.length}
              </span>
            )}
          </>
        ),
        actions: (
          <RefreshButton loading={loading} onClick={() => reload()} />
        ),
      }}
    >
      {loadError && (
        <div className={styles.notice}>
          Could not load login profiles: {errorMessage(loadError)}
        </div>
      )}

      <DataTable
        height="lg"
        columns={columns}
        data={rows}
        keyExtractor={(p) => p.profile_id}
        renderCell={renderCell}
        onRowClick={isAdmin ? openEdit : undefined}
        isLoading={loading}
        emptyTitle={
          !data
            ? 'Login profiles could not be loaded'
            : profiles.length
              ? 'No profile matches'
              : 'No login profiles'
        }
        emptyMessage={
          !data
            ? 'Use Refresh to try again.'
            : profiles.length
            ? 'Clear the search or choose All.'
            : 'An administrator adds an SSH or Telnet login here, then devices can be enrolled with it.'
        }
      />

      <Modal
        isOpen={Boolean(form)}
        onClose={() => !saving && setForm(null)}
        title={
          form?.profile_id
            ? 'Edit Login Profile'
            : 'New Login Profile'
        }
      >
        {form && (
          <div className={styles.form}>
            <div className={styles.formGrid}>
              <FormRow label="Profile name" required full>
                <input
                  className={styles.input}
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="e.g. Core-Switch-SSH"
                />
              </FormRow>
              <FormRow label="Protocol" required>
                <select
                  className={styles.nativeSelect}
                  value={form.type}
                  onChange={(e) => onTypeChange(e.target.value)}
                >
                  {TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormRow>
              <FormRow label="Port" required>
                <input
                  className={styles.input}
                  type="number"
                  min={1}
                  max={65535}
                  value={form.port}
                  onChange={(e) => setField('port', e.target.value)}
                />
              </FormRow>
              <FormRow label="Username" required>
                <input
                  className={styles.input}
                  value={form.username}
                  autoComplete="off"
                  onChange={(e) => setField('username', e.target.value)}
                />
              </FormRow>
              <FormRow
                label="Password"
                required={!form.profile_id}
                hint={
                  form.profile_id && form.has_password
                    ? 'Leave blank to keep the current password'
                    : undefined
                }
              >
                <input
                  className={styles.input}
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setField('password', e.target.value)}
                />
              </FormRow>
              <FormRow
                label="Enable secret"
                full
                hint={
                  form.profile_id && form.has_secret
                    ? 'Leave blank to keep the current secret'
                    : 'Only for devices that need a separate enable password'
                }
              >
                <input
                  className={styles.input}
                  type="password"
                  autoComplete="new-password"
                  value={form.secret}
                  onChange={(e) => setField('secret', e.target.value)}
                />
              </FormRow>
              <FormRow label="Description" full>
                <input
                  className={styles.input}
                  value={form.description}
                  onChange={(e) => setField('description', e.target.value)}
                />
              </FormRow>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setField('is_active', e.target.checked)}
                />
                Active (inactive profiles are never used for connections)
              </label>
            </div>
            <div className={styles.formActions}>
              <Button
                variant="secondary"
                onClick={() => setForm(null)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save Profile'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(devicesFor)}
        onClose={() => setDevicesFor(null)}
        title={`Devices using "${devicesFor?.profile?.name || ''}"`}
        className={styles.mediumModal}
      >
        {devicesFor && (
          <div className={styles.form}>
            {devicesFor.devices && devicesFor.devices.length > 8 && (
              <input
                className={styles.input}
                value={deviceQuery}
                placeholder={`Filter ${devicesFor.devices.length} devices by name, IP, group…`}
                onChange={(e) => setDeviceQuery(e.target.value)}
              />
            )}
            <DataTable
              height="sm"
              columns={[
                { key: 'hostname', label: 'Device' },
                { key: 'ip_address', label: 'IP' },
                { key: 'device_group', label: 'Group' },
                { key: 'open', label: '', align: 'right' },
              ]}
              data={deviceRows}
              isLoading={!devicesFor.devices}
              keyExtractor={(d) => d.device_id}
              onRowClick={(d) =>
                router.push(`/ncm/backups?device=${d.device_id}`)
              }
              emptyTitle="No device matches"
              emptyMessage=""
              renderCell={(d, c) =>
                c.key === 'open' ? (
                  <IconButton
                    icon="lucide:archive"
                    title="Open its backups"
                    onClick={() =>
                      router.push(`/ncm/backups?device=${d.device_id}`)
                    }
                  />
                ) : c.key === 'ip_address' ? (
                  <span className={styles.mono}>{d.ip_address || '—'}</span>
                ) : (
                  d[c.key] || '—'
                )
              }
            />
          </div>
        )}
      </Modal>

      {testing && (
        <TestModal profile={testing} onClose={() => setTesting(null)} />
      )}

      {confirmDialog}
    </NcmPage>
  );
};

export default CredentialProfiles;
