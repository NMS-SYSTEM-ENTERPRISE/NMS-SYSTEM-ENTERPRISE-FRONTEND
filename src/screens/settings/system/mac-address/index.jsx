'use client';

import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { useToast } from '@/hooks/useToast';
import { getMacAddressesApi } from '@/networking/settings/system/system-apis';
import { PageTabs } from '@/screens/ncm/shared/frame';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const COLUMNS = [
  { key: 'mac_address', label: 'MAC Address' },
  { key: 'device_name', label: 'Device' },
  { key: 'device_type', label: 'Type' },
  { key: 'ip_address', label: 'IP Address' },
  { key: 'interface', label: 'Interface' },
  { key: 'connected_to', label: 'Connected To' },
];

const ALL_TYPES = 'all';
const MAX_CONNECTIONS = 2; // a core switch has many neighbours: the rest is in the tooltip

const renderCell = (row, { key }) => {
  if (key !== 'connected_to') return row[key] || '–';
  const connections = row.connected_to;
  if (!connections.length) return '–';
  const hidden = connections.length - MAX_CONNECTIONS;
  return (
    <div title={connections.join('\n')}>
      {connections.slice(0, MAX_CONNECTIONS).map((connection) => (
        <div key={connection}>{connection}</div>
      ))}
      {hidden > 0 && `and ${hidden} more`}
    </div>
  );
};

const MACAddressList = () => {
  const [query, setQuery] = useState({ search: [], deviceType: null, page: 1, limit: 50 });
  const [data, setData] = useState(null);
  const [hasFailed, setHasFailed] = useState(false);
  const { showError } = useToast();

  useEffect(() => {
    let isCurrent = true; // an older answer must not replace a newer one
    getMacAddressesApi(query)
      .then((response) => {
        if (!isCurrent) return;
        setData(response.data);
        setHasFailed(false);
      })
      .catch((error) => {
        if (!isCurrent) return;
        setHasFailed(true);
        showError(error?.detail || 'The MAC addresses could not be loaded.');
      });
    return () => {
      isCurrent = false;
    };
  }, [query, showError]);

  const deviceTypes = data?.device_types || [];
  const tabs = [
    { key: ALL_TYPES, label: 'All', count: deviceTypes.reduce((sum, type) => sum + type.count, 0) },
    ...deviceTypes.map((type) => ({ key: type.device_type, label: type.device_type, count: type.count })),
  ];

  return (
    <div className={styles.mainContent}>
      <div className={styles.contentArea}>
        <div className={styles.contentHeader}>
          <SearchInput
            tags={query.search}
            onTagsChange={(search) => setQuery({ ...query, search, deviceType: null, page: 1 })}
            placeholder="Search MAC address, device, IP address or switch..."
          />
        </div>
        <div className={styles.listPageBody}>
          <div className={localStyles.typeTabs}>
            <PageTabs
              tabs={tabs}
              value={query.deviceType || ALL_TYPES}
              onChange={(key) => setQuery({ ...query, deviceType: key === ALL_TYPES ? null : key, page: 1 })}
            />
          </div>
          <Table
            className={styles.settingsListTable}
            columns={COLUMNS}
            data={data?.items || []}
            keyExtractor={(row) => `${row.mac_address} ${row.device_name} ${row.interface}`}
            renderCell={renderCell}
            isLoading={!data && !hasFailed}
            emptyTitle={hasFailed ? 'The MAC addresses could not be loaded' : 'No MAC addresses found'}
            emptyMessage={
              hasFailed ? 'Please open this page again.' :
              query.search.length ? 'Nothing matches your search.' : 'They appear here when devices are discovered.'
            }
          />
          <Pagination
            className={styles.settingsListPagination}
            currentPage={query.page}
            totalItems={data?.total || 0}
            pageSize={query.limit}
            onPageChange={(page) => setQuery({ ...query, page })}
            onPageSizeChange={(limit) => setQuery({ ...query, limit, page: 1 })}
          />
        </div>
      </div>
    </div>
  );
};

export default MACAddressList;
