'use client';

import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { useRouter } from 'next/navigation';
import { useSlo } from '@/hooks/slo';
import { PAGE_SIZE_OPTIONS, STATUS_LABEL, STATUS_VARIANT, formatPercent } from '@/utils/constants/service-level';
import styles from './styles.module.css';
import { SloGridSkeleton } from '@/components/ui/skeleton-loaders/slo-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

const STATUS_CLASS = { Ok: 'metricValueAchieved', Warning: 'metricValueWarning', Breached: 'metricValueViolation' };

export const SloGridView = () => {
  const router = useRouter();
  const {
    pageSlos,
    filteredSlos,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    isFirstLoad,
    errorMessage,
  } = useSlo();

  const handleCardClick = (slo) => {
    router.push(`/slo/${slo.id}`);
  };

  if (isFirstLoad) {
    return <SloGridSkeleton />;
  }

  if (errorMessage || pageSlos.length === 0) {
    return (
      <div className={styles.gridWrapper} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%', minHeight: '400px', padding: 'var(--padding-xl)' }}>
        <NoDataFound 
          title={errorMessage ? 'SLOs Unavailable' : 'No SLOs Found'} 
          description={errorMessage || "No SLO matches the filters."}
          icon="mdi:target-variant"
        />
      </div>
    );
  }

  return (
    <div className={styles.gridWrapper}>
      <div className={styles.gridContainer}>
        {pageSlos.map((slo) => (
          <div
            key={slo.id}
            className={styles.gridCard}
            onClick={() => handleCardClick(slo)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && handleCardClick(slo)}
          >
            <div className={styles.cardHeader}>
              <span className={styles.cardName}>{slo.name}</span>
              <Badge variant={STATUS_VARIANT[slo.status]}>
                {STATUS_LABEL[slo.status]}
              </Badge>
            </div>
            <div className={styles.cardMeta}>
              <div className={styles.cardMetaItem}>
                <span className={styles.cardMetaLabel}>Category</span>
                <span className={styles.cardMetaValue}>{slo.sloType}</span>
              </div>
              <div className={styles.cardMetaItem}>
                <span className={styles.cardMetaLabel}>Period</span>
                <span className={styles.frequencyBadge}>{slo.frequency}</span>
              </div>
            </div>
            <div className={styles.cardMetrics}>
              <div className={styles.metric}>
                <div className={styles.metricLabel}>Target</div>
                <div className={`${styles.metricValueGrid} ${styles.metricValueTarget}`}>
                  {formatPercent(slo.target)}
                </div>
              </div>
              <div className={styles.metric}>
                <div className={styles.metricLabel}>Achieved</div>
                <div className={`${styles.metricValueGrid} ${styles[STATUS_CLASS[slo.status]] || ''}`}>
                  {formatPercent(slo.achieved)}
                </div>
              </div>
              <div className={styles.metric}>
                <div className={styles.metricLabel}>Violation</div>
                <div className={`${styles.metricValueGrid} ${slo.violation > 0 ? styles.metricValueViolation : ''}`}>
                  {formatPercent(slo.violation)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Pagination
        currentPage={currentPage}
        totalItems={filteredSlos.length}
        pageSize={itemsPerPage}
        onPageChange={setCurrentPage}
        onPageSizeChange={setItemsPerPage}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
      />
    </div>
  );
};
