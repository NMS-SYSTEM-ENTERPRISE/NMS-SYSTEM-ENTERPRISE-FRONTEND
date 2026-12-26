'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import {
  autoEnrollAllApi,
  enrollDevicesApi,
  getAutoEnrollJobApi,
  getDeviceFilterOptionsApi,
  listAutoEnrollJobsApi,
  listCredentialProfilesApi,
  listNcmDevicesApi,
  testConnectionApi,
  triggerBackupApi,
  unenrollDeviceApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AdminOnly,
  WriterOnly,
  ChangeWarn,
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
  usePolling,
} from '../shared/components';
import {
  errorMessage,
  formatDateTime,
  timeAgo,
  toOptions,
} from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import local from './devices.module.css';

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
          ? `Credential profile ${d.credential_profile_name} is unlinked (the profile itself is not changed)`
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
      description="Bring inventory devices under configuration management: test access, enroll with credentials, or auto-enroll by trying credential profiles in order."
      actions={
        <AdminOnly>
          <Button
            variant="primary"
            onClick={() => setAutoModal({ deviceIds: [] })}
            disabled={jobRunning || !profiles}
            title={
              jobRunning
                ? 'An auto-enrollment is already running'
                : 'Enroll the inventory (or a type / vendor / group) by trying credential profiles in your order'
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
              title="Capability, vendor, type, group, credential profile, exact NCM status"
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
                  title="Try credential profiles in order on the selected devices"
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
            placeholder="Credential profile"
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

/** Enroll or test-connection modal: credential profile or direct credentials. */
const EnrollModal = ({ request, profileOptions, onClose, onDone }) => {
  const [mode, setMode] = useState('profile');
  const [form, setForm] = useState({
    credential_profile_id: '',
    connection_method: '',
    port: '',
    username: '',
    password: '',
    secret: '',
    auto_enroll: false,
  });
  const [running, setRunning] = useState(false);
  // Enrolling changes NCM state: list exactly what will change before it runs
  const [review, setReview] = useState(null);
  const isTest = request.mode === 'test';
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const enrollChanges = () => {
    const profileLabel = profileOptions.find(
      (o) => String(o.value) === String(form.credential_profile_id)
    )?.label;
    const using =
      mode === 'direct'
        ? `direct credentials (user ${form.username}, ${form.connection_method || 'protocol from vendor'}${form.port ? `:${form.port}` : ''})`
        : profileLabel
          ? `credential profile ${profileLabel}`
          : 'the credentials already stored for each device';
    return [
      isTest
        ? `Test ${request.label} with ${using}; every device that passes is enrolled`
        : `Enroll ${request.label} with ${using}`,
      'Each device that logs in: NCM status → ACTIVE, and its running configuration is stored as a backup version (a new version only if it differs from the latest stored one)',
      mode === 'direct'
        ? 'Each enrolled device stores these credentials (password encrypted) and uses them for scheduled backups'
        : profileLabel
          ? `Each enrolled device is linked to ${profileLabel}; that protocol and port are used for its backups`
          : null,
      'A device that fails: NCM status → ERROR; the tried credentials are not linked to it',
      'Devices that are already active are left unchanged',
      'Nothing is changed on the devices themselves (read-only: login + show running-config)',
    ];
  };

  const submit = async () => {
    const body = { device_ids: request.deviceIds };
    if (mode === 'profile') {
      if (!form.credential_profile_id && !isTest)
        return toast.error('Choose a credential profile');
      if (form.credential_profile_id)
        body.credential_profile_id = form.credential_profile_id;
    } else {
      if (!form.username || !form.password)
        return toast.error('Username and password are required');
      Object.assign(body, {
        username: form.username,
        password: form.password,
        secret: form.secret || undefined,
        connection_method: form.connection_method || undefined,
        port: form.port ? Number(form.port) : undefined,
      });
    }
    if (isTest) body.auto_enroll = form.auto_enroll;
    if ((!isTest || form.auto_enroll) && !review) {
      setReview(enrollChanges());
      return;
    }

    setRunning(true);
    try {
      const res = isTest
        ? await testConnectionApi(body)
        : await enrollDevicesApi(body);
      const rows = res.results || [res];
      const ok = rows.filter((r) => r.success).length;
      toast[ok === rows.length ? 'success' : ok ? 'warning' : 'error'](
        `${isTest ? 'Connection test' : 'Enrollment'}: ${ok}/${rows.length} succeeded`
      );
      onDone({
        title: isTest ? 'Connection test results' : 'Enrollment results',
        rows,
      });
    } catch (e) {
      toast.error(
        errorMessage(e, isTest ? 'Connection test failed' : 'Enrollment failed')
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={running ? undefined : onClose}
      title={`${isTest ? 'Test connection' : 'Enroll'} — ${request.label}`}
    >
      <div className={styles.form}>
        {review ? (
          <>
            <div className={styles.warningBanner}>
              <Icon icon="lucide:triangle-alert" width={18} />
              <span>
                Enrolling changes the NCM state of these devices. Review what
                will happen before you continue.
              </span>
            </div>
            <div>
              <div className={styles.confirmChangesTitle}>What will happen</div>
              <ul className={styles.confirmChanges}>
                {review.filter(Boolean).map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <>
            <div className={styles.checkboxRow}>
              <label className={styles.checkboxRow}>
                <input
                  type="radio"
                  checked={mode === 'profile'}
                  onChange={() => setMode('profile')}
                />{' '}
                Credential profile
              </label>
              <label className={styles.checkboxRow}>
                <input
                  type="radio"
                  checked={mode === 'direct'}
                  onChange={() => setMode('direct')}
                />{' '}
                Direct credentials
              </label>
            </div>

            {mode === 'profile' ? (
              <FormRow
                label="Credential profile"
                required={!isTest}
                hint={
                  isTest
                    ? 'Leave empty to use the credentials already stored for the device'
                    : 'The profile protocol and port are used for the connection'
                }
              >
                <SelectComponent
                  options={profileOptions}
                  value={form.credential_profile_id}
                  onChange={(e) => set('credential_profile_id', e.target.value)}
                  placeholder="Select profile…"
                />
              </FormRow>
            ) : (
              <div className={styles.formGrid}>
                <FormRow
                  label="Protocol"
                  hint="Auto-detected from vendor if empty"
                >
                  <select
                    className={styles.nativeSelect}
                    value={form.connection_method}
                    onChange={(e) => set('connection_method', e.target.value)}
                  >
                    <option value="">Auto</option>
                    <option value="SSH">SSH</option>
                    <option value="TELNET">Telnet</option>
                  </select>
                </FormRow>
                <FormRow label="Port" hint="22 SSH / 23 Telnet if empty">
                  <input
                    className={styles.input}
                    type="number"
                    value={form.port}
                    onChange={(e) => set('port', e.target.value)}
                  />
                </FormRow>
                <FormRow label="Username" required>
                  <input
                    className={styles.input}
                    value={form.username}
                    autoComplete="off"
                    onChange={(e) => set('username', e.target.value)}
                  />
                </FormRow>
                <FormRow label="Password" required>
                  <input
                    className={styles.input}
                    type="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => set('password', e.target.value)}
                  />
                </FormRow>
                <FormRow label="Enable secret" full>
                  <input
                    className={styles.input}
                    type="password"
                    autoComplete="new-password"
                    value={form.secret}
                    onChange={(e) => set('secret', e.target.value)}
                  />
                </FormRow>
              </div>
            )}

            {isTest && (
              <AdminOnly>
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={form.auto_enroll}
                    onChange={(e) => set('auto_enroll', e.target.checked)}
                  />
                  Enroll devices that pass the test
                </label>
              </AdminOnly>
            )}
            {!isTest && (
              <div className={`${styles.notice} ${styles.noticeInfo}`}>
                Enrollment logs in, reads the running configuration and stores
                it as a backup version (Version 1 for a new device). Nothing is
                changed on the device.
              </div>
            )}
            {isTest && !form.auto_enroll && (
              <div className={styles.hint}>
                A test changes nothing on the device. For devices that are not
                active yet it records the result (capable / unmanageable), and a
                credential profile that works is linked to them.
              </div>
            )}
          </>
        )}
        {running && request.deviceIds.length > 1 && (
          <div className={styles.hint}>
            Devices are processed one by one (about 10–20 s each). Keep this
            window open.
          </div>
        )}

        <div className={styles.formActions}>
          <Button
            variant="secondary"
            onClick={review ? () => setReview(null) : onClose}
            disabled={running}
          >
            {review ? 'Back' : 'Cancel'}
          </Button>
          <Button variant="primary" onClick={submit} disabled={running}>
            {running
              ? 'Working…'
              : review
                ? isTest
                  ? 'Confirm: test and enroll'
                  : 'Confirm enroll'
                : isTest
                  ? 'Run test'
                  : 'Enroll'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const AutoEnrollModal = ({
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
      return toast.error('Select at least one credential profile');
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
            <FormRow label="Credential profiles (order matters)" required>
              {active.length === 0 && (
                <span className={styles.bad}>
                  No active SSH or Telnet credential profiles. Create one first.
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
const AutoEnrollProgress = ({ job, onClose }) => {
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

export default DeviceEnrollment;
