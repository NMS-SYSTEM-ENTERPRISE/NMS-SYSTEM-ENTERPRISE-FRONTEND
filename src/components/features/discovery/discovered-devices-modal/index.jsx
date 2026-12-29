'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { useDiscoveryProfile } from '@/hooks/discovery-settings/discovery-profile/profile/useDiscoveryProfile';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useModalClose } from '@/hooks/useModalClose';
import { Icon } from '@iconify/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './styles.module.css';
import { formatDayTime } from '@/utils/time';

const DEVICES_COLUMNS = [
  { key: 'select', label: '', width: '48px' },
  { key: 'ip_address', label: 'IP ADDRESS', width: '130px' },
  { key: 'hostname', label: 'HOSTNAME', width: '175px' },
  { key: 'mac_address', label: 'MAC ADDRESS', width: '160px' },
  { key: 'device_type', label: 'DEVICE TYPE', width: '130px' },
  { key: 'device_group', label: 'GROUP' },
  { key: 'vendor', label: 'VENDOR', width: '130px' },
  { key: 'model', label: 'MODEL / FIRMWARE', width: '170px' },
  { key: 'protocol_type', label: 'PROTOCOL', width: '120px' },
  { key: 'status', label: 'STATUS', width: '160px' },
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
      text: `${countDevices(aliases.length)} linked, not added: the address belongs to a device already monitored (${aliases.join(', ')}).`,
    },
    skipped > 0 && { status: 'warning', text: `${countDevices(skipped)} not added: the device limit of the license is reached.` },
    dead.length > 0 && {
      status: 'neutral',
      text: `${countDevices(dead.length)} left out: not found in the last discovery (${dead.join(', ')}).`,
    },
    failed.length > 0 && { status: 'danger', text: `${countDevices(failed.length)} failed: ${failed.join(', ')}.` },
  ].filter(Boolean);
  return lines.length ? lines : [{ status: 'info', text: 'Nothing to add: these devices are monitored already.' }];
};

export const DiscoveredDevicesModal = ({ profile, onClose }) => {
  const isAdmin = useIsAdmin();
  const { getProfileDevices, commissionDevices } = useDiscoveryProfile();
  
  const [devices, setDevices] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [searchTags, setSearchTags] = useState([]);
  
  const [selectedIds, setSelectedIds] = useState([]);
  const [isFetching, setIsFetching] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [isCommissioning, setIsCommissioning] = useState(false);
  const [resultLines, setResultLines] = useState([]);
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
    const data = await getProfileDevices(profile.id, params);
    if (load !== latestLoad.current) return;
    if (data) {
      setDevices(data.items || []);
      setTotalRecords(data.total_records || 0);
    }
    setHasLoadError(!data);
    setIsFetching(false);
  }, [profile, currentPage, pageSize, searchTags, getProfileDevices]);

  useEffect(() => {
    fetchDevices();
  }, [fetchDevices]);

  const pageIds = devices.filter(isSelectable).map((d) => d.id);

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
      fetchDevices(); // Refresh list to show updated status
    }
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
      case 'status':
        const status = row.status || 'Unknown';
        const statusVariant = status === 'Commissioned' ? 'success' : status === 'Alive' ? 'info' : status === 'Dead' ? 'danger' : 'neutral';
        return <Badge variant={statusVariant} dot>{status}</Badge>;
      case 'discovered_at':
        return <span className={`${styles.tableMuted} ${styles.nowrap}`}>{row.discovered_at ? formatDayTime(row.discovered_at) : '-'}</span>;
      case 'device_type':
        return row.classified_type || row.device_type || <span className={styles.tableMuted}>N/A</span>;
      case 'device_group':
        // The group commission gives it (profile rule for its type, else the default group)
        return row.classified_group || <span className={styles.tableMuted}>Ungrouped</span>;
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
  );
};
