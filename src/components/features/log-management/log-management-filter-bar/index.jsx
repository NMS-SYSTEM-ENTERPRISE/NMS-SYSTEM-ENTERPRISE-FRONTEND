'use client';

import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { SelectComponent } from '@/components/ui/select';
import { useLogManagement } from '@/hooks/log-management';
import { DEFAULT_LOG_FILTERS, SEVERITY_OPTIONS, getActiveLogFilters } from '@/utils/constants/log-management';
import { Icon } from '@iconify/react';

const VIEW_NAMES = { all: 'All Logs', system: 'System Logs', network: 'Network Logs' };

/** The severity filter of the list, the filters in use, and the way back: from filtered logs to all logs of the view, and from the list to the dashboard. */
export const LogManagementFilterBar = () => {
  const {
    activeView,
    layoutView,
    setLayoutView,
    filters,
    searchQuery,
    setSearchQuery,
    sources,
    handleFilterChange,
    handleResetFilters,
  } = useLogManagement();
  const active = getActiveLogFilters(filters, searchQuery, sources);
  const isList = layoutView === 'list';
  if (active.length === 0 && !isList) return null;

  const remove = (key) =>
    (key === 'search' ? setSearchQuery('') : handleFilterChange(key, DEFAULT_LOG_FILTERS[key]));

  return (
    <div className={sharedStyles.filterBar}>
      <button
        type="button"
        className={sharedStyles.backBtn}
        onClick={active.length ? handleResetFilters : () => setLayoutView('dashboard')}
      >
        <Icon icon="mdi:arrow-left" width={16} height={16} />
        {active.length ? `Back to ${VIEW_NAMES[activeView]}` : 'Back to Dashboard'}
      </button>
      {isList && (
        <SelectComponent
          className={sharedStyles.severitySelect}
          value={filters.severity}
          onChange={(e) => handleFilterChange('severity', e.target.value)}
          options={SEVERITY_OPTIONS}
          placeholder="All severities"
          isSearchable={false}
          compact
          aria-label="Severity"
        />
      )}
      {active.filter(({ key }) => !isList || key !== 'severity').map(({ key, label }) => (
        <span key={key} className={sharedStyles.filterChip}>
          {label}
          <button type="button" onClick={() => remove(key)} title={`Remove ${label}`}>
            <Icon icon="mdi:close" width={14} height={14} />
          </button>
        </span>
      ))}
    </div>
  );
};
