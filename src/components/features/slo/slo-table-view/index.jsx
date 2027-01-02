'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import { useSlo } from '@/hooks/slo';
import { PAGE_SIZE_OPTIONS, STATUS_LABEL, STATUS_VARIANT, formatPercent } from '@/utils/constants/service-level';
import { SLO_TABLE_COLUMNS, SLO_TYPE_ICON } from '@/utils/constants/slo';
import styles from './styles.module.css';
import { SloTableSkeleton } from '@/components/ui/skeleton-loaders/slo-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

export const SloTableView = () => {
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

  const handleRowClick = (slo) => {
    router.push(`/slo/${slo.id}`);
  };

  const renderCell = (slo, column) => {
    switch (column.key) {
      case 'definition':
        return (
          <div className={styles.rowIdentity}>
            <div className={styles.rowIcon}>
              <Icon icon={SLO_TYPE_ICON[slo.sloType]} width={16} />
            </div>
            <div className={styles.rowInfo}>
              <span className={styles.rowName}>{slo.name}</span>
              <span className={styles.rowSub}>
                <Icon icon="ph:clock-bold" width={10} /> {slo.frequency} · {slo.monitorCount} {slo.monitorCount === 1 ? 'device' : 'devices'}
              </span>
            </div>
          </div>
        );
      case 'status':
        return (
          <Badge variant={STATUS_VARIANT[slo.status]}>
            {STATUS_LABEL[slo.status]}
          </Badge>
        );
      case 'objective':
        return (
          <div className={styles.metricSlot}>
            <span className={styles.metricValue}>{formatPercent(slo.target)}</span>
            <span className={styles.metricLabel}>Target</span>
          </div>
        );
      case 'actual':
        return (
          <div className={styles.metricSlot}>
            <span className={styles.metricValue}>{formatPercent(slo.achieved)}</span>
            <span className={styles.metricLabel}>Achieved</span>
          </div>
        );
      case 'errorBudget':
        return (
          <div className={styles.metricSlot}>
            <span
              className={`${styles.metricValue} ${slo.errorBudgetLeft < 0
                  ? styles.metricValueNegative
                  : styles.metricValuePositive
                }`}
            >
              {formatPercent(slo.errorBudgetLeft)}
            </span>
            <span className={styles.metricLabel}>
              {slo.errorBudgetTime ? `${slo.errorBudgetTime} per device` : 'Not measured'}
            </span>
          </div>
        );
      case 'actions':
        return (
          <Button variant="ghost" size="icon" className={styles.actionBtnRow} aria-label="View details">
            <Icon icon="ph:caret-right-bold" />
          </Button>
        );
      default:
        return null;
    }
  };

  if (isFirstLoad) {
    return <div className={styles.listContainer}><SloTableSkeleton /></div>;
  }

  if (errorMessage || pageSlos.length === 0) {
    return (
      <div className={styles.listContainer} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%', minHeight: '400px', padding: 'var(--padding-xl)' }}>
        <NoDataFound
          title={errorMessage ? 'SLOs Unavailable' : 'No SLOs Found'}
          description={errorMessage || "No SLO matches the filters."}
          icon="mdi:target-variant"
        />
      </div>
    );
  }

  return (
    <div className={styles.listContainer}>
      <div className={styles.tableWrapper}>
        <Table
          columns={SLO_TABLE_COLUMNS}
          data={pageSlos}
          keyExtractor={(row) => row.id}
          renderCell={renderCell}
          onRowClick={handleRowClick}
          className={styles.table}
        />
      </div>
      <Pagination
        className={styles.pagination}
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
