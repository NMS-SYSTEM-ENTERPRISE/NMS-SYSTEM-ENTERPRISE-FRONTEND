'use client';

import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { Pagination } from '@/components/ui/pagination';
import { useLogManagement } from '@/hooks/log-management';
import { LOG_PAGE_SIZES, formatLogTime, getSeverityStyle, getSourceNames } from '@/utils/constants/log-management';

const COLUMNS = ['Time', 'Severity', 'Source', 'Category', 'Message'];

/** One page of the logs, the newest first. */
export const LogManagementEventsTable = () => {
  const {
    events, summary, sources, setSelectedEvent, page, setPage, pageSize, changePageSize, isPageLoading,
  } = useLogManagement();
  const names = getSourceNames(sources);
  const boxRef = useRef(null);

  useEffect(() => {
    boxRef.current.scrollTop = 0;
  }, [page, pageSize]);

  return (
    <>
      <div ref={boxRef} className={clsx(sharedStyles.tableWrapper, isPageLoading && sharedStyles.tableLoading)}>
        <table className={sharedStyles.eventsTable}>
          <thead>
            <tr>
              {COLUMNS.map((column) => <th key={column}>{column}</th>)}
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr
                key={event.id}
                className={sharedStyles.eventRow}
                onClick={() => setSelectedEvent(event)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setSelectedEvent(event);
                }}
                tabIndex={0}
              >
                <td className={sharedStyles.timeCell}>{formatLogTime(event.timestamp)}</td>
                <td>
                  <span className={sharedStyles.severityBadge} style={getSeverityStyle(event.severity)}>
                    {event.severity}
                  </span>
                </td>
                <td className={sharedStyles.sourceCell}>
                  {names[event.source] && <span title={names[event.source]}>{names[event.source]}</span>}
                  <span className={sharedStyles.ipCell}>{event.source}</span>
                </td>
                <td>{event.category}</td>
                <td className={sharedStyles.msgCell} title={event.text}>{event.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        className={sharedStyles.pagination}
        currentPage={page}
        totalItems={summary.total_logs}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={changePageSize}
        pageSizeOptions={LOG_PAGE_SIZES}
      />
    </>
  );
};
