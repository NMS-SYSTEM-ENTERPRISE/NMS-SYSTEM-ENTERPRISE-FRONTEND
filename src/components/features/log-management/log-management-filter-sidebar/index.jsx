'use client';

import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { useLogManagement } from '@/hooks/log-management';
import { getLogFilterFields } from '@/utils/constants/log-management';

export const LogManagementFilterSidebar = () => {
  const {
    showFilterSidebar,
    setShowFilterSidebar,
    filters,
    sources,
    handleFilterChange,
    handleResetFilters,
  } = useLogManagement();

  return (
    <FilterSidebar
      isOpen={showFilterSidebar}
      onClose={() => setShowFilterSidebar(false)}
      title="Log Search Filters"
      filters={getLogFilterFields(filters, sources)}
      filterValues={filters}
      onFilterChange={handleFilterChange}
      onReset={handleResetFilters}
    />
  );
};
