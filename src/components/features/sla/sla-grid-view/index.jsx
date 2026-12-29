'use client';

import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { useSla } from '@/hooks/sla';
import styles from './styles.module.css';
import { SloGridSkeleton } from '@/components/ui/skeleton-loaders/slo-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';
import { PAGE_SIZE_OPTIONS, STATUS_LABEL, STATUS_VARIANT, formatPercent, groupLabel } from '@/utils/constants/service-level';

const STATUS_CLASS = { Ok: 'metricValueAchieved', Warning: 'metricValueWarning', Breached: 'metricValueViolation' };

export const SlaGridView = () => {
  const { slas, report, query, setPage, setPageSize, isFirstLoad, errorMessage } = useSla();

  if (isFirstLoad) {
    return <SloGridSkeleton />;
  }

  if (errorMessage || slas.length === 0) {
    return (
      <div className={styles.gridWrapper} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%', minHeight: '400px', padding: '0' }}>
        <NoDataFound
          title={errorMessage ? 'SLA Report Unavailable' : 'No Devices Found'}
          description={errorMessage || "No device matches the filters."}
          icon="mdi:target-variant"
        />
      </div>
    );
  }

  return (
    <div className={styles.gridWrapper}>
      <div className={styles.gridContainer}>
        {slas.map((sla) => (
            <div
              key={sla.ip_address}
              className={styles.gridCard}
            >
              <div className={styles.cardHeader}>
                <span className={styles.cardName} title={sla.ip_address}>
                  {sla.hostname}
                </span>
                <Badge variant={STATUS_VARIANT[sla.status]}>
                  {STATUS_LABEL[sla.status]}
                </Badge>
              </div>
              <div className={styles.cardMeta}>
                <div className={styles.cardMetaItem}>
                  <span className={styles.cardMetaLabel}>Group</span>
                  <span className={styles.cardMetaValue}>{groupLabel(sla.group) || 'None'}</span>
                </div>
                <div className={styles.cardMetaItem}>
                  <span className={styles.cardMetaLabel}>Type</span>
                  <span className={styles.cardMetaValue}>{sla.device_type || 'None'}</span>
                </div>
              </div>
              <div className={styles.cardMetrics}>
                <div className={styles.metric}>
                  <div className={styles.metricLabel}>Availability</div>
                  <div className={`${styles.metricValueGrid} ${styles[STATUS_CLASS[sla.status]] || ''}`}>
                    {formatPercent(sla.availability)}
                  </div>
                </div>
                <div className={styles.metric}>
                  <div className={styles.metricLabel}>Target</div>
                  <div className={styles.metricValueGrid}>{formatPercent(sla.availability_target)}</div>
                </div>
                <div className={styles.metric}>
                  <div className={styles.metricLabel}>Total Downtime</div>
                  <div className={styles.metricValueGrid}>{sla.offline_time}</div>
                </div>
                <div className={styles.metric}>
                  <div className={styles.metricLabel}>Longest Single Outage</div>
                  <div className={styles.metricValueGrid}>{sla.longest_outage}</div>
                </div>
              </div>
            </div>
        ))}
      </div>
      <Pagination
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
