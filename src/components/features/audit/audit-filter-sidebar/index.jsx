'use client';

import { useMemo } from 'react';
import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { useAudit } from '@/hooks/audit';
import { AUDIT_FILTER_SIDEBAR_CONFIG, formatModuleName } from '@/utils/constants/audit';

export const AuditFilterSidebar = () => {
  const {
    showFilterSidebar,
    setShowFilterSidebar,
    filters,
    searchQuery,
    analyticsData,
    handleFilterChange,
    handleResetFilters,
  } = useAudit();

  const modules = analyticsData?.modules;
  const config = useMemo(
    () => AUDIT_FILTER_SIDEBAR_CONFIG.map((filter) => (filter.key === 'module'
      ? { ...filter, options: [{ value: '', label: 'All' }, ...(modules || []).map((name) => ({ value: name, label: formatModuleName(name) }))] }
      : filter)),
    [modules]
  );

  return (
    <FilterSidebar
      isOpen={showFilterSidebar}
      onClose={() => setShowFilterSidebar(false)}
      title="Activity Filters"
      filters={config}
      filterValues={{ ...filters, search: searchQuery }}
      onFilterChange={handleFilterChange}
      onReset={handleResetFilters}
    />
  );
};
