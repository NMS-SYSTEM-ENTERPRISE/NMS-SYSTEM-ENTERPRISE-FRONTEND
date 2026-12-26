'use client';

import { Icon } from '@iconify/react';
import clsx from 'clsx';
import sharedStyles from '@/components/features/audit/shared/styles.module.css';
import { useAudit } from '@/hooks/audit';
import { NoDataFound } from '@/components/ui/no-data-found';
import { Pagination } from '@/components/ui/pagination';

export const AuditEventsTable = () => {
  const {
    auditEvents: paginatedEvents,
    totalEvents,
    error,
    hasDateRange,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    handleOpenActionSidebar
  } = useAudit();

  return (
    <div className={sharedStyles.requestsContainer}>
      <div className={sharedStyles.tableHeaderRow}>
        <span>TIMESTAMP</span>
        <span>MODULE</span>
        <span>OPERATION</span>
        <span>USER</span>
        <span>REMOTE IP</span>
        <span>MESSAGE</span>
        <span>STATUS</span>
        <span />
      </div>

      <div className={sharedStyles.tableBody}>
        {paginatedEvents.map((event) => (
          <div
            key={event.id}
            className={sharedStyles.tableRow}
            onClick={() => handleOpenActionSidebar('details', event)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleOpenActionSidebar('details', event);
              }
            }}
            role="button"
            tabIndex={0}
          >
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.timeCell}>{event.timestamp}</span>
            </div>
            <div className={sharedStyles.cellItem}>
              <div className={sharedStyles.moduleCell}>
                <div
                  className={sharedStyles.moduleAvatar}
                  data-op={event.operationType?.toLowerCase() || 'default'}
                >
                  {event.module?.substring(0, 2).toUpperCase() || 'NA'}
                </div>
                <span>{event.module}</span>
              </div>
            </div>
            <div className={sharedStyles.cellItem}>
              <span
                className={sharedStyles.opBadge}
                data-op={event.operationType?.toLowerCase() || 'default'}
              >
                {event.operationType}
              </span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.userCell}>{event.user}</span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.ipCell}>{event.remoteIp}</span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.msgCell} title={event.message}>
                {event.message}
              </span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span
                className={sharedStyles.statusBadge}
                data-status={event.status.toLowerCase()}
                title={event.statusText}
              >
                {event.status.toLowerCase() === 'success' ? (
                  <Icon icon="mdi:check-circle" width={18} height={18} />
                ) : (
                  <Icon icon="mdi:close-circle" width={18} height={18} />
                )}
              </span>
            </div>
            <div className={sharedStyles.cellItemAction}>
              <Icon icon="mdi:open-in-new" width={16} className={sharedStyles.actionIconRow} />
            </div>
          </div>
        ))}
        {paginatedEvents.length === 0 && (
          <div className={sharedStyles.emptyState}>
            <NoDataFound
              title={error || 'No Events Found'}
              description={error ? 'Please try again with the refresh button.' : `No events match your current filters or search${hasDateRange ? ' in the selected period' : ''}.`}
              icon="mdi:text-box-search-outline"
            />
          </div>
        )}
      </div>

      {totalEvents > 0 && (
        <Pagination
          className={sharedStyles.pagination_wrapper}
          currentPage={currentPage}
          totalItems={totalEvents}
          pageSize={itemsPerPage}
          onPageChange={setCurrentPage}
          onPageSizeChange={setItemsPerPage}
          pageSizeOptions={[50, 100]}
        />
      )}
    </div>
  );
};
