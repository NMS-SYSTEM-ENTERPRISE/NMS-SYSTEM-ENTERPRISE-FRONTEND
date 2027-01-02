'use client';

import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { getPriorityClass, getStatusClass } from '@/components/features/ticketing/shared/badges';
import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import { useTicketing } from '@/hooks/ticketing';
import { Pagination } from '@/components/ui/pagination';
import { UNASSIGNED } from '@/utils/constants/ticketing';

const getDeviceColor = (deviceName) => {
  if (!deviceName) return { bg: 'rgba(255, 255, 255, 0.05)', text: '#9ca3af' };
  const firstLetter = deviceName.charAt(0).toUpperCase();
  if (firstLetter < 'H') return { bg: 'rgba(245, 158, 11, 0.1)', text: '#f59e0b' }; // Amber
  if (firstLetter < 'P') return { bg: 'rgba(59, 130, 246, 0.1)', text: '#3b82f6' }; // Blue
  return { bg: 'rgba(16, 185, 129, 0.1)', text: '#10b981' }; // Green
};

export const TicketingRequestsTable = () => {
  const {
    totalTickets,
    tickets,
    isLoading,
    loadError,
    handleOpenSidebar,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage
  } = useTicketing();

  return (
    <div className={sharedStyles.requestsContainer}>
      {/* Fixed Header */}
      <div className={sharedStyles.tableHeaderRow}>
        <span>ID</span>
        <span>Device Name</span>
        <span>IP Address</span>
        <span>Subject</span>
        <span>Assignee</span>
        <span>Status</span>
        <span>Priority</span>
        <span>Created</span>
      </div>

      {/* Scrollable Body */}
      <div className={sharedStyles.tableBody}>
        {tickets.map((request) => (
          <div
            key={request.id}
            className={sharedStyles.tableRow}
            onClick={() => handleOpenSidebar('details', request)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleOpenSidebar('details', request);
              }
            }}
            role="button"
            tabIndex={0}
          >
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.ticketId}>{request.ref}</span>
            </div>
            <div className={sharedStyles.cellItem}>
              <div className={sharedStyles.deviceCell}>
                <div
                  className={sharedStyles.deviceAvatar}
                  style={{
                    backgroundColor: getDeviceColor(request.deviceName).bg,
                    color: getDeviceColor(request.deviceName).text
                  }}
                >
                  {request.deviceName ? request.deviceName.substring(0, 2).toUpperCase() : '-'}
                </div>
                <span className={sharedStyles.identityNameRow}>{request.deviceName || 'No device'}</span>
              </div>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.ipText}>{request.deviceIp || '-'}</span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.subjectLink}>{request.subject}</span>
            </div>
            <div className={sharedStyles.cellItem}>
              <div className={sharedStyles.userCell}>
                {request.assignee !== UNASSIGNED ? (
                  <>
                    <div className={sharedStyles.userAvatar}>
                      {request.assignee.charAt(0).toUpperCase()}
                    </div>
                    {request.assignee}
                  </>
                ) : (
                  <div className={clsx(sharedStyles.userAvatar, sharedStyles.unassignedAvatar)} title="Unassigned">
                    <Icon icon="mdi:account-off-outline" width={12} />
                  </div>
                )}
              </div>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={clsx(sharedStyles.statusBadge, getStatusClass(request.status))}>
                {request.status}
              </span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={clsx(sharedStyles.statusBadge, getPriorityClass(request.priority))}>
                {request.priority}
              </span>
            </div>
            <div className={sharedStyles.cellItem}>
              <span className={sharedStyles.createdDate}>{request.created}</span>
            </div>
          </div>
        ))}
        {tickets.length === 0 && isLoading && <div className={sharedStyles.emptyState}>Loading the tickets…</div>}
        {tickets.length === 0 && !isLoading && (
          <div className={sharedStyles.emptyState}>
            {loadError ? `Tickets could not be loaded: ${loadError}` : 'No tickets found matching your criteria.'}
          </div>
        )}
      </div>

      {totalTickets > 0 && (
        <Pagination
          className={sharedStyles.pagination_wrapper}
          currentPage={currentPage}
          totalItems={totalTickets}
          pageSize={itemsPerPage}
          onPageChange={setCurrentPage}
          onPageSizeChange={setItemsPerPage}
          pageSizeOptions={[50, 100]}
        />
      )}
    </div>
  );
};
