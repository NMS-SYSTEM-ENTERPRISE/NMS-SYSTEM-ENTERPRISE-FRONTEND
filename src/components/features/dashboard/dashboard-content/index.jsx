'use client';

import { InfrastructureAccordion } from '@/components/features/dashboard/infrastructure-accordion';
import sharedStyles from '@/components/features/dashboard/shared/styles.module.css';
import { NoDataFound } from '@/components/ui/no-data-found';
import { DashboardSkeleton } from '@/components/ui/skeleton-loaders/dashboard-skeleton';
import { useDashboard } from '@/hooks/dashboard';
import dynamic from 'next/dynamic';

// The two chart panels carry the ECharts code; the device table above does not. Loading them on
// demand lets the table paint first and keeps ECharts out of the first download. ssr:false: charts
// are drawn in the browser anyway (they measure their container), so there is nothing to render on
// the server.
const panelFallback = () => (
  <div
    className={sharedStyles.dashboardSection}
    style={{ minHeight: 320, borderRadius: 12, background: 'rgba(148,163,184,0.06)' }}
    aria-busy="true"
  />
);
const PerformanceAccordion = dynamic(
  () => import('@/components/features/dashboard/performance-accordion').then((m) => m.PerformanceAccordion),
  { ssr: false, loading: panelFallback }
);
const ResourceAccordion = dynamic(
  () => import('@/components/features/dashboard/resource-accordion').then((m) => m.ResourceAccordion),
  { ssr: false, loading: panelFallback }
);

export const DashboardContent = () => {
  const { statistics, performance, resources, isLoading, error, statusTime } = useDashboard();

  if (isLoading) {
    return (
      <div className={sharedStyles.dashboard}>
        <main className={sharedStyles.dashboardContent}>
          <DashboardSkeleton />
        </main>
      </div>
    );
  }

  const hasData = statistics && Object.keys(statistics).length > 0;

  if (!hasData) {
    return (
      <div className={sharedStyles.dashboard}>
        <main className={sharedStyles.dashboardContent}>
          <NoDataFound
            title="Dashboard Data Unavailable"
            description={
              typeof error?.detail === 'string'
                ? error.detail
                : 'There are currently no network metrics or statistics to display.'
            }
            icon="lucide:layout-dashboard"
          />
        </main>
      </div>
    );
  }

  return (
    <div className={sharedStyles.dashboard}>
      <main className={sharedStyles.dashboardContent}>
        <div className={sharedStyles.dashboardSection}>
          <InfrastructureAccordion statistics={statistics} statusTime={statusTime} />
        </div>

        <div className={sharedStyles.dashboardSection}>
          <PerformanceAccordion
            cpuGroupData={performance.cpuGroupData}
            cpuTopData={performance.cpuMonitorData}
            memoryGroupData={performance.memoryGroupData}
            memoryTopData={performance.memoryMonitorData}
            droppedPacketsData={performance.droppedPacketsData}
            latencyData={performance.latencyMonitorData}
            badges={performance.badges}
          />
        </div>

        <div className={sharedStyles.dashboardSection}>
          <ResourceAccordion
            diskUsageData={resources.diskUsageData}
            lowDiskSpaceData={resources.diskSpaceData}
            errorPacketsData={resources.droppedPacketsData}
            networkPacketsData={resources.networkPacketsData}
            networkBytesData={resources.bytesPerSecData}
            deviceAvailabilityData={resources.deviceAvailabilityData}
            deviceDowntimeData={resources.networkDeviceDowntime}
            badges={resources.badges}
          />
        </div>
      </main>
    </div>
  );
};
