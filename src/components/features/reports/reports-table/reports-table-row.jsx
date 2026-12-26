'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/reports/shared/styles.module.css';
import { useReports } from '@/hooks/reports';
import { usePermissions } from '@/hooks/usePermissions';
import { ReportsRowDetails } from './reports-row-details';

export const ReportsTableRow = ({ report }) => {
  const router = useRouter();
  const { can } = usePermissions();
  const {
    expandedRows,
    toggleRow,
    activePopup,
    setActivePopup,
    toggleFavorite,
    downloading,
    handleDownload,
    setReportToDelete,
  } = useReports();

  const isExpanded = expandedRows.has(report.id);
  const isPopupOpen = activePopup === report.id;
  const openReport = () => router.push(`/reports/detail/${report.id}`);

  // The buttons lie on the row: a click on them must not open or close it
  const handleButtonClick = (action) => (e) => {
    e.stopPropagation();
    action();
  };
  const handleMenuClick = (action) =>
    handleButtonClick(() => {
      setActivePopup(null);
      action?.();
    });

  return (
    <div className={sharedStyles.accordionRow}>
      <div
        className={sharedStyles.rowMain}
        onClick={() => toggleRow(report.id)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            toggleRow(report.id);
          }
        }}
        role="button"
        tabIndex={0}
      >
        <Icon
          icon="mdi:chevron-down"
          width={20}
          className={`${sharedStyles.chevron} ${isExpanded ? sharedStyles.chevronExpanded : ''}`}
        />
        <div className={sharedStyles.nameCell}>
          <button
            type="button"
            className={`${sharedStyles.starBtn} ${report.favorite ? sharedStyles.starBtnActive : ''}`}
            onClick={handleButtonClick(() => toggleFavorite(report))}
            disabled={!can('reports', 'write')}
            title={report.favorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Icon icon={report.favorite ? 'mdi:star' : 'mdi:star-outline'} width={18} />
          </button>
          <button type="button" className={sharedStyles.reportName} onClick={handleButtonClick(openReport)}>
            {report.name}
          </button>
        </div>
        <span className={sharedStyles.descriptionCell}>{report.description}</span>
        <span>{report.category}</span>
        <span>{report.reportType}</span>
        <Button
          variant="ghost"
          size="icon"
          className={sharedStyles.downloadBtn}
          onClick={handleButtonClick(() => handleDownload(report))}
          disabled={downloading === report.id}
          title="Download as CSV"
        >
          <Icon icon={downloading === report.id ? 'mdi:loading' : 'mdi:download'} width={16} height={16} />
        </Button>
        <div className={sharedStyles.popupWrapper}>
          <Button
            variant="ghost"
            size="icon"
            className={sharedStyles.actionBtn}
            onClick={handleButtonClick(() => setActivePopup(isPopupOpen ? null : report.id))}
            title="Actions"
          >
            ⋮
          </Button>

          {isPopupOpen && (
            <>
              <div className={sharedStyles.popupBackdrop} onClick={handleMenuClick()} role="presentation" />
              <div className={sharedStyles.popupMenu}>
                <button type="button" className={sharedStyles.popupItem} onClick={handleMenuClick(openReport)}>
                  <Icon icon="mdi:eye" width={16} />
                  <span>View Report</span>
                </button>
                {report.reportType === 'Custom' && can('reports', 'delete') && (
                  <button
                    type="button"
                    className={sharedStyles.popupItem}
                    onClick={handleMenuClick(() => setReportToDelete(report))}
                  >
                    <Icon icon="mdi:trash-can-outline" width={16} />
                    <span>Delete Report</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {isExpanded && <ReportsRowDetails report={report} />}
    </div>
  );
};
