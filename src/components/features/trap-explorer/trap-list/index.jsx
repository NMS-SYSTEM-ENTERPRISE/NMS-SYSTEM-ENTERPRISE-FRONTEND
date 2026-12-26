'use client';

import { Pagination } from '@/components/ui/pagination';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { TrapListRow } from './trap-list-row';
import styles from './styles.module.css';
import { TrapListSkeleton } from '@/components/ui/skeleton-loaders/trap-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

export const TrapList = () => {
  const {
    trapList,
    hasDateRange,
    filters,
    searchQuery,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    changePageSize,
    expandedTrapIds,
    toggleTrapExpanded,
    setSelectedTrapForHistory,
    handleAcknowledge,
  } = useTrapExplorer();

  if (trapList.isLoading) {
    return <TrapListSkeleton />;
  }

  if (trapList.items.length === 0) {
    const isFiltered = searchQuery || Object.values(filters).some(Boolean);
    let message = { title: 'No Traps Received', description: 'Traps appear here as soon as a device sends one to this server.' };
    if (hasDateRange) message = { title: 'No Traps Received', description: 'No traps were received in the selected period.' };
    if (isFiltered) {
      message = {
        title: 'No Traps Found',
        description: `No SNMP traps ${hasDateRange ? 'in the selected period ' : ''}match your current filters or search query.`,
      };
    }
    if (trapList.hasFailed) {
      message = { title: 'Traps Not Available', description: 'The traps could not be loaded. Use the refresh button to try again.' };
    }
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <NoDataFound {...message} icon="mdi:inbox-remove-outline" />
      </div>
    );
  }

  return (
    /* listContainer is flex-column: listBody (scrolls, header sticks to its top) → pagination (fixed) */
    <div className={styles.listContainer}>
      <div className={styles.listBody}>
        {/* Column headers — inside the scrolling area, so they keep the width of the rows */}
        <div className={styles.tableHeaderRow}>
          <span>Trap</span>
          <span>Source Node</span>
          <span>Count</span>
          <span>Timestamp</span>
          <span>Status</span>
          <span />
        </div>

        {trapList.items.map((trap) => (
          <TrapListRow
            key={trap.id}
            trap={trap}
            isExpanded={expandedTrapIds.has(trap.id)}
            onToggle={() => toggleTrapExpanded(trap.id)}
            onViewHistory={() => setSelectedTrapForHistory(trap)}
            onAcknowledge={() => handleAcknowledge(trap.id)}
          />
        ))}
      </div>

      {/* Pagination — pinned to bottom of the card */}
      <Pagination
        className={styles.pagination}
        currentPage={currentPage}
        totalItems={trapList.total}
        pageSize={itemsPerPage}
        onPageChange={setCurrentPage}
        onPageSizeChange={changePageSize}
        pageSizeOptions={[50, 100]}
      />
    </div>
  );
};
