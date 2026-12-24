'use client';

import sharedStyles from '@/components/features/reports/detail/shared/styles.module.css';
import { ReportDetailHeader } from '@/components/features/reports/detail/report-detail-header';
import { ReportDetailMetadata } from '@/components/features/reports/detail/report-detail-metadata';
import { ReportDetailNotes } from '@/components/features/reports/detail/report-detail-notes';
import { ReportDetailTable } from '@/components/features/reports/detail/report-detail-table';
import { ReportDetailToolbar } from '@/components/features/reports/detail/report-detail-toolbar';
import { useReportsDetail } from '@/hooks/reports-detail';
import { ReportDetailSkeleton } from '@/components/ui/skeleton-loaders/reports-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

export const ReportDetailContent = () => {
  const { report, loading, error } = useReportsDetail();

  if (!report && loading) {
    return (
      <div className={sharedStyles.reportDetail}>
        <div className={sharedStyles.skeleton}>
          <ReportDetailSkeleton />
        </div>
      </div>
    );
  }

  if (!report) {
    const isMissing = error === 'missing';
    return (
      <div className={sharedStyles.reportDetail}>
        <ReportDetailHeader />
        <div className={sharedStyles.emptyContainer}>
          <NoDataFound
            title={isMissing ? 'Report Not Found' : 'Report Not Loaded'}
            description={
              isMissing
                ? 'This report does not exist or was deleted.'
                : 'The server did not answer. Please click Refresh to try again.'
            }
            icon="mdi:file-document-remove-outline"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={sharedStyles.reportDetail}>
      <ReportDetailHeader />
      <ReportDetailMetadata />
      <ReportDetailNotes />
      <ReportDetailToolbar />
      <ReportDetailTable />
    </div>
  );
};
