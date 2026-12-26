'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/reports/detail/shared/styles.module.css';
import { useReportsDetail } from '@/hooks/reports-detail';

export const ReportDetailHeader = () => {
  const router = useRouter();
  const { report, loading, loadReport, isDownloading, handleDownload } = useReportsDetail();

  return (
    <div className={sharedStyles.header}>
      <div className={sharedStyles.headerLeft}>
        <Button
          variant="ghost"
          size="icon"
          className={sharedStyles.backBtn}
          onClick={() => router.push('/reports')}
          title="Back to Reports"
        >
          <Icon icon="mdi:chevron-left" width={20} />
        </Button>
        <div className={sharedStyles.titleSection}>
          <h1 className={sharedStyles.title}>{report?.title || 'Report'}</h1>
          <span className={sharedStyles.subtitle}>Report Details & Data</span>
        </div>
      </div>
      <div className={sharedStyles.headerRight}>
        <Button
          variant="ghost"
          size="icon"
          className={sharedStyles.actionBtn}
          title="Refresh"
          onClick={loadReport}
          disabled={loading}
        >
          <Icon icon="mdi:refresh" width={18} />
        </Button>
        {report && (
          <Button
            variant="ghost"
            size="icon"
            className={sharedStyles.actionBtn}
            title="Download as CSV"
            onClick={handleDownload}
            disabled={isDownloading || loading}
          >
            <Icon icon={isDownloading ? 'mdi:loading' : 'mdi:download'} width={18} />
          </Button>
        )}
      </div>
    </div>
  );
};
