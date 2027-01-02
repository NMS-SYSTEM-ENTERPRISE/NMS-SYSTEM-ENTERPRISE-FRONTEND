'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { useDiscoveryProfile } from '@/hooks/discovery-settings/discovery-profile/profile/useDiscoveryProfile';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useModalClose } from '@/hooks/useModalClose';
import { Icon } from '@iconify/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './styles.module.css';
import { DEVICE_STATUS_FILTERS } from '@/utils/constants/settings/discovery/profile/details';
import { formatDayTime } from '@/utils/time';

const DEVICES_COLUMNS = [
  { key: 'select', label: '', width: '48px' },
  { key: 'ip_address', label: 'IP ADDRESS', width: '130px' },
  { key: 'hostname', label: 'HOSTNAME' },
  { key: 'mac_address', label: 'MAC ADDRESS', width: '160px' },
  { key: 'device_type', label: 'DEVICE TYPE', width: '130px' },
  { key: 'vendor', label: 'VENDOR', width: '130px' },
  { key: 'model', label: 'MODEL / FIRMWARE', width: '170px' },
  { key: 'protocol_type', label: 'PROTOCOL', width: '120px' },
  { key: 'status', label: 'STATUS', width: '200px' },
  { key: 'discovered_at', label: 'DISCOVERED AT', width: '160px' },
];

// Only live devices that are not monitored yet can be commissioned
const isSelectable = ({ status }) => status !== 'Commissioned' && status !== 'Dead';

const countDevices = (count) => `${count} device${count === 1 ? '' : 's'}`;

/** What happened to the chosen devices: [{ status, text }], the status gives the colour */
const describeResult = ({ commissioned, aliases = [], skipped_due_to_license: skipped, failed = [], dead = [] }) => {
  const lines = [
    commissioned > 0 && { status: 'success', text: `${countDevices(commissioned)} added to monitoring.` },
    aliases.length > 0 && {
      status: 'info',
      text: `${aliases.length} address${aliases.length === 1 ? '' : 'es'} removed from the list: ${aliases.length === 1 ? 'it belongs' : 'they belong'} to a device already monitored (${aliases.join(', ')}).`,
    },
    skipped > 0 && { status: 'warning', text: `${countDevices(skipped)} not added: the device limit of the license is reached.` },
    dead.length > 0 && {
      status: 'neutral',
      text: `${countDevices(dead.length)} left out: no answer in the last scan (${dead.join(', ')}).`,
    },
    failed.length > 0 && { status: 'danger', text: `${countDevices(failed.length)} failed: ${failed.join(', ')}.` },
  ].filter(Boolean);
  return lines.length ? lines : [{ status: 'info', text: 'Nothing to add: these devices are monitored already.' }];
};

