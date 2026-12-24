'use client';

import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import sharedStyles from '@/components/features/reports/shared/styles.module.css';
import { ReportsSidebar } from '@/components/features/reports/reports-sidebar';
import { ReportsTable } from '@/components/features/reports/reports-table';
import { ReportsToolbar } from '@/components/features/reports/reports-toolbar';
import { useReports } from '@/hooks/reports';

export const ReportsContent = () => {
  const { reportToDelete, setReportToDelete, confirmDelete } = useReports();

  return (
    <div className={sharedStyles.reports}>
      <div className={sharedStyles.contentWrapper}>
        <ReportsSidebar />
        <div className={sharedStyles.mainContent}>
          <ReportsToolbar />
          <ReportsTable />
        </div>
      </div>
      <DeleteConfirmationModal
        isOpen={!!reportToDelete}
        onClose={() => setReportToDelete(null)}
        onConfirm={confirmDelete}
        itemName={reportToDelete?.name}
        itemType="Report"
      />
    </div>
  );
};
