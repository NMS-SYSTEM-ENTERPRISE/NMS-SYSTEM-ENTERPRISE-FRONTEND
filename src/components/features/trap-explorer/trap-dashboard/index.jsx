'use client';

import { SourceProgressBar } from '@/components/features/trap-explorer/source-progress-bar';
import { TrapDashboardAccordion } from '@/components/features/trap-explorer/trap-dashboard-accordion';
import { useTrapDashboardCharts } from '@/hooks/trap-explorer/useTrapDashboardCharts';
import {
  DEFAULT_DASHBOARD_SECTIONS,
  TRAP_DASHBOARD_SECTIONS,
  TRAP_SEVERITY,
  severityOf,
} from '@/utils/constants/trap-explorer';
import { useEffect, useState } from 'react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { useTrapQuery } from '@/hooks/trap-explorer/useTrapQuery';
import { trapSender } from '@/utils/network-monitoring/trap-format';
import { getTrapDashboard } from '@/networking/network-monitoring/network-monitoring-apis';
import styles from './styles.module.css';
import { TrapDashboardSkeleton } from '@/components/ui/skeleton-loaders/trap-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';
import { formatTime } from '@/utils/time';

const LATEST = { limit: 5 };

export const TrapDashboard = () => {
  const { refreshKey } = useTrapExplorer();
  const [expandedSections, setExpandedSections] = useState(DEFAULT_DASHBOARD_SECTIONS);
  const [stats, setStats] = useState(null); // the last answer stays on screen while a new one loads
  const [hasFailed, setHasFailed] = useState(false);
  const latest = useTrapQuery(LATEST, refreshKey);
  const { volumeChartRef, severityChartRef } = useTrapDashboardCharts(expandedSections.trends, stats);

  useEffect(() => {
    let isCurrent = true;
    getTrapDashboard()
      .then((data) => {
        if (!isCurrent) return;
        setStats(data);
        setHasFailed(false);
      })
      .catch(() => isCurrent && setHasFailed(true));
    return () => {
      isCurrent = false;
    };
  }, [refreshKey]);

  if (!stats && !hasFailed) {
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
          badge={TRAP_DASHBOARD_SECTIONS.summary.badge}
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
          badge={TRAP_DASHBOARD_SECTIONS.trends.badge}
          isOpen={expandedSections.trends}
          onToggle={() => toggleSection('trends')}
        >
          {stats.total === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NoDataFound
                title="No Trend Data"
                description="No traps were received in the last 24 hours."
                icon="mdi:chart-timeline-variant-shimmer"
              />
            </div>
          ) : (
            <div className={styles.distributionGrid}>
              <div className={styles.distributionCard}>
                <span className={styles.subHeader}>TRAPS PER HOUR</span>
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
          badge={TRAP_DASHBOARD_SECTIONS.sources.badge}
          isOpen={expandedSections.sources}
          onToggle={() => toggleSection('sources')}
        >
          {stats.topSources.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NoDataFound
                title="No Top Sources"
                description="No device sent a trap in the last 24 hours."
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
          {latest.items.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <NoDataFound
                title="No Incident Stream"
                description="No traps are stored."
                icon="mdi:bell-off-outline"
              />
            </div>
          ) : (
            <div className={styles.timeline}>
              {latest.items.map((trap) => (
                <div key={trap.id} className={styles.timelineItem}>
                  <div className={styles.timelineNode} style={{ borderColor: severityOf(trap).color }} />
                  <div className={styles.timelineContent}>
                    <div className={styles.timelineHeader}>
                      <span className={styles.timelineTitle}>{trap.name}</span>
                      <span className={styles.timelineTime}>{formatTime(trap.timestamp, { seconds: true })}</span>
                    </div>
                    <div className={styles.timelineDesc}>{trap.message}</div>
                    <div className={styles.timelineMeta}>
                      <span className={styles.tag}>Node: {trapSender(trap)}</span>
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
