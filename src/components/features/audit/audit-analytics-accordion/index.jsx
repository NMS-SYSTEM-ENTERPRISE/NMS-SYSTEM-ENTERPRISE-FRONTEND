'use client';

import { useMemo } from 'react';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { AuditChart } from '@/components/features/audit/audit-chart';
import sharedStyles from '@/components/features/audit/shared/styles.module.css';
import { useAudit } from '@/hooks/audit';
import {
  buildActionsOption,
  buildModulesOption,
  buildTimelineOption,
  buildUsersOption,
  calculateModuleShares,
} from '@/hooks/audit/audit-chart-options';
import { NoDataFound } from '@/components/ui/no-data-found';

export const AuditAnalyticsAccordion = () => {
  const { expandedSections, toggleSection, totalEvents, analyticsData, hasDateRange, error } = useAudit();

  const shares = useMemo(
    () => calculateModuleShares(analyticsData?.top_modules || [], analyticsData?.total_events || 0),
    [analyticsData]
  );
  const charts = useMemo(() => ({
    modules: buildModulesOption(shares),
    users: buildUsersOption(analyticsData?.top_users || []),
    actions: buildActionsOption(analyticsData?.top_actions || []),
    timeline: buildTimelineOption(analyticsData?.trend || []),
  }), [analyticsData, shares]);

  const isOpen = expandedSections.has('analytics');

  return (
    <div className={sharedStyles.accordionGroup} data-open={isOpen}>
      <button
        type="button"
        className={clsx(sharedStyles.accordionHeader, sharedStyles.accordionHeaderBtn)}
        onClick={() => toggleSection('analytics')}
      >
        <div className={clsx(sharedStyles.headerNode, sharedStyles.headerNodeViolet)}>
          <Icon icon="mdi:chart-arc" width={18} />
        </div>
        <div className={sharedStyles.headerInfo}>
          <h3 className={sharedStyles.sectionTitle}>
            Activity Overview{' '}
            <span className={sharedStyles.badge} data-type="analytics">
              ANALYTICS
            </span>
          </h3>
        </div>
        <Icon
          icon="mdi:chevron-down"
          className={clsx(
            sharedStyles.accordionChevron,
            isOpen && sharedStyles.accordionChevronExpanded
          )}
        />
      </button>

      {isOpen && (
        <div className={sharedStyles.accordionContent}>
          {totalEvents === 0 ? (
            <div style={{ padding: '40px', display: 'flex', justifyContent: 'center' }}>
              <NoDataFound title={error || 'No Activity'} description={error ? 'Please try again with the refresh button.' : `No activity logs match your filters or search${hasDateRange ? ' in the selected period' : ''}.`} icon="mdi:chart-arc" />
            </div>
          ) : (
            <div className={sharedStyles.distributionGrid}>
              <div className={sharedStyles.distributionCard}>
                <span className={sharedStyles.subHeader}>MODULES DISTRIBUTION</span>
                <div className={sharedStyles.chartFlex}>
                  <AuditChart option={charts.modules} size="lg" />
                  <div className={sharedStyles.simpleLegend}>
                    {shares.map((row) => (
                      <div key={row.label} className={sharedStyles.legendRow}>
                        <span className={sharedStyles.dot} style={{ background: row.color }} />
                        {row.label} <span className={sharedStyles.val}>{row.percent}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className={sharedStyles.distributionCard}>
                <span className={sharedStyles.subHeader}>TOP USERS</span>
                <div className={sharedStyles.horizontalBarWrap}>
                  <AuditChart option={charts.users} size="lg" />
                </div>
              </div>
              <div className={sharedStyles.distributionCard}>
                <span className={sharedStyles.subHeader}>OPERATIONS</span>
                <div className={sharedStyles.horizontalBarWrap}>
                  <AuditChart option={charts.actions} size="lg" />
                </div>
              </div>
              <div className={sharedStyles.distributionCard}>
                <span className={sharedStyles.subHeader}>EVENTS TIMELINE · {hasDateRange ? 'SELECTED PERIOD' : 'LAST 30 DAYS'}</span>
                <div className={sharedStyles.horizontalBarWrap}>
                  {!analyticsData?.trend?.length ? (
                    <div className={sharedStyles.timelineEmptyState}>
                      <Icon icon="mdi:timeline-text-outline" width={32} className={sharedStyles.timelineEmptyIcon} />
                      <span className={sharedStyles.timelineEmptyText}>No events in the {hasDateRange ? 'selected period' : 'last 30 days'}.</span>
                    </div>
                  ) : (
                    <AuditChart option={charts.timeline} size="lg" />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
