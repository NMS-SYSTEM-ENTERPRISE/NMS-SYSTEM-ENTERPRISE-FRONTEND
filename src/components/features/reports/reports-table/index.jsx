'use client';

import { Pagination } from '@/components/ui/pagination';
import { NoDataFound } from '@/components/ui/no-data-found';
import { ReportsTableSkeleton } from '@/components/ui/skeleton-loaders/reports-skeleton';
import sharedStyles from '@/components/features/reports/shared/styles.module.css';
import { useReports } from '@/hooks/reports';
import { FAVORITES } from '@/utils/constants/reports';
import { ReportsTableRow } from './reports-table-row';

const emptyText = (error, selectedCategory) => {
  if (error) return ['Reports Not Loaded', 'The server did not answer. Please try again.'];
  if (selectedCategory === FAVORITES)
    return ['No Favorites', 'Click the star of a report to find it here.'];
  return ['No Reports Found', 'No reports match your selection.'];
};

export const ReportsTable = () => {
  const {
    reports,
    totalReports,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    loading,
    error,
    selectedCategory,
  } = useReports();

  if (loading) {
    return (
      <div className={sharedStyles.tableContainer}>
        <ReportsTableSkeleton />
      </div>
    );
  }

  if (error || reports.length === 0) {
    const [title, description] = emptyText(error, selectedCategory);
    return (
      <div className={sharedStyles.emptyContainer}>
        <NoDataFound title={title} description={description} icon="mdi:file-document-remove-outline" />
      </div>
    );
  }

  return (
    <div className={sharedStyles.tableContainer}>
      <div className={sharedStyles.table}>
        <div className={sharedStyles.tableHeaderRow}>
          <span />
          <span>NAME</span>
          <span>DESCRIPTION</span>
          <span>CATEGORY</span>
          <span>REPORT TYPE</span>
          <span>DOWNLOAD</span>
          <span />
        </div>

        <div className={sharedStyles.tableBody}>
          {reports.map((report) => (
            <ReportsTableRow key={report.id} report={report} />
          ))}
        </div>

        <div className={sharedStyles.pagination}>
          <Pagination
            className={sharedStyles.paginationComponent}
            currentPage={currentPage}
            totalItems={totalReports}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>
    </div>
  );
};
