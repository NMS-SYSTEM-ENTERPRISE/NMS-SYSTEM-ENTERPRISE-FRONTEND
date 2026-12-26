'use client';

import { LogManagementDistribution } from '@/components/features/log-management/log-management-distribution';
import { LogManagementEventDetail } from '@/components/features/log-management/log-management-event-detail';
import { LogManagementEventsTable } from '@/components/features/log-management/log-management-events-table';
import { LogManagementFilterBar } from '@/components/features/log-management/log-management-filter-bar';
import { LogManagementFilterSidebar } from '@/components/features/log-management/log-management-filter-sidebar';
import { LogManagementHeader } from '@/components/features/log-management/log-management-header';
import { LogManagementSidebar } from '@/components/features/log-management/log-management-sidebar';
import { LogManagementStats } from '@/components/features/log-management/log-management-stats';
import { LogManagementTrends } from '@/components/features/log-management/log-management-trends';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { NoDataFound } from '@/components/ui/no-data-found';
import { LogManagementSkeleton } from '@/components/ui/skeleton-loaders/log-management-skeleton';
import { useLogManagement } from '@/hooks/log-management';
import { hasLogFilters } from '@/utils/constants/log-management';

const EMPTY_VIEWS = {
  all: {
    title: 'No Logs Today',
    icon: 'mdi:database-search',
    description: 'No device or server has sent a log today. Choose a longer time range in the filters to see older ones.',
  },
  network: {
    title: 'No Network Logs Today',
    icon: 'mdi:router-network',
    description: 'No network device has sent a log today. Devices send them to this server with syslog, UDP port 514.',
  },
  system: {
    title: 'No System Logs Today',
    icon: 'mdi:server',
    description: 'The logs of the NMS server itself appear here on their own. Other servers send theirs to this server with syslog, UDP port 514.',
  },
};

const NO_MATCH = {
  title: 'No Logs Found',
  icon: 'mdi:database-search',
  description: 'No logs match your search or filters.',
};

const EMPTY_PERIOD = {
  title: 'No Logs Found',
  icon: 'mdi:database-search',
  description: 'No logs in the selected period match the view, your search and your filters.',
};

const FAILED = {
  title: 'Logs Not Loaded',
  icon: 'mdi:alert-circle',
  description: 'The server did not answer. Please try again with the refresh button.',
};

export const LogManagementContent = () => {
  const { isLoading, hasFailed, activeView, layoutView, events, filters, hasDateRange, searchQuery } = useLogManagement();

  const renderContent = () => {
    if (isLoading) return <LogManagementSkeleton />;
    if (events.length === 0) {
      const isFiltered = searchQuery.trim() || hasLogFilters(filters);
      let empty = isFiltered ? NO_MATCH : EMPTY_VIEWS[activeView];
      if (hasDateRange) empty = EMPTY_PERIOD;
      if (hasFailed) empty = FAILED;
      return <div className={sharedStyles.emptyState}><NoDataFound {...empty} /></div>;
    }
    if (layoutView === 'list') return <LogManagementEventsTable />;
    return (
      <div className={sharedStyles.dashboard}>
        <LogManagementStats />
        <LogManagementTrends />
        <LogManagementDistribution />
      </div>
    );
  };

  return (
    <div className={sharedStyles.logManagement}>
      <LogManagementSidebar />
      <div className={sharedStyles.mainContentWrapper}>
        <LogManagementHeader />
        <LogManagementFilterBar />
        <div className={sharedStyles.contentArea}>{renderContent()}</div>
      </div>
      <LogManagementEventDetail />
      <LogManagementFilterSidebar />
    </div>
  );
};
