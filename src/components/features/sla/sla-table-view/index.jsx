'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useSla } from '@/hooks/sla';
import { PAGE_SIZE_OPTIONS, STATUS_LABEL, STATUS_VARIANT, formatPercent, groupLabel } from '@/utils/constants/service-level';
import { SLA_TABLE_COLUMNS } from '@/utils/constants/sla';
import styles from './styles.module.css';
import { SloTableSkeleton } from '@/components/ui/skeleton-loaders/slo-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

const Metric = ({ value, tone, note }) => (
  <div className={styles.metricSlat}>
    <span className={clsx(styles.metricValue, tone && styles[`metricValue_${STATUS_VARIANT[tone]}`])}>{value}</span>
    {note && <span className={styles.metricNote}>{note}</span>}
  </div>
);

export const SlaTableView = () => {
  const { slas, report, query, setPage, setPageSize, isFirstLoad, errorMessage } = useSla();

  const renderCell = (sla, column) => {
    switch (column.key) {
      case 'device':
        return (
          <div className={styles.rowIdentity}>
            <div className={styles.rowIcon}>
              <Icon icon="mdi:server-network" width={16} />
            </div>
            <div className={styles.rowInfo}>
              <span className={styles.rowName}>
                {sla.hostname}
              </span>
              <span className={styles.rowSub}>
                {[sla.ip_address, sla.device_type, groupLabel(sla.group)].filter(Boolean).join(' • ')}
              </span>
            </div>
          </div>
        );
      case 'status':
        return <Badge variant={STATUS_VARIANT[sla.status]}>{STATUS_LABEL[sla.status]}</Badge>;
      case 'availability':
        return (
          <Metric
            value={formatPercent(sla.availability)}
            tone={sla.status}
            note={sla.not_measured && `No data (not monitored):\n${sla.not_measured}`}
          />
        );
      case 'target':
        return <Metric value={formatPercent(sla.availability_target)} note={sla.has_own_target && 'Policy'} />;
      case 'online':
        return <Metric value={sla.online_time} />;
      case 'offline':
        return <Metric value={sla.offline_time} />;
      case 'outage':
        return (
          <Metric value={sla.longest_outage} note={sla.resolution_hours && `Limit: ${sla.resolution_hours}h`} />
        );
      default:
        return null;
    }
  };

  if (isFirstLoad) {
    return <div className={styles.listContainer}><SloTableSkeleton /></div>;
  }

  if (errorMessage || slas.length === 0) {
    return (
      <div className={styles.listContainer} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%', minHeight: '400px', padding: '0' }}>
        <NoDataFound
          title={errorMessage ? 'SLA Report Unavailable' : 'No Devices Found'}
          description={errorMessage || "No device matches the filters."}
          icon="mdi:target-variant"
        />
      </div>
    );
  }

  return (
    <div className={styles.listContainer}>
      <div className={styles.tableWrapper}>
        <Table
          columns={SLA_TABLE_COLUMNS}
          data={slas}
          keyExtractor={(row) => row.ip_address}
          renderCell={renderCell}
          className={styles.table}
        />
      </div>
      <Pagination
        className={styles.pagination}
        currentPage={query.page}
        totalItems={report.total_devices}
        pageSize={query.limit}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
      />
    </div>
  );
};
