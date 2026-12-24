'use client';

import { useMemo } from 'react';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { AuditChart } from '@/components/features/audit/audit-chart';
import sharedStyles from '@/components/features/audit/shared/styles.module.css';
import { useAudit } from '@/hooks/audit';
import { buildSparklineOption } from '@/hooks/audit/audit-chart-options';
import { EVENTS_COLOR, FAILURE_COLOR, SUCCESS_COLOR } from '@/utils/constants/audit';
import { NoDataFound } from '@/components/ui/no-data-found';

export const AuditSummaryAccordion = () => {
  const { expandedSections, toggleSection, totalEvents, analyticsData, showEvents } = useAudit();

  // The small line is the same number per day
  const metrics = useMemo(() => {
    const trend = analyticsData?.trend || [];
    return [
      { status: 'All', label: 'TOTAL EVENTS', value: analyticsData?.total_events, color: EVENTS_COLOR, perDay: trend.map((d) => d.count) },
      { status: 'Success', label: 'SUCCESSFUL EVENTS', value: analyticsData?.success_events, color: SUCCESS_COLOR, perDay: trend.map((d) => d.count - d.failures) },
      { status: 'Failed', label: 'FAILURES', value: analyticsData?.failure_events, color: FAILURE_COLOR, perDay: trend.map((d) => d.failures) },
    ].map((metric) => ({ ...metric, option: buildSparklineOption(metric.perDay, metric.color) }));
  }, [analyticsData]);

  const isOpen = expandedSections.has('summary');

  return (
    <div className={sharedStyles.accordionGroup} data-open={isOpen}>
      <button
        type="button"
        className={clsx(sharedStyles.accordionHeader, sharedStyles.accordionHeaderBtn)}
        onClick={() => toggleSection('summary')}
      >
        <div className={clsx(sharedStyles.headerNode, sharedStyles.headerNodeSky)}>
          <Icon icon="mdi:pulse" width={18} />
        </div>
        <div className={sharedStyles.headerInfo}>
          <h3 className={sharedStyles.sectionTitle}>
            Real-time Analytics <span className={sharedStyles.badge} data-type="live">LIVE</span>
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
              <NoDataFound title="No Analytics Data" description="No audit logs available for real-time analysis." icon="mdi:pulse" />
            </div>
          ) : (
            <div className={sharedStyles.realtimeGrid}>
              {metrics.map(({ status, label, value, color, option }) => (
                <button
                  key={status}
                  type="button"
                  className={sharedStyles.metricWidget}
                  onClick={() => showEvents(status)}
                  title="Show these events"
                >
                  <span className={sharedStyles.metricMeta}>
                    <span className={sharedStyles.metricLabel}>{label}</span>
                    <span className={sharedStyles.metricValue} style={{ color }}>{(value || 0).toLocaleString('en-IN')}</span>
                  </span>
                  <span className={sharedStyles.sparklineWrap}>
                    <AuditChart option={option} size="sm" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