export const DiscoveredDevicesModal = ({ profile, onClose }) => {
  const isAdmin = useIsAdmin();
  const { getProfileDevices, commissionDevices, replaceDevice } = useDiscoveryProfile();
  
  const [devices, setDevices] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [searchTags, setSearchTags] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [statusCounts, setStatusCounts] = useState(null);
  const [refreshCount, setRefreshCount] = useState(0); // one more = load the list again
  
  const [selectedIds, setSelectedIds] = useState([]);
  const [isFetching, setIsFetching] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [isCommissioning, setIsCommissioning] = useState(false);
  const [resultLines, setResultLines] = useState([]);
  const [replacement, setReplacement] = useState(null); // the discovered device to confirm
  const [isReplacing, setIsReplacing] = useState(false);
  const latestLoad = useRef(0); // an answer that comes after a newer request is not shown
  const overlayProps = useModalClose(true, isCommissioning ? undefined : onClose);

  const fetchDevices = useCallback(async () => {
    latestLoad.current += 1;
    const load = latestLoad.current;
    setIsFetching(true);
    const params = {
      page: currentPage,
      limit: pageSize,
    };
    if (searchTags.length > 0) {
      params.search = searchTags.join(' ');
    }
    if (statusFilter) {
      params.status = statusFilter;
    }
    const data = await getProfileDevices(profile.id, params);
    if (load !== latestLoad.current) return;
    if (data && !data.items?.length && currentPage > 1) {
      setCurrentPage(1); // the devices of this page left the filter
      return;
    }
    if (data) {
      setDevices(data.items || []);
      setTotalRecords(data.total_records || 0);
      setStatusCounts(data.status_counts || null);
    } else setDevices([]); // no devices of another page or filter
    setHasLoadError(!data);
    setIsFetching(false);
  }, [profile, currentPage, pageSize, searchTags, statusFilter, getProfileDevices]);

  useEffect(() => {
    fetchDevices();
  }, [fetchDevices, refreshCount]);

  const pageIds = devices.filter(isSelectable).map((d) => d.id);

  const handleFilterChange = (status) => {
    if (status === statusFilter) return;
    setStatusFilter(status);
    setCurrentPage(1);
    setSelectedIds([]); // a device out of view is never commissioned
  };

  const getFilterCount = (status) =>
    status ? statusCounts[status] || 0 : Object.values(statusCounts).reduce((sum, count) => sum + count, 0);

  // Adds or removes the devices of this page; the ones chosen on other pages stay
  const handleSelectAll = (checked) => {
    setSelectedIds((prev) => {
      const others = prev.filter((id) => !pageIds.includes(id));
      return checked ? [...others, ...pageIds] : others;
    });
  };

  const handleSelectRow = (id, checked) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(selectedId => selectedId !== id));
    }
  };

  const handleCommission = async () => {
    setIsCommissioning(true);
    setResultLines([]);
    const result = await commissionDevices(selectedIds);
    setIsCommissioning(false);
    if (result) {
      setResultLines(describeResult(result));
      setSelectedIds([]);
      setRefreshCount((count) => count + 1); // show the new status and counts
    }
  };

  const handleReplace = async (device) => {
    setIsReplacing(true);
    setResultLines([]);
    const result = await replaceDevice(device.id, device.replaces.id);
    setIsReplacing(false);
    setReplacement(null);
    if (result) {
      setResultLines([{ status: 'success', text: result.message }]);
      setSelectedIds((prev) => prev.filter((id) => id !== device.id));
    }
    setRefreshCount((count) => count + 1);
  };

  const renderCell = (row, col) => {
    switch (col.key) {
      case 'select':
        if (!isSelectable(row)) return null;
        return (
          <Checkbox
            checked={selectedIds.includes(row.id)}
            onChange={(e) => handleSelectRow(row.id, e.target.checked)}
          />
        );
      case 'status': {
        const isCommissioned = row.status === 'Commissioned';
        return (
          <>
            <Badge variant={isCommissioned ? 'success' : 'info'} dot>
              {isCommissioned ? 'Commissioned' : 'Not commissioned'}
            </Badge>
            {row.status === 'Dead' && row.last_seen_at && (
              <div className={styles.lastSeen}>Last seen {formatDayTime(row.last_seen_at)}</div>
            )}
            {row.replaces && (
              <div className={styles.replaces}>
                <span>Same name as {row.replaces.ip_address}, which is down</span>
                {isAdmin && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setReplacement(row)}>
                    Replace old device
                  </Button>
                )}
              </div>
            )}
          </>
        );
      }
      case 'discovered_at':
        return <span className={`${styles.tableMuted} ${styles.nowrap}`}>{row.discovered_at ? formatDayTime(row.discovered_at) : '-'}</span>;
      case 'device_type':
        return row.classified_type || row.device_type || <span className={styles.tableMuted}>N/A</span>;
      case 'model': {
        const parts = [row.model, row.firmware_version].filter(Boolean);
        return parts.length ? (
          <span title={row.serial_number ? `Serial: ${row.serial_number}` : undefined}>{parts.join(' / ')}</span>
        ) : (
          <span className={styles.tableMuted}>N/A</span>
        );
      }
      case 'ip_address':
        return <span className={styles.nowrap}>{row.ip_address}</span>;
      case 'mac_address':
        return row.mac_address ? (
          <span className={styles.nowrap}>{row.mac_address}</span>
        ) : (
          <span className={styles.tableMuted}>N/A</span>
        );
      case 'hostname':
      case 'vendor':
        return row[col.key] || <span className={styles.tableMuted}>N/A</span>;
      case 'protocol_type':
        return (
          <div className={styles.nowrap} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {row.protocol_type === 'Ping' && <Icon icon="mdi:lan-connect" width={16} height={16} />}
            {row.protocol_type?.startsWith('SNMP') && <Icon icon="mdi:server-network" width={16} height={16} />}
            <span>{row.protocol_type || <span className={styles.tableMuted}>N/A</span>}</span>
          </div>
        );
      default:
        return row[col.key];
    }
  };

  const isPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  return (
    <>
    <div className={styles.modalOverlay} {...overlayProps}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Discovered Devices: {profile.name}</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} disabled={isCommissioning}>
            <Icon icon="mdi:close" width={24} height={24} />
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.toolbar}>
            <div className={styles.toolbarActions}>
              <Checkbox
                checked={isPageSelected}
                onChange={(e) => handleSelectAll(e.target.checked)}
                label="Select all on this page"
                disabled={isFetching || pageIds.length === 0}
              />
              <Button
                variant="primary"
                onClick={handleCommission}
                disabled={!isAdmin || selectedIds.length === 0 || isCommissioning}
              >
                <Icon icon="mdi:check-circle-outline" width={18} height={18} />
                {isCommissioning ? 'Commissioning...' : `Commission Selected (${selectedIds.length})`}
              </Button>
            </div>
            <SearchInput
              tags={searchTags}
              onTagsChange={(tags) => {
                setSearchTags(tags);
                setCurrentPage(1);
              }}
              placeholder="Search devices by IP, hostname or MAC..."
            />
          </div>

          <div>
            <div className={styles.filterButtons} role="group" aria-label="Filter by status">
              {DEVICE_STATUS_FILTERS.map(({ value, label }) => (
                <Button
                  key={label}
                  type="button"
                  variant="secondary"
                  size="sm"
                  className={value === statusFilter ? styles.filterActive : undefined}
                  aria-pressed={value === statusFilter}
                  onClick={() => handleFilterChange(value)}
                >
                  {statusCounts ? `${label} (${getFilterCount(value)})` : label}
                </Button>
              ))}
            </div>
            <p className={styles.filterHelp}>
              {DEVICE_STATUS_FILTERS.find(({ value }) => value === statusFilter).help}
            </p>
          </div>

          {resultLines.length > 0 && (
            <div className={styles.result} role="status">
              {resultLines.map(({ status, text }) => (
                <p key={status} className={styles[`result_${status}`]}>
                  {text}
                </p>
              ))}
            </div>
          )}

          <Table
            className={styles.devicesTable}
            columns={DEVICES_COLUMNS}
            data={devices}
            keyExtractor={(d) => d.id}
            renderCell={renderCell}
            isLoading={isFetching}
            emptyTitle={hasLoadError ? 'Could Not Load Devices' : 'No Devices'}
            emptyMessage={
              hasLoadError
                ? 'The server did not send the devices. Close this window and try again.'
                : searchTags.length > 0
                  ? 'No devices found matching your search.'
                  : statusFilter
                    ? 'No devices with this status.'
                    : 'This profile has not found any device yet.'
            }
          />

          <Pagination
            currentPage={currentPage}
            totalItems={totalRecords}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>
    </div>

    <Modal
      isOpen={Boolean(replacement)}
      onClose={isReplacing ? undefined : () => setReplacement(null)}
      title="Replace old device?"
      className={styles.replaceModal}
    >
      {replacement && (
        <>
          <p>
            Use this only when the hardware of <strong>{replacement.replaces.shown_name}</strong> was replaced.
          </p>
          <dl className={styles.replaceDetails}>
            <dt>Old device</dt>
            <dd>{replacement.replaces.ip_address} (down)</dd>
            <dt>New device</dt>
            <dd>
              {[replacement.ip_address, replacement.mac_address, replacement.model].filter(Boolean).join(' · ')}
            </dd>
          </dl>
          <p>
            The new device takes over the name, group, history, alerts and tickets of the old one. This cannot be undone.
          </p>
          <div className={styles.replaceActions}>
            <Button type="button" variant="secondary" onClick={() => setReplacement(null)} disabled={isReplacing}>
              Cancel
            </Button>
            <Button type="button" variant="primary" onClick={() => handleReplace(replacement)} disabled={isReplacing}>
              {isReplacing ? 'Replacing...' : 'Replace'}
            </Button>
          </div>
        </>
      )}
    </Modal>
    </>
  );
};
