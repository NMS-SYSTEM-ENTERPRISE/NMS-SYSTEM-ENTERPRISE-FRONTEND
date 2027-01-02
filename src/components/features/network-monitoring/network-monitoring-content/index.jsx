'use client';
import clsx from 'clsx';

import CategoryFilterSidebar from '@/components/features/network-monitoring/CategoryFilterSidebar';
import { DetailsView } from '@/components/features/network-monitoring/DetailsView';
import LeftSidebar from '@/components/features/network-monitoring/LeftSidebar';
import { NetworkMonitoringHeader } from '@/components/features/network-monitoring/network-monitoring-header';
import sharedStyles from '@/components/features/network-monitoring/styles.module.css';
import { useNetworkMonitoring } from '@/hooks/network-monitoring';
import { NetworkMonitoringSkeleton } from '@/components/ui/skeleton-loaders/network-monitoring-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

export const NetworkMonitoringContent = () => {
  const {
    activeCategory,
    setActiveCategory,
    activeGroup,
    setActiveGroup,
    availableGroups,
    isCollapsed,
    setIsCollapsed,
    showFilterSidebar,
    currentConfig,
    filteredData,
    isLoading,
    loadError,
    getProgressBarColor,
    filters,
    setFilters,
    metadata,
    handleCloseFilterSidebar,
    groupCounts,
    searchQuery,
    setSearchQuery,
  } = useNetworkMonitoring();

  const hasData = filteredData && filteredData.length > 0;

  // Only show the massive "No Telemetry Data Found" if they haven't applied any filters
  const hasActiveFilters = Object.keys(filters || {}).length > 0 || !!activeGroup || !!searchQuery;

  return (
    <div className={sharedStyles.networkMonitoring}>
      <LeftSidebar
        activeCategory={activeCategory}
        setActiveCategory={setActiveCategory}
        activeGroup={activeGroup}
        setActiveGroup={setActiveGroup}
        availableGroups={availableGroups}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        showFilterSidebar={showFilterSidebar}
        filteredData={filteredData}
        setFilters={setFilters}
        setSearchQuery={setSearchQuery}
        groupCounts={groupCounts}
      />

      <div className={sharedStyles.mainContentWrapper}>
        <NetworkMonitoringHeader />

        <div className={clsx(sharedStyles.contentArea, sharedStyles.contentAreaNoPadding)}>
          {isLoading ? (
            <NetworkMonitoringSkeleton />
          ) : !hasData && loadError ? (
            <NoDataFound title="Devices could not be loaded" description={loadError} icon="mdi:alert-circle-outline" />
          ) : !hasData && !hasActiveFilters ? (
            <NoDataFound
              title="No Telemetry Data Found"
              description={`There is currently no active telemetry or device data available for the '${activeCategory}' category.`}
              icon="lucide:activity"
            />
          ) : (
            <>
              {loadError && (
                <p role="alert" style={{ margin: 0, padding: '8px 16px', fontSize: '12px', color: 'var(--color-danger)' }}>
                  The list could not be refreshed. The last data is shown.
                </p>
              )}
              <DetailsView
                category={activeCategory}
                config={currentConfig}
                data={filteredData}
                getProgressBarColor={getProgressBarColor}
                metadata={metadata}
                filters={filters}
                setFilters={setFilters}
              />
            </>
          )}
        </div>
      </div>

      <CategoryFilterSidebar
        isOpen={showFilterSidebar}
        onClose={handleCloseFilterSidebar}
        category={activeCategory}
        filters={filters}
        onFilterChange={setFilters}
      />
    </div>
  );
};
