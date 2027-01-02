'use client';

import { SourceProgressBar } from '@/components/features/trap-explorer/source-progress-bar';
import { TrapDashboardAccordion } from '@/components/features/trap-explorer/trap-dashboard-accordion';
import { useTrapDashboardCharts } from '@/hooks/trap-explorer/useTrapDashboardCharts';
import {
  DEFAULT_DASHBOARD_SECTIONS,
  TRAP_DASHBOARD_SECTIONS,
  TRAP_SEVERITY,
  TRAP_VOLUME_TITLES,
  getTrapSeverity,
} from '@/utils/constants/trap-explorer';
import { useEffect, useMemo, useState } from 'react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { useTrapQuery } from '@/hooks/trap-explorer/useTrapQuery';
import { getTrapSourceName } from '@/utils/network-monitoring/trap-format';
import { getTrapDashboard } from '@/networking/network-monitoring/network-monitoring-apis';
import styles from './styles.module.css';
import { TrapDashboardSkeleton } from '@/components/ui/skeleton-loaders/trap-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';
import { formatDayTime } from '@/utils/time';

const LATEST_TRAPS = 5;

export const TrapDashboard = () => {
  const { refreshKey, hasDateRange, timeParams } = useTrapExplorer();
  const [expandedSections, setExpandedSections] = useState(DEFAULT_DASHBOARD_SECTIONS);
  // { timeParams, stats }: the last answer stays on screen during a refresh; stats is null when it failed
  const [answer, setAnswer] = useState(null);
  const isLoading = answer?.timeParams !== timeParams;
  const stats = isLoading ? null : answer.stats;
  const latestQuery = useMemo(() => ({ limit: LATEST_TRAPS, ...timeParams }), [timeParams]);
  const latest = useTrapQuery(latestQuery, refreshKey);
  const latestTraps = latest.query === latestQuery ? latest.items : []; // not those of another period
  const { volumeChartRef, severityChartRef } = useTrapDashboardCharts(expandedSections.trends, stats);

  useEffect(() => {
    let isCurrent = true;
    getTrapDashboard(timeParams)
      .then((data) => isCurrent && setAnswer({ timeParams, stats: data }))
      .catch(() => isCurrent && setAnswer((current) => (
        current?.timeParams === timeParams ? current : { timeParams, stats: null }
      )));
    return () => {
      isCurrent = false;
    };
  }, [refreshKey, timeParams]);

  if (isLoading) {
    return <TrapDashboardSkeleton />;
  }

  if (!stats) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <NoDataFound
          title="Dashboard Unavailable"
          description="Unable to load trap dashboard statistics."
          icon="mdi:chart-arc"
        />
      </div>
    );
  }

  const toggleSection = (section) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const periodBadge = hasDateRange ? 'SELECTED PERIOD' : 'LAST 24 HOURS';
  const periodText = hasDateRange ? 'in the selected period' : 'in the last 24 hours';

  let latestMessage = {
    title: 'No Incident Stream',
    description: hasDateRange ? `No traps were received ${periodText}.` : 'No traps are stored.',
    icon: 'mdi:bell-off-outline',
  };
  if (latest.query !== latestQuery) {
    latestMessage = latest.hasFailed && !latest.isRefreshing
      ? { title: 'Traps Not Available', description: 'The latest traps could not be loaded.', icon: 'mdi:alert-circle' }
      : { title: 'Loading', description: 'The latest traps are being loaded.', icon: 'mdi:timer-sand' };
  }

  const metrics = [
    { label: 'CRITICAL TRAPS', value: stats.severities.critical, color: TRAP_SEVERITY.critical.color },
    { label: 'MAJOR TRAPS', value: stats.severities.major, color: TRAP_SEVERITY.major.color },
    { label: 'ALL TRAPS', value: stats.total, color: 'var(--color-chart-cyan)' },
    {
      label: 'ACKNOWLEDGED',
      value: stats.acknowledgedPercent === null ? '—' : `${stats.acknowledgedPercent}%`,
      color: 'var(--color-success)',
    },
  ];
  const maxCount = stats.topSources[0]?.count || 1;

  return (
    <div className={styles.dashboard}>
      <div className={styles.accordionContainer}>
        <TrapDashboardAccordion
          title={TRAP_DASHBOARD_SECTIONS.summary.title}
          icon={TRAP_DASHBOARD_SECTIONS.summary.icon}
          badge={periodBadge}
          isOpen={expandedSections.summary}
          onToggle={() => toggleSection('summary')}
        >
          <div className={styles.metricGrid}>
            {metrics.map((metric) => (
              <div key={metric.label} className={styles.metricTile}>
                <span className={styles.metricLabel}>{metric.label}</span>
                <span className={styles.metricVal} style={{ color: metric.color }}>
                  {metric.value.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </TrapDashboardAccordion>

        <TrapDashboardAccordion
          title={TRAP_DASHBOARD_SECTIONS.trends.title}
          icon={TRAP_DASHBOARD_SECTIONS.trends.icon}
          badge={periodBadge}
          isOpen={expandedSections.trends}
          onToggle={() => toggleSection('trends')}
        >
          {stats.total === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NoDataFound
                title="No Trend Data"
                description={`No traps were received ${periodText}.`}
                icon="mdi:chart-timeline-variant-shimmer"
              />
            </div>
          ) : (
            <div className={styles.distributionGrid}>
              <div className={styles.distributionCard}>
                <span className={styles.subHeader}>{TRAP_VOLUME_TITLES[stats.stepMinutes] || TRAP_VOLUME_TITLES[60]}</span>
                <div ref={volumeChartRef} className={styles.mainChart} />
              </div>
              <div className={styles.distributionCard}>
                <span className={styles.subHeader}>SEVERITY</span>
                <div className={styles.chartWrap}>
                  <div ref={severityChartRef} className={styles.pieChart} />
                  <div className={styles.customLegend}>
                    {Object.entries(TRAP_SEVERITY).map(([key, { label, color }]) => (
                      <div key={key} className={styles.legendRow}>
                        <div className={styles.legendColor} style={{ background: color }} />
                        <span className={styles.legendName}>{label}</span>
                        <span className={styles.legendVal}>{stats.severities[key].toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </TrapDashboardAccordion>

        <TrapDashboardAccordion
          title={TRAP_DASHBOARD_SECTIONS.sources.title}
          icon={TRAP_DASHBOARD_SECTIONS.sources.icon}
          badge={periodBadge}
          isOpen={expandedSections.sources}
          onToggle={() => toggleSection('sources')}
        >
          {stats.topSources.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NoDataFound
                title="No Top Sources"
                description={`No device sent a trap ${periodText}.`}
                icon="mdi:server-network-off"
              />
            </div>
          ) : (
            <div className={styles.sourceGrid}>
              {stats.topSources.map((src) => (
                <div key={src.ip} className={styles.sourceTile}>
                  <div className={styles.sourceHeader}>
                    <span className={styles.sourceIP} title={src.ip}>{src.name || src.ip}</span>
                    <span className={styles.sourceCount}>{src.count.toLocaleString()}</span>
                  </div>
                  <SourceProgressBar percent={Math.round((src.count / maxCount) * 100)} />
                </div>
              ))}
            </div>
          )}
        </TrapDashboardAccordion>

        <TrapDashboardAccordion
          title={TRAP_DASHBOARD_SECTIONS.activity.title}
          icon={TRAP_DASHBOARD_SECTIONS.activity.icon}
          badge={TRAP_DASHBOARD_SECTIONS.activity.badge}
          isOpen={expandedSections.activity}
          onToggle={() => toggleSection('activity')}
        >
          {latestTraps.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NoDataFound {...latestMessage} />
            </div>
          ) : (
            <div className={styles.timeline}>
              {latestTraps.map((trap) => (
                <div key={trap.id} className={styles.timelineItem}>
                  <div className={styles.timelineNode} style={{ borderColor: getTrapSeverity(trap).color }} />
                  <div className={styles.timelineContent}>
                    <div className={styles.timelineHeader}>
                      <span className={styles.timelineTitle}>{trap.name}</span>
                      <span className={styles.timelineTime}>{formatDayTime(trap.timestamp, { seconds: true })}</span>
                    </div>
                    <div className={styles.timelineDesc}>{trap.message}</div>
                    <div className={styles.timelineMeta}>
                      <span className={styles.tag}>Node: {getTrapSourceName(trap)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TrapDashboardAccordion>
      </div>
    </div>
  );
};
