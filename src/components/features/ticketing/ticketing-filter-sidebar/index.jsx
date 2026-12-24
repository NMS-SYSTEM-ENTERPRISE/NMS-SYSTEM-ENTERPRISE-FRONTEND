'use client';

import { useMemo } from 'react';
import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { useTicketing } from '@/hooks/ticketing';
import { TICKETING_FILTER_SIDEBAR_CONFIG, UNASSIGNED } from '@/utils/constants/ticketing';

export const TicketingFilterSidebar = () => {
  const {
    showFilterSidebar,
    setShowFilterSidebar,
    filters,
    handleFilterChange,
    handleResetFilters,
    assignees,
  } = useTicketing();

  const config = useMemo(
    () => TICKETING_FILTER_SIDEBAR_CONFIG.map((filter) => (filter.key === 'assignee'
      ? { ...filter, options: [UNASSIGNED, ...assignees].map((name) => ({ value: name, label: name })) }
      : filter)),
    [assignees]
  );

  return (
    <FilterSidebar
      isOpen={showFilterSidebar}
      onClose={() => setShowFilterSidebar(false)}
      title="Ticket Filters"
      filters={config}
      filterValues={filters}
      onFilterChange={handleFilterChange}
      onReset={handleResetFilters}
    />
  );
};
