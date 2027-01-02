'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import {
  getAutoEnrollJobApi,
  getDeviceFilterOptionsApi,
  listAutoEnrollJobsApi,
  listCredentialProfilesApi,
  listNcmDevicesApi,
  triggerBackupApi,
  unenrollDeviceApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  WriterOnly,
  ChangeWarn,
  DataTable,
  FilterSelect,
  FooterStat,
  IconButton,
  NcmPage,
  PageTabs,
  RefreshButton,
  SearchBox,
  StatusBadge,
  useConfirm,
  useLoader,
  useNcmAdmin,
  usePolling,
} from '@/screens/ncm/shared/components';
import {
  errorMessage,
  formatDateTime,
  timeAgo,
  toOptions,
} from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import local from './devices.module.css';
import { EnrollModal } from './enroll-modal';
import { AutoEnrollModal, AutoEnrollProgress } from './auto-enroll-modal';

const EMPTY_FILTERS = {
  search: '',
  ncm_status: '',
  capability_status: '',
  vendor: '',
  device_type: '',
  device_group: '',
  credential_profile_id: '',
};

/** Filters that live under "More filters" (search and status are always visible). */
const MORE_FILTER_KEYS = [
  'capability_status',
  'vendor',
  'device_type',
  'device_group',
  'credential_profile_id',
];

/** "192.168.100.51 (AGG-PR-OFFICE)" */
const getDeviceLabel = (d) =>
  d?.device_ip
    ? `${d.device_ip}${d.device_name && d.device_name !== d.device_ip ? ` (${d.device_name})` : ''}`
    : `Device #${d?.device_id}`;

/** Tooltip for a device whose last NCM operation failed. */
const getFailureWarning = (d) => {
  if (d.ncm_status === 'ERROR')
    return `Last enrollment/connection attempt failed: NCM could not log in to ${getDeviceLabel(d)} (capability ${d.capability_status}). It is not backed up until it is enrolled successfully.${d.updated_at ? ` Changed ${formatDateTime(d.updated_at)}.` : ''}`;
  if (d.ncm_status === 'BACKUP_FAILED')
    return `Login to ${getDeviceLabel(d)} worked, but collecting its running configuration failed, so it is not backed up.${d.updated_at ? ` Changed ${formatDateTime(d.updated_at)}.` : ''}`;
  return null;
};

/** Status values a link may pre-select: one status or the combined failed view. */
const FAILED_STATUSES = 'BACKUP_FAILED,ERROR';

const buildStatusOptions = (statuses) => [
  ...toOptions(statuses),
  { value: FAILED_STATUSES, label: 'Failed (backup failed or error)' },
];

/** Status tab for the current ncm_status filter (single failed statuses fall under "Failed"). */
const getStatusTab = (status) => {
  if (!status) return 'all';
  if (status === 'ACTIVE' || status === 'NOT_CONFIGURED') return status;
  if ([FAILED_STATUSES, 'ERROR', 'BACKUP_FAILED'].includes(status))
    return 'FAILED';
  return '';
};

const TAB_STATUS = {
  all: '',
  ACTIVE: 'ACTIVE',
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  FAILED: FAILED_STATUSES,
};

