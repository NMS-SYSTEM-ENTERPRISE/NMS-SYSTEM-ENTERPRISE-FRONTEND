'use client';

import { useCallback } from 'react';
import { NoDataFound } from '@/components/ui/no-data-found';
import { Pagination } from '@/components/ui/pagination';
import { AlertsListSkeleton } from '@/components/ui/skeleton-loaders/alerts-skeleton';
import { useAlerts } from '@/hooks/alerts';
import { ALERT_CATEGORIES } from '@/utils/constants/alerts';
import sharedStyles from './styles.module.css';

/** The frame of the alert lists: loading, empty and failed states, header, rows and pages. */
export const AlertsTable = ({ total, header, children }) => {
  const { activeTab, filters, list, hasFailed, currentPage, setCurrentPage, itemsPerPage, setItemsPerPage,
    listKey, listScroll } = useAlerts();

  const restoreScroll = useCallback((body) => {
    if (body && listScroll.current.key === listKey) body.scrollTop = listScroll.current.top;
  }, [listKey, listScroll]);

  if (!list && !hasFailed) return <AlertsListSkeleton />;

  if (!total) {
    const isFiltered = filters.search || filters.severity || filters.status !== 'active';
    const description = isFiltered
      ? 'No alert matches the filters.'
      : ALERT_CATEGORIES.find((tab) => tab.id === activeTab).empty;
    return (
      <div className={sharedStyles.emptyState}>
        {hasFailed ? (
          <NoDataFound title="Alerts Not Loaded" description="The server did not answer. The screen tries again by itself."
            icon="mdi:database-off-outline" />
        ) : (
          <NoDataFound title="No Alerts" description={description} icon="mdi:bell-off-outline" />
        )}
      </div>
    );
  }

  return (
    <div className={sharedStyles.tableContainer}>
      {header}
      <div className={sharedStyles.tableBody} ref={restoreScroll}
        onScroll={(e) => { listScroll.current = { key: listKey, top: e.currentTarget.scrollTop }; }}>
        {children}
      </div>
      <Pagination
        className={sharedStyles.pagination_wrapper}
        currentPage={currentPage}
        totalItems={total}
        pageSize={itemsPerPage}
        onPageChange={setCurrentPage}
        onPageSizeChange={setItemsPerPage}
        pageSizeOptions={[50, 100]}
      />
    </div>
  );
};
