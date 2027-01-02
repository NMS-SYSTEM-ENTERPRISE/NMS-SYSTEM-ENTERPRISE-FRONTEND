'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import { autoEnrollAllApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  DataTable,
  FormRow,
  IconButton,
  StatusBadge,
} from '@/screens/ncm/shared/components';
import { errorMessage, toOptions } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './devices.module.css';

export const AutoEnrollModal = ({
  profiles,
  options,
  deviceIds = [],
  onClose,
  onStarted,
}) => {
  // Devices selected in the table: test/enroll exactly those instead of the whole inventory
  const onlySelected = deviceIds.length > 0;
  // Only SSH/Telnet profiles can log in to a device
  const active = profiles.filter(
    (p) =>
      p.is_active && ['SSH', 'TELNET'].includes(String(p.type).toUpperCase())
  );
  const [profileIds, setProfileIds] = useState(active.map((p) => p.profile_id));
  const [scope, setScope] = useState({
    device_types: [],
    vendors: [],
    device_groups: [],
  });
  const [starting, setStarting] = useState(false);

  const moveProfile = (idx, delta) =>
    setProfileIds((ids) => {
      const next = [...ids];
      const j = idx + delta;
      if (j < 0 || j >= next.length) return ids;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  const profilesById = useMemo(
    () => Object.fromEntries(profiles.map((p) => [p.profile_id, p])),
    [profiles]
  );

  const [review, setReview] = useState(null);
  const start = async () => {
    if (!profileIds.length)
      return toast.error('Select at least one login profile');
    if (!review) {
      const filters = onlySelected
        ? []
        : [
            scope.device_types.length &&
              `types ${scope.device_types.join(', ')}`,
            scope.vendors.length && `vendors ${scope.vendors.join(', ')}`,
            scope.device_groups.length &&
              `groups ${scope.device_groups.join(', ')}`,
          ].filter(Boolean);
      setReview([
        `Devices: ${onlySelected ? `only the ${deviceIds.length} selected device(s)` : filters.length ? `inventory devices matching ${filters.join('; ')}` : 'every device in the inventory (switches, cameras, UPS, servers, …)'} that are not active in NCM yet (active devices are skipped)`,
        'Devices with no SSH/Telnet port open are marked ERROR (unreachable) so you can see they were checked',
        `Profiles tried in this order: ${profileIds
          .map(
            (id, i) =>
              `${i + 1}. ${profilesById[id]?.name} (${profilesById[id]?.type}:${profilesById[id]?.port})`
          )
          .join(', ')}`,
        'Each device that logs in: NCM status → ACTIVE, linked to the first profile that works, and its running configuration is stored as a backup version',
        'A device where every profile fails: NCM status → ERROR (BACKUP_FAILED if login worked but the backup failed); no failed profile is linked to it',
        'Nothing is changed on the devices themselves (read-only: login + show running-config)',
      ]);
      return;
    }
    setStarting(true);
    try {
      const res = await autoEnrollAllApi({
        credential_profile_ids: profileIds,
        ...(onlySelected ? { device_ids: deviceIds } : scope),
      });
      toast.success(`Auto-enrollment started for ${res.total_devices} devices`);
      onStarted(res);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start auto-enrollment'));
    } finally {
      setStarting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={starting ? undefined : onClose}
      title="Auto-enroll devices"
    >
      <div className={styles.form}>
        {review ? (
          <>
            <div className={styles.warningBanner}>
              <Icon icon="lucide:triangle-alert" width={18} />
              <span>
                Auto-enrollment changes the NCM state of the matching devices.
                Review what will happen before you continue.
              </span>
            </div>
            <div>
              <div className={styles.confirmChangesTitle}>What will happen</div>
              <ul className={styles.confirmChanges}>
                {review.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <>
            <div
              className={`${styles.notice} ${styles.noticeInfo}`}
              title="If a profile fails (wrong password, protocol not available, backup failed) the next one is tried, until one logs in and the initial configuration backup succeeds. A failed profile is not linked to the device. It runs in the background; the results show every profile tried per device."
            >
              Profiles are tried top to bottom on every device that is not
              active yet; the first one that works is linked. Active devices are
              skipped.
            </div>
            <FormRow label="Login profiles (order matters)" required>
              {active.length === 0 && (
                <span className={styles.bad}>
                  No active login profile. Add one in Settings &gt; NCM Settings &gt; Device Login Profiles.
                </span>
              )}
              <div className={styles.list}>
                {profileIds.map((id, idx) => (
                  <div
                    key={id}
                    className={`${styles.listItem} ${styles.listItemActive}`}
                  >
                    <span>
                      {idx + 1}. {profilesById[id]?.name}{' '}
                      <span className={styles.cellSub}>
                        ({profilesById[id]?.type}:{profilesById[id]?.port})
                      </span>
                    </span>
                    <span className={styles.rowActions}>
                      <IconButton
                        icon="lucide:arrow-up"
                        title="Move up"
                        onClick={() => moveProfile(idx, -1)}
                        disabled={idx === 0}
                      />
                      <IconButton
                        icon="lucide:arrow-down"
                        title="Move down"
                        onClick={() => moveProfile(idx, 1)}
                        disabled={idx === profileIds.length - 1}
                      />
                      <IconButton
                        icon="lucide:x"
                        title="Remove"
                        danger
                        onClick={() =>
                          setProfileIds((ids) => ids.filter((x) => x !== id))
                        }
                      />
                    </span>
                  </div>
                ))}
                {active
                  .filter((p) => !profileIds.includes(p.profile_id))
                  .map((p) => (
                    <div
                      key={p.profile_id}
                      className={styles.listItem}
                      onClick={() =>
                        setProfileIds((ids) => [...ids, p.profile_id])
                      }
                    >
                      <span className={styles.muted}>
                        + {p.name} ({p.type}:{p.port})
                      </span>
                    </div>
                  ))}
              </div>
            </FormRow>
            {onlySelected ? (
              <div className={`${styles.notice} ${styles.noticeInfo}`}>
                Only the {deviceIds.length} selected device(s) are tested and
                enrolled. Clear the selection to auto-enroll the whole
                inventory.
              </div>
            ) : (
              <div className={styles.formGrid}>
                <FormRow label="Device types" hint="Empty = all">
                  <SelectComponent
                    isMulti
                    options={toOptions(options?.device_types)}
                    value={scope.device_types}
                    onChange={(e) =>
                      setScope((s) => ({ ...s, device_types: e.target.value }))
                    }
                  />
                </FormRow>
                <FormRow label="Vendors" hint="Empty = all">
                  <SelectComponent
                    isMulti
                    options={toOptions(options?.vendors)}
                    value={scope.vendors}
                    onChange={(e) =>
                      setScope((s) => ({ ...s, vendors: e.target.value }))
                    }
                  />
                </FormRow>
                <FormRow label="Device groups" hint="Empty = all" full>
                  <SelectComponent
                    isMulti
                    options={toOptions(options?.device_groups)}
                    value={scope.device_groups}
                    onChange={(e) =>
                      setScope((s) => ({ ...s, device_groups: e.target.value }))
                    }
                  />
                </FormRow>
              </div>
            )}
          </>
        )}
        <div className={styles.formActions}>
          <Button
            variant="secondary"
            onClick={review ? () => setReview(null) : onClose}
            disabled={starting}
          >
            {review ? 'Back' : 'Cancel'}
          </Button>
          <Button
            variant="primary"
            onClick={start}
            disabled={starting || !profileIds.length}
          >
            {starting
              ? 'Starting…'
              : review
                ? 'Confirm auto-enrollment'
                : 'Start auto-enrollment'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

/** Compact auto-enroll job strip: one line + progress bar; per-device results on demand. */
export const AutoEnrollProgress = ({ job, onClose }) => {
  const [open, setOpen] = useState(false);
  const percent = job.total_devices
    ? Math.round((job.processed / job.total_devices) * 100)
    : 0;
  const running = job.status === 'running';
  const failedJob = job.status === 'failed';
  const order = job.profile_order?.length
    ? `Profile order: ${job.profile_order
        .map((p) => `${p.order}. ${p.profile_name} (${p.protocol}:${p.port})`)
        .join(' → ')}`
    : undefined;
  return (
    <div className={local.jobStrip}>
      <div className={local.jobLine}>
        <span
          className={clsx(
            local.jobTitle,
            failedJob ? styles.bad : !running && styles.ok
          )}
          title={order}
        >
          <Icon
            icon={
              running
                ? 'lucide:loader-2'
                : failedJob
                  ? 'lucide:x-circle'
                  : 'lucide:check-circle-2'
            }
            width={15}
            className={running ? 'spin' : undefined}
          />
          Auto-enroll {running ? 'running' : job.status}
        </span>
        <span className={local.jobCount}>
          {job.processed ?? 0}/{job.total_devices ?? '—'}
        </span>
        <div
          className={clsx(styles.progressTrack, local.jobTrack)}
          title={`${percent}% processed`}
        >
          <div className={styles.progressBar} style={{ width: `${percent}%` }} />
        </div>
        <span className={local.jobStats}>
          <span className={styles.ok} title="Enrolled by this job">
            ✓ {job.enrolled ?? 0}
          </span>
          <span className={styles.muted} title="Already active (skipped)">
            = {job.already_active ?? 0}
          </span>
          <span className={styles.bad} title="Every profile failed">
            ✕ {job.failed ?? 0}
          </span>
        </span>
        {job.error && (
          <span
            className={clsx(styles.bad, styles.ellipsis, local.jobError)}
            title={job.error}
          >
            {job.error}
          </span>
        )}
        <span className={local.jobActions}>
          {job.results?.length > 0 && (
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? 'Hide' : 'Show'} results ({job.results.length})
            </button>
          )}
          {!running && (
            <IconButton icon="lucide:x" title="Dismiss" onClick={onClose} />
          )}
        </span>
      </div>
      {open && job.results?.length > 0 && (
        <DataTable
          height="sm"
          columns={[
            { key: 'device', label: 'Device' },
            { key: 'status', label: 'Result' },
            { key: 'profile', label: 'Profile used' },
            { key: 'attempts', label: 'Profiles tried (in order)' },
          ]}
          data={job.results}
          keyExtractor={(r) => r.device_id}
          renderCell={(r, c) => {
            if (c.key === 'device')
              return (
                <div>
                  {['enrolled', 'already_active'].includes(r.status) ? (
                    <Link
                      href={`/ncm/backups?device=${r.device_id}`}
                      className={clsx(styles.cellMain, local.link)}
                      title="Open its backups & versions"
                    >
                      {r.device_name}
                    </Link>
                  ) : (
                    <div className={styles.cellMain}>{r.device_name}</div>
                  )}
                  <div className={clsx(styles.cellSub, styles.mono)}>
                    {r.device_ip}
                  </div>
                </div>
              );
            if (c.key === 'status') return <StatusBadge status={r.status} />;
            if (c.key === 'profile')
              return r.profile_name || r.profile_id ? (
                <div>
                  <div className={styles.cellMain}>
                    {r.profile_name || `#${r.profile_id}`}
                  </div>
                  {r.connection_method && (
                    <div className={styles.cellSub}>{r.connection_method}</div>
                  )}
                </div>
              ) : (
                <span className={styles.muted}>—</span>
              );
            if (!r.attempts?.length)
              return <span className={styles.cellSub}>{r.message}</span>;
            return (
              <div>
                {r.attempts.map((a) => (
                  <div key={a.order} title={a.message}>
                    <StatusBadge status={a.result} />{' '}
                    <span className={styles.cellMain}>
                      {a.order}. {a.profile_name}
                    </span>{' '}
                    <span className={styles.cellSub}>
                      ({a.protocol}:{a.port}) — {a.category_label}
                      {a.result === 'FAILED' && a.message
                        ? `: ${a.message.replace(/^Enrollment failed during connection test: /, '')}`
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            );
          }}
        />
      )}
    </div>
  );
};
