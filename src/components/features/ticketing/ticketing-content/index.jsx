'use client';

import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import { TicketingActionSidebar } from '@/components/features/ticketing/ticketing-action-sidebar';
import { TicketingAnalyticsAccordion } from '@/components/features/ticketing/ticketing-analytics-accordion';
import { TicketingFilterSidebar } from '@/components/features/ticketing/ticketing-filter-sidebar';
import { TicketingHeader } from '@/components/features/ticketing/ticketing-header';
import { TicketingRequestsTable } from '@/components/features/ticketing/ticketing-requests-table';
import { TicketingSidebar } from '@/components/features/ticketing/ticketing-sidebar';
import { TicketingStatsAccordion } from '@/components/features/ticketing/ticketing-stats-accordion';
import { NoDataFound } from '@/components/ui/no-data-found';
import { TicketingSkeleton } from '@/components/ui/skeleton-loaders/ticketing-skeleton';
import { useTicketing } from '@/hooks/ticketing';

export const TicketingContent = () => {
  const { isLoading, loadError, activeCategory } = useTicketing();

  return (
    <div className={sharedStyles.ticketingPage}>
      <TicketingSidebar />

      <div className={sharedStyles.mainContentWrapper}>
        <TicketingHeader />

        <div className={sharedStyles.contentArea}>
          {isLoading ? (
            <TicketingSkeleton />
          ) : loadError ? (
            <div className={sharedStyles.emptyState}>
              <NoDataFound title="Tickets Not Loaded" description={loadError} icon="mdi:database-off-outline" />
            </div>
          ) : (
            <div
              className={
                activeCategory === 'dashboard'
                  ? sharedStyles.timelineContainer
                  : sharedStyles.listContainer
              }
            >
              {activeCategory === 'dashboard' ? (
                <>
                  <TicketingStatsAccordion />
                  <TicketingAnalyticsAccordion />
                </>
              ) : (
                <TicketingRequestsTable />
              )}
            </div>
          )}
        </div>
      </div>

      <TicketingFilterSidebar />
      <TicketingActionSidebar />
    </div>
  );
};