const DeviceEnrollment = () => {
  const searchParams = useSearchParams();
  const urlStatus = searchParams.get('ncm_status') || '';
  // Read the status from the link (e.g. Overview "NCM active") on the first render, so the
  // first fetch is already filtered instead of showing every device first.
  const [filters, setFilters] = useState(() => ({
    ...EMPTY_FILTERS,
    ncm_status: urlStatus,
  }));
  // Same page, new link (navigating again from the Overview): follow the URL.
  const lastUrlStatus = useRef(urlStatus);
  useEffect(() => {
    if (lastUrlStatus.current === urlStatus) return;
    lastUrlStatus.current = urlStatus;
    setFilters((f) => ({ ...f, ncm_status: urlStatus }));
    setPage(1);
  }, [urlStatus]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState({ key: 'device_name', dir: 'asc' });
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState({}); // device_id -> action
  const [enrollModal, setEnrollModal] = useState(null); // { deviceIds, mode:'enroll'|'test' }
  const [testResults, setTestResults] = useState(null);
  const [autoModal, setAutoModal] = useState(false);
  const [job, setJob] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [ask, confirmDialog] = useConfirm();
  const isAdmin = useNcmAdmin();
  // Every device seen on any page, so bulk confirms can name devices selected on other pages
  const known = useRef({});

  const { data: options, reload: reloadOptions } = useLoader(
    () => getDeviceFilterOptionsApi(),
    []
  );
  const { data: profiles } = useLoader(
    () => listCredentialProfilesApi({ limit: 1000 }),
    []
  );
  const profileOptions = (profiles || []).map((p) => ({
    value: p.profile_id,
    label: `${p.name} (${p.type}:${p.port})${p.is_active ? '' : ' — inactive'}`,
    isDisabled: !p.is_active,
  }));
  // The list filter must still allow picking an inactive profile (devices may reference it)
  const profileFilterOptions = profileOptions.map(({ isDisabled, ...o }) => o);

  const {
    data,
    loading,
    error: loadError,
    reload: reloadDevices,
  } = useLoader(
    () =>
      listNcmDevicesApi({
        ...filters,
        page,
        page_size: pageSize,
        sort_by: sort.key,
        sort_order: sort.dir,
      }),
    [filters, page, pageSize, sort]
  );
  const devices = data?.devices || [];
  devices.forEach((d) => {
    known.current[d.device_id] = d;
  });
  const total = data?.pagination?.total_count || 0;
  useEffect(() => {
    if (data) setUpdatedAt(new Date());
  }, [data]);

  // Reload the table and the status counts together after any change
  const reload = useCallback(
    (silent = false) => {
      reloadOptions(true);
      return reloadDevices(silent);
    },
    [reloadDevices, reloadOptions]
  );

  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value || '' }));
    setPage(1);
  };
  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };
  const clearMoreFilters = () => {
    setFilters((f) => ({
      ...f,
      ...Object.fromEntries(MORE_FILTER_KEYS.map((k) => [k, ''])),
    }));
    setPage(1);
  };

  // Resume tracking of a running auto-enroll job after page reload
  useEffect(() => {
    listAutoEnrollJobsApi()
      .then((jobs) => {
        const running = (jobs || []).find((j) => j.status === 'running');
        if (running) setJob(running);
      })
      .catch(() => {});
  }, []);

  const pollJob = useCallback(async () => {
    if (!job?.job_id) return;
    try {
      const j = await getAutoEnrollJobApi(job.job_id);
      setJob(j);
      if (j.status !== 'running') {
        if (j.status === 'failed')
          toast.error(`Auto-enrollment failed: ${j.error || 'unknown error'}`);
        else
          toast.success(
            `Auto-enrollment finished: ${j.enrolled} enrolled, ${j.already_active} already active, ${j.failed} failed`
          );
        reload(true);
      }
    } catch (e) {
      // Jobs live in API memory: a restart loses them. Say so instead of silently hiding the panel.
      // (the axios interceptor rejects with the response body, i.e. { detail })
      if (/not found/i.test(errorMessage(e, ''))) {
        setJob((j) => ({
          ...j,
          status: 'failed',
          error:
            'The API restarted and lost this job. Devices processed before the restart keep their result; check the device list and start auto-enrollment again for the rest.',
        }));
        reload(true);
      }
    }
  }, [job?.job_id, reload]);
  usePolling(pollJob, 3000, job?.status === 'running');
  const jobRunning = job?.status === 'running';

  const allOnPageSelected =
    devices.length > 0 && devices.every((d) => selected.includes(d.device_id));
  const toggleAll = () =>
    setSelected((sel) =>
      allOnPageSelected
        ? sel.filter((id) => !devices.some((d) => d.device_id === id))
        : [...new Set([...sel, ...devices.map((d) => d.device_id)])]
    );
  const toggleDevice = (id) =>
    setSelected((sel) =>
      sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]
    );

  const withBusy = async (id, action, fn) => {
    setBusy((b) => ({ ...b, [id]: action }));
    try {
      await fn();
    } finally {
      setBusy((b) => {
        const n = { ...b };
        delete n[id];
        return n;
      });
    }
  };

  const backupNow = (d) =>
    withBusy(d.device_id, 'backup', async () => {
      try {
        const res = await triggerBackupApi(d.device_id);
        toast.success(`${d.device_name}: ${res.message}`);
        reload(true);
      } catch (e) {
        toast.error(`${d.device_name}: ${errorMessage(e, 'Backup failed')}`);
      }
    });

  const confirmUnenroll = (d) =>
    ask({
      title: 'Remove device from NCM',
      danger: true,
      warning: `Unenroll ${getDeviceLabel(d)} from configuration management.`,
      confirmLabel: 'Unenroll',
      changes: [
        `Unenroll ${getDeviceLabel(d)}: NCM status ACTIVE → NOT_CONFIGURED`,
        'Stops scheduled backups, drift checks and compliance runs for this device',
        d.latest_version_number
          ? `Keeps its stored configuration versions (latest v${d.latest_version_number}); enrolling again continues the numbering`
          : 'It has no stored configuration versions',
        d.credential_profile_name
          ? `Login profile ${d.credential_profile_name} is unlinked (the profile itself is not changed)`
          : d.username
            ? `Its direct credentials (user ${d.username}) are deleted`
            : null,
        'Nothing is changed on the device itself',
      ],
      onConfirm: async () => {
        try {
          await unenrollDeviceApi(d.device_id);
          toast.success(`${d.device_name} removed from NCM`);
          reload(true);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
    });

  const openBulk = (mode) =>
    setEnrollModal({
      deviceIds: selected,
      mode,
      label:
        selected.length === 1
          ? getDeviceLabel(known.current[selected[0]] || { device_id: selected[0] })
          : `${selected.length} devices`,
    });

  const columns = [
    {
      key: 'select',
      width: 44,
      label: (
        <input
          type="checkbox"
          checked={allOnPageSelected}
          onChange={toggleAll}
          aria-label="Select page"
          title={allOnPageSelected ? 'Unselect this page' : 'Select this page'}
        />
      ),
    },
    { key: 'device_name', label: 'Device', sortable: true, width: 170 },
    { key: 'vendor', label: 'Vendor / Platform', sortable: true, width: 160 },
    { key: 'device_group', label: 'Group', sortable: true },
    { key: 'ncm_status', label: 'NCM Status', sortable: true },
    { key: 'capability_status', label: 'Capability', sortable: true },
    { key: 'credential_profile_name', label: 'Credentials', width: 150 },
    { key: 'last_backup_at', label: 'Last Backup', sortable: true },
    { key: 'actions', label: '', align: 'right' },
  ];

  const backupsHref = (d) => `/ncm/backups?device=${d.device_id}`;

  const renderCell = (d, col) => {
    const action = busy[d.device_id];
    const enrolled = d.ncm_status === 'ACTIVE';
    switch (col.key) {
      case 'select':
        return (
          <input
            type="checkbox"
            checked={selected.includes(d.device_id)}
            onChange={() => toggleDevice(d.device_id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${d.device_name}`}
          />
        );
      case 'device_name':
        return (
          <div className={local.deviceCell}>
            {enrolled ? (
              <Link
                href={backupsHref(d)}
                className={clsx(styles.cellMain, styles.ellipsis, local.link)}
                title={`${d.device_name} — open its backups & versions`}
              >
                {d.device_name}
              </Link>
            ) : (
              <div
                className={clsx(styles.cellMain, styles.ellipsis)}
                title={d.device_name}
              >
                {d.device_name}
              </div>
            )}
            <div className={clsx(styles.cellSub, styles.mono, styles.ellipsis)}>
              {d.device_ip}
              {d.device_type ? ` · ${d.device_type}` : ''}
            </div>
          </div>
        );
      case 'vendor':
        return (
          <div>
            <div>{d.vendor || '—'}</div>
            <div className={styles.cellSub}>{d.platform || ''}</div>
          </div>
        );
      case 'device_group':
        return d.device_group || <span className={styles.muted}>—</span>;
      case 'ncm_status': {
        const warningText = getFailureWarning(d);
        return (
          <span className={local.statusCell}>
            <StatusBadge status={d.ncm_status} />
            {warningText && <ChangeWarn title={warningText} />}
          </span>
        );
      }
      case 'capability_status':
        return <StatusBadge status={d.capability_status} dot={false} />;
      case 'credential_profile_name':
        return d.credential_profile_name ? (
          d.credential_profile_name
        ) : d.username ? (
          <span className={styles.cellSub}>Direct ({d.username})</span>
        ) : (
          <span className={styles.muted}>—</span>
        );
      case 'last_backup_at':
        return d.last_backup_at ? (
          <Link
            href={backupsHref(d)}
            className={local.backupLink}
            title={`Last backup ${formatDateTime(d.last_backup_at)} — open backups & versions`}
          >
            <span>{timeAgo(d.last_backup_at)}</span>
            <span className={styles.cellSub}>v{d.latest_version_number}</span>
          </Link>
        ) : (
          <span className={styles.muted}>never</span>
        );
      case 'actions':
        return (
          <div className={styles.rowActions}>
            <WriterOnly>
              <IconButton
                icon="lucide:plug-zap"
                title="Test connection"
                spinning={action === 'test'}
                disabled={Boolean(action)}
                onClick={() =>
                  setEnrollModal({
                    deviceIds: [d.device_id],
                    mode: 'test',
                    label: getDeviceLabel(d),
                  })
                }
              />
            </WriterOnly>
            {enrolled ? (
              <>
                <WriterOnly>
                  <IconButton
                    icon="lucide:download-cloud"
                    title="Back up now"
                    spinning={action === 'backup'}
                    disabled={Boolean(action)}
                    onClick={() => backupNow(d)}
                  />
                </WriterOnly>
                <AdminOnly>
                  <IconButton
                    icon="lucide:unplug"
                    title="Remove from NCM"
                    danger
                    onClick={() => confirmUnenroll(d)}
                  />
                </AdminOnly>
              </>
            ) : (
              <AdminOnly>
                <IconButton
                  icon="lucide:log-in"
                  title="Enroll"
                  disabled={Boolean(action)}
                  onClick={() =>
                    setEnrollModal({
                      deviceIds: [d.device_id],
                      mode: 'enroll',
                      label: getDeviceLabel(d),
                    })
                  }
                />
              </AdminOnly>
            )}
          </div>
        );
      default:
        return d[col.key];
    }
  };

  const counts = options?.status_counts || {};
  const inventory = options?.total_devices;
  const failedCount = (counts.ERROR || 0) + (counts.BACKUP_FAILED || 0);
  const moreCount = MORE_FILTER_KEYS.filter((k) => filters[k]).length;
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const currentTab = getStatusTab(filters.ncm_status);
  const getPercent = (n) =>
    inventory > 0 ? Math.round((n / inventory) * 100) : null;
  const enrolledPct = getPercent(counts.ACTIVE || 0);
  const failedPct = getPercent(failedCount);
  // Search or "More filters" narrow the list beyond the status tab (whose count is already shown)
  const isNarrowed = Boolean(filters.search) || moreCount > 0;

  const tabs = [
    {
      key: 'all',
      label: 'All',
      icon: 'lucide:boxes',
      count: inventory,
      hint: 'Every inventory device',
    },
    {
      key: 'ACTIVE',
      label: 'Active',
      icon: 'lucide:check-circle-2',
      count: options ? counts.ACTIVE || 0 : undefined,
      hint: 'Enrolled: backed up on schedule, drift and compliance checked',
    },
    {
      key: 'NOT_CONFIGURED',
      label: 'Not configured',
      icon: 'lucide:circle-dashed',
      count: options ? counts.NOT_CONFIGURED || 0 : undefined,
      hint: 'Not enrolled yet: enroll or auto-enroll them',
    },
    {
      key: 'FAILED',
      label: 'Failed',
      icon: 'lucide:x-circle',
      count: options ? failedCount : undefined,
      hint: `Enrollment failed: ${counts.ERROR || 0} error (could not log in) · ${counts.BACKUP_FAILED || 0} backup failed (login worked, config not collected)`,
    },
  ];

  const emptyFiltered = activeFilterCount > 0;

  return (
    <NcmPage
      title="Devices"
      adminNote="Only administrators can add devices to NCM or remove them."
      icon="lucide:server"
      description="Enroll devices so NCM can back up and change their configuration."
      actions={
        <AdminOnly>
          <Button
            variant="primary"
            onClick={() => setAutoModal({ deviceIds: [] })}
            disabled={jobRunning || !profiles}
            title={
              jobRunning
                ? 'An auto-enrollment is already running'
                : 'Enroll the inventory (or a type / vendor / group) by trying login profiles in your order'
            }
          >
            <Icon icon="lucide:wand-sparkles" width={15} /> Auto-Enroll
          </Button>
        </AdminOnly>
      }
      subheader={
        <>
          <PageTabs
            tabs={tabs}
            value={currentTab}
            onChange={(k) => setFilter('ncm_status', TAB_STATUS[k])}
          />
          <div className={styles.subheaderEnd}>
            <SearchBox
              value={filters.search}
              onChange={(v) => setFilter('search', v)}
              placeholder="Search name, IP, vendor, group…"
            />
            <Button
              variant={moreOpen || moreCount ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setMoreOpen((o) => !o)}
              title="Capability, vendor, type, group, login profile, exact NCM status"
            >
              <Icon icon="lucide:sliders-horizontal" width={14} /> More filters
              {moreCount > 0 && (
                <span className={local.badgeCount}>{moreCount}</span>
              )}
              <Icon
                icon={moreOpen ? 'lucide:chevron-up' : 'lucide:chevron-down'}
                width={14}
              />
            </Button>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className={styles.linkButton}
                onClick={clearFilters}
                title="Clear search, status and all other filters"
              >
                Clear all
              </button>
            )}
          </div>
        </>
      }
      footer={{
        status: (
          <>
            <FooterStat
              label="of inventory enrolled"
              tone="ok"
              value={enrolledPct == null ? null : `${enrolledPct}%`}
              hint={`${counts.ACTIVE || 0} of ${inventory ?? '—'} inventory devices are active in NCM (backed up, drift and compliance checked)`}
            />
            {failedCount > 0 && failedPct != null && (
              <FooterStat
                label="failed"
                tone="bad"
                value={failedPct ? `${failedPct}%` : '<1%'}
                hint={`${failedCount} devices could not be enrolled or backed up — click to show them`}
                onClick={() => setFilter('ncm_status', FAILED_STATUSES)}
              />
            )}
            {isNarrowed && data && (
              <FooterStat
                label="match search / filters"
                value={total}
                hint="Devices matching the current status, search and filters"
              />
            )}
          </>
        ),
        actions:
          selected.length > 0 ? (
            <div className={local.bulkBar}>
              <strong title="Selection is kept across pages and filters">
                {selected.length} selected
              </strong>
              <WriterOnly>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => openBulk('test')}
                >
                  <Icon icon="lucide:plug-zap" width={14} /> Test
                </Button>
              </WriterOnly>
              <AdminOnly>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => openBulk('enroll')}
                >
                  <Icon icon="lucide:log-in" width={14} /> Enroll
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={jobRunning || !profiles}
                  title="Try login profiles in order on the selected devices"
                  onClick={() => setAutoModal({ deviceIds: selected })}
                >
                  <Icon icon="lucide:wand-sparkles" width={14} /> Auto-enroll
                </Button>
              </AdminOnly>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          ) : (
            <span className={local.footerMeta}>
              <span className={styles.muted}>
                {isAdmin
                  ? 'Select rows to test or enroll in bulk'
                  : 'Select rows to test them'}
              </span>
              {updatedAt && (
                <span
                  className={styles.muted}
                  title={formatDateTime(updatedAt)}
                >
                  · Updated {timeAgo(updatedAt)}
                </span>
              )}
              <RefreshButton loading={loading} onClick={() => reload()} />
            </span>
          ),
      }}
    >
      {job && <AutoEnrollProgress job={job} onClose={() => setJob(null)} />}

      {moreOpen && (
        <div className={local.moreFilters}>
          <FilterSelect
            value={filters.ncm_status}
            onChange={(v) => setFilter('ncm_status', v)}
            options={buildStatusOptions(options?.ncm_statuses)}
            placeholder="NCM status"
          />
          <FilterSelect
            value={filters.capability_status}
            onChange={(v) => setFilter('capability_status', v)}
            options={toOptions(options?.capability_statuses)}
            placeholder="Capability"
          />
          <FilterSelect
            value={filters.vendor}
            onChange={(v) => setFilter('vendor', v)}
            options={toOptions(options?.vendors)}
            placeholder="Vendor"
          />
          <FilterSelect
            value={filters.device_type}
            onChange={(v) => setFilter('device_type', v)}
            options={toOptions(options?.device_types)}
            placeholder="Device type"
          />
          <FilterSelect
            value={filters.device_group}
            onChange={(v) => setFilter('device_group', v)}
            options={toOptions(options?.device_groups)}
            placeholder="Device group"
          />
          <FilterSelect
            value={filters.credential_profile_id}
            onChange={(v) => setFilter('credential_profile_id', v)}
            options={profileFilterOptions}
            placeholder="Login profile"
          />
          {moreCount > 0 && (
            <button
              type="button"
              className={styles.linkButton}
              onClick={clearMoreFilters}
            >
              Reset these ({moreCount})
            </button>
          )}
        </div>
      )}

      {loadError && (
        <div className={styles.notice}>
          Could not load devices: {errorMessage(loadError)}{' '}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => reload()}
          >
            Retry
          </button>
        </div>
      )}

      <div className={local.tableArea}>
        <DataTable
          height="lg"
          className={clsx(styles.fillTable, local.table)}
          columns={columns}
          data={devices}
          keyExtractor={(d) => d.device_id}
          renderCell={renderCell}
          isLoading={loading}
          sortKey={sort.key}
          sortDir={sort.dir}
          onSort={(key) =>
            setSort((s) => ({
              key,
              dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc',
            }))
          }
          emptyTitle={emptyFiltered ? 'No matching devices' : 'No devices'}
          emptyMessage={
            emptyFiltered
              ? 'Nothing matches these filters — use "Clear all" to see every device.'
              : 'The inventory is empty — add devices in Inventory first.'
          }
        />
        {total > 0 && (
          <Pagination
            currentPage={page}
            totalItems={total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        )}
      </div>

      {enrollModal && (
        <EnrollModal
          request={enrollModal}
          profileOptions={profileOptions}
          onClose={() => setEnrollModal(null)}
          onDone={(result) => {
            setEnrollModal(null);
            setTestResults(result);
            setSelected([]);
            reload(true);
          }}
        />
      )}

      <Modal
        isOpen={Boolean(testResults)}
        onClose={() => setTestResults(null)}
        title={testResults?.title}
        className={styles.mediumModal}
      >
        {testResults && (
          <div className={styles.form}>
            <div className={styles.inlineStats}>
              <span className={styles.ok}>
                ✓ Success: {testResults.rows.filter((r) => r.success).length}
              </span>
              <span className={styles.bad}>
                ✕ Failed: {testResults.rows.filter((r) => !r.success).length}
              </span>
            </div>
            <DataTable
              height="sm"
              columns={[
                { key: 'device_ip', label: 'Device' },
                { key: 'status', label: 'Result' },
                { key: 'message', label: 'Details' },
              ]}
              data={testResults.rows}
              keyExtractor={(r) => r.device_id}
              renderCell={(r, c) => {
                if (c.key === 'device_ip') {
                  const d = known.current[r.device_id];
                  return (
                    <div>
                      {d?.device_name && d.device_name !== r.device_ip && (
                        <div className={styles.cellMain}>{d.device_name}</div>
                      )}
                      <span className={clsx(styles.cellSub, styles.mono)}>
                        {r.device_ip}
                      </span>
                    </div>
                  );
                }
                if (c.key === 'status')
                  return (
                    <StatusBadge
                      status={
                        r.ncm_status ||
                        r.capability ||
                        (r.success ? 'SUCCESS' : 'FAILED')
                      }
                    />
                  );
                return <span className={styles.cellSub}>{r.message}</span>;
              }}
            />
          </div>
        )}
      </Modal>

      {autoModal && (
        <AutoEnrollModal
          profiles={profiles || []}
          options={options}
          deviceIds={autoModal.deviceIds || []}
          onClose={() => setAutoModal(false)}
          onStarted={(started) => {
            setAutoModal(false);
            setJob({
              job_id: started.job_id,
              status: 'running',
              total_devices: started.total_devices,
              processed: started.skipped_already_active || 0,
              enrolled: 0,
              failed: 0,
              already_active: started.skipped_already_active || 0,
              profile_order: started.profile_order,
            });
          }}
        />
      )}

      {confirmDialog}
    </NcmPage>
  );
};

export default DeviceEnrollment;
