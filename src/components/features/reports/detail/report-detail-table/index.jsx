'use client';

import { NoDataFound } from '@/components/ui/no-data-found';
import { Pagination } from '@/components/ui/pagination';
import sharedStyles from '@/components/features/reports/detail/shared/styles.module.css';
import { useReportsDetail } from '@/hooks/reports-detail';

const CELL_STYLES = { name: 'nameCell', ip: 'ipCell' };
const LONG_TEXT = 40;

const cellStyle = (key, value) =>
  sharedStyles[CELL_STYLES[key] || (String(value ?? '').length > LONG_TEXT ? 'longCell' : '')];

/** The columns come with the report: every report type has its own. */
export const ReportDetailTable = () => {
  const { report, filteredData, searchQuery, currentPage, setCurrentPage, pageSize, setPageSize } =
    useReportsDetail();

  if (filteredData.length === 0) {
    return (
      <div className={sharedStyles.emptyContainer}>
        <NoDataFound
          title="Nothing to Show"
          description={searchQuery ? 'No row matches your search.' : 'There is nothing to report for this period.'}
          icon="mdi:file-document-remove-outline"
        />
      </div>
    );
  }

  return (
    <>
      <div className={sharedStyles.tableContainer}>
        <table className={sharedStyles.table}>
          <thead>
            <tr>
              {report.columns.map(({ key, label }) => (
                <th key={key}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredData.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((row) => (
              <tr key={row.id} className={row.highlight ? sharedStyles.highlightRow : ''}>
                {report.columns.map(({ key }) => (
                  <td key={key} className={cellStyle(key, row[key])}>
                    {row[key] ?? '–'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={sharedStyles.pagination}>
        <Pagination
          className={sharedStyles.paginationComponent}
          currentPage={currentPage}
          totalItems={filteredData.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </>
  );
};
