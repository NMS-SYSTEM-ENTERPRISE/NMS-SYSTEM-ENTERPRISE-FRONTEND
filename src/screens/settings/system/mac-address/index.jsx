'use client';

import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { useToast } from '@/hooks/useToast';
import { getMacAddressesApi } from '@/networking/settings/system/system-apis';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const COLUMNS = [
  { key: 'mac_address', label: 'MAC Address' },
  { key: 'device_name', label: 'Device' },
  { key: 'device_type', label: 'Type' },
  { key: 'ip_address', label: 'IP Address' },
  { key: 'interface', label: 'Interface' },
  { key: 'connected_to', label: 'Connected To' },
];

const MACAddressList = () => {
  const [query, setQuery] = useState({ search: [], page: 1, limit: 50 });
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

  return (
    <div className={styles.mainContent}>
      <div className={styles.contentArea}>
        <div className={styles.contentHeader}>
          <SearchInput
            tags={query.search}
            onTagsChange={(search) => setQuery({ ...query, search, page: 1 })}
            placeholder="Search MAC address, device, IP address or switch..."
          />
        </div>
        <div className={styles.listPageBody}>
          <Table
            className={styles.settingsListTable}
            columns={COLUMNS}
            data={data?.items || []}
            keyExtractor={(row) => `${row.mac_address} ${row.device_name} ${row.interface}`}
            renderCell={(row, { key }) => row[key] || '–'}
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
