import { Icon } from '@iconify/react';
import * as echarts from '@/lib/echarts';
import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './styles.module.css';
import { getFlowDashboard } from '@/networking/network-monitoring/network-monitoring-apis';
import { useFlow, useFlowData } from '@/hooks/flow';
import { getDeviceName, getFullName, formatBytes, formatChartTime, formatNumber, formatPercent, addColors } from '@/utils/flow/formatters';
import { FlowViewSkeleton } from '@/components/ui/skeleton-loaders/flow-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';

export const FlowDashboard = () => {
  const { hasDateRange, periodText } = useFlow();
  const { data, error, isLoading } = useFlowData(getFlowDashboard);
  const dashboardData = useMemo(() => data && {
    ...data,
    applications: addColors(data.applications),
    protocols: addColors(data.protocols),
  }, [data]);
  const [expandedSections, setExpandedSections] = useState({
    realtime: true,
    distribution: true,
    conversations: true,
    protocols: true
  });

  const toggleSection = (section) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const eventsPerSecondChartRef = useRef(null);
  const flowEventsChartRef = useRef(null);
  const flowVolumeChartRef = useRef(null);
  const pieChartRef = useRef(null);
  const protocolsChartRef = useRef(null);
  const eventsPerSecondChartInstance = useRef(null);
  const flowEventsChartInstance = useRef(null);
  const flowVolumeChartInstance = useRef(null);
  const pieChartInstance = useRef(null);
  const protocolsChartInstance = useRef(null);

  useEffect(() => {
    if (!dashboardData) return;

    drawLineCharts();
    drawPieChart();
    drawProtocolsChart();

    const handleResize = () => {
      eventsPerSecondChartInstance.current?.resize();
      flowEventsChartInstance.current?.resize();
      flowVolumeChartInstance.current?.resize();
      pieChartInstance.current?.resize();
      protocolsChartInstance.current?.resize();
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      eventsPerSecondChartInstance.current?.dispose();
      flowEventsChartInstance.current?.dispose();
      flowVolumeChartInstance.current?.dispose();
      pieChartInstance.current?.dispose();
      protocolsChartInstance.current?.dispose();
    };
  }, [expandedSections, dashboardData]);

  const getCommonChartOption = (data, color, title, format) => {
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(11, 15, 25, 0.9)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        textStyle: { color: '#f3f4f6', fontSize: 11 },
        padding: [8, 12],
        formatter: (params) => {
          const item = params[0];
          return `<div style="font-family: var(--font-geist-mono), monospace;">
            <div style="color: #9ca3af; margin-bottom: 4px;">${item.name}</div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background-color: ${color}"></span>
              <span style="font-weight: 600; color: #f3f4f6;">${format(item.value)}</span>
            </div>
          </div>`;
        },
      },
      grid: { left: '2%', right: '2%', top: '10', bottom: '25', containLabel: false },
      legend: {
        data: [title],
        bottom: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: '#9ca3af', fontSize: 10, fontFamily: 'var(--font-geist-mono), monospace' },
      },
      xAxis: { type: 'category', data: data.map(d => formatChartTime(d.time, dashboardData.windowMinutes)), show: false },
      yAxis: { type: 'value', show: false },
      series: [{
        name: title,
        type: 'line',
        data: data.map((d) => d.value),
        smooth: true,
        showSymbol: false,
        lineStyle: { color: color, width: 2 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: color },
            { offset: 1, color: 'rgba(0,0,0,0)' },
          ]),
          opacity: 0.1,
        },
      }],
    };
  };

  const drawLineCharts = () => {
    if (eventsPerSecondChartRef.current) {
      if (eventsPerSecondChartInstance.current) eventsPerSecondChartInstance.current.dispose();
      const chart = echarts.init(eventsPerSecondChartRef.current);
      eventsPerSecondChartInstance.current = chart;
      chart.setOption(getCommonChartOption(dashboardData.recordsPerSecond, '#22d3ee', 'Records per second', formatNumber));
    }
    if (flowEventsChartRef.current) {
      if (flowEventsChartInstance.current) flowEventsChartInstance.current.dispose();
      const chart = echarts.init(flowEventsChartRef.current);
      flowEventsChartInstance.current = chart;
      chart.setOption(getCommonChartOption(dashboardData.records, '#c084fc', 'Flow records per minute', formatNumber));
    }
    if (flowVolumeChartRef.current) {
      if (flowVolumeChartInstance.current) flowVolumeChartInstance.current.dispose();
      const chart = echarts.init(flowVolumeChartRef.current);
      flowVolumeChartInstance.current = chart;
      chart.setOption(getCommonChartOption(dashboardData.volume, '#f43f5e', 'Volume per minute', formatBytes));
    }
  };

  const drawPieChart = () => {
    if (!pieChartRef.current) return;
    if (pieChartInstance.current) pieChartInstance.current.dispose();
    const chart = echarts.init(pieChartRef.current);
    pieChartInstance.current = chart;
    chart.setOption({
      tooltip: { trigger: 'item', valueFormatter: formatPercent },
      series: [{
        type: 'pie',
        radius: ['60%', '85%'],
        center: ['50%', '50%'],
        itemStyle: { borderRadius: 4, borderColor: '#0b0f19', borderWidth: 2 },
        label: { show: false },
        data: dashboardData.applications.map(app => ({ value: app.percent, name: app.name, itemStyle: { color: app.color } })),
      }],
    });
  };

  const drawProtocolsChart = () => {
    if (!protocolsChartRef.current) return;
    if (protocolsChartInstance.current) protocolsChartInstance.current.dispose();
    const chart = echarts.init(protocolsChartRef.current);
    protocolsChartInstance.current = chart;
    chart.setOption({
      tooltip: { trigger: 'item', valueFormatter: formatPercent },
      series: [{
        type: 'pie',
        radius: ['60%', '85%'],
        center: ['50%', '50%'],
        itemStyle: { borderRadius: 4, borderColor: '#0b0f19', borderWidth: 2 },
        label: { show: false },
        data: dashboardData.protocols.map(p => ({ name: p.name, value: p.percent, itemStyle: { color: p.color } })),
      }],
    });
  };

  const getLatestValue = (series) => series[series.length - 1]?.value ?? 0;

  if (isLoading) {
    return <FlowViewSkeleton />;
  }

  if (!dashboardData?.protocols.length) {
    return (
      <div style={{ padding: '40px' }}>
        <NoDataFound
          title={dashboardData ? 'No Flow Data' : 'Flow Data Unavailable'}
          description={dashboardData ? `No traffic was reported in ${periodText} for this selection.` : error}
          icon="mdi:chart-box-outline"
        />
      </div>
    );
  }

  // Beside the charts: the average of a chosen period, or the last minute of the live data
  const records = dashboardData.protocols.reduce((sum, protocol) => sum + protocol.records, 0);
  const bytes = dashboardData.protocols.reduce((sum, protocol) => sum + protocol.bytes, 0);
  const recordsPerMinute = hasDateRange ? records / dashboardData.windowMinutes : getLatestValue(dashboardData.records);
  const recordsPerSecond = hasDateRange ? Number((recordsPerMinute / 60).toFixed(2)) : getLatestValue(dashboardData.recordsPerSecond);
  const bytesPerMinute = hasDateRange ? bytes / dashboardData.windowMinutes : getLatestValue(dashboardData.volume);
  const average = hasDateRange ? ' (AVG)' : '';

  return (
    <div className={styles.dashboard}>
      {error && (
        <p role="alert" style={{ margin: 0, padding: '8px 16px', fontSize: '12px', color: 'var(--color-danger)' }}>
          The last refresh failed, the last data is shown: {error}
        </p>
      )}
      {/* Accordion Container */}
      <div className={styles.accordionContainer}>
        {/* Section 0: Real-time Live Analytics */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('realtime')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper} style={{ color: 'var(--color-chart-cyan)' }}>
                <Icon icon="mdi:pulse" width={20} />
              </div>
              <span className={styles.headerTitle}>{hasDateRange ? 'Traffic over Time' : 'Real-time Analytics'} <span className={styles.badge}>{hasDateRange ? 'SELECTED PERIOD' : 'LIVE'}</span></span>
            </div>
            <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.realtime ? styles.chevronOpen : ''}`} />
          </div>
          {expandedSections.realtime && (
            <div className={styles.accordionContent}>
              <div className={styles.timelineSection}>
                <div className={styles.timelineMetric}>
                  <div className={styles.metricInfo}>
                    <span className={styles.metricLabel}>RECORDS / SEC{average}</span>
                    <span className={styles.metricVal} style={{ color: 'var(--color-chart-cyan)' }}>{formatNumber(recordsPerSecond)}</span>
                  </div>
                  <div className={styles.sparklineBody}>
                    <div ref={eventsPerSecondChartRef} className={styles.miniChart} />
                  </div>
                </div>
                <div className={styles.timelineMetric}>
                  <div className={styles.metricInfo}>
                    <span className={styles.metricLabel}>RECORDS / MIN{average}</span>
                    <span className={styles.metricVal} style={{ color: 'var(--color-chart-purple)' }}>{formatNumber(Math.round(recordsPerMinute))}</span>
                  </div>
                  <div className={styles.sparklineBody}>
                    <div ref={flowEventsChartRef} className={styles.miniChart} />
                  </div>
                </div>
                <div className={styles.timelineMetric}>
                  <div className={styles.metricInfo}>
                    <span className={styles.metricLabel}>VOLUME / MIN{average}</span>
                    <span className={styles.metricVal} style={{ color: 'var(--color-danger)' }}>{formatBytes(bytesPerMinute)}</span>
                  </div>
                  <div className={styles.sparklineBody}>
                    <div ref={flowVolumeChartRef} className={styles.miniChart} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 1: Traffic Distribution */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('distribution')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper}>
                <Icon icon="mdi:chart-arc" width={20} />
              </div>
              <span className={styles.headerTitle}>Traffic Distribution <span className={styles.badge}>ANALYTICS</span></span>
            </div>
            <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.distribution ? styles.chevronOpen : ''}`} />
          </div>
          {expandedSections.distribution && (
            <div className={styles.accordionContent}>
              <div className={styles.distributionGrid}>
                <div className={styles.distributionCard}>
                  <span className={styles.subHeader}>APPLICATIONS</span>
                  <div className={styles.pieWrap}>
                    <div ref={pieChartRef} className={styles.pieChart} />
                    <div className={styles.customLegend}>
                      {dashboardData.applications.map(app => (
                        <div key={app.name} className={styles.legendRow}>
                          <div className={styles.legendColor} style={{ background: app.color }} />
                          <span className={styles.legendName}>{app.name}</span>
                          <span className={styles.legendVal}>{formatPercent(app.percent)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className={styles.distributionCard}>
                  <span className={styles.subHeader}>PROTOCOLS</span>
                  <div className={styles.pieWrap}>
                    <div ref={protocolsChartRef} className={styles.pieChart} />
                    <div className={styles.customLegend}>
                      {dashboardData.protocols.map(p => (
                        <div key={p.name} className={styles.legendRow}>
                          <div className={styles.legendColor} style={{ background: p.color }} />
                          <span className={styles.legendName}>{p.name}</span>
                          <span className={styles.legendVal}>{formatPercent(p.percent)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Top Conversations */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('conversations')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper}>
                <Icon icon="mdi:swap-horizontal" width={20} />
              </div>
              <span className={styles.headerTitle}>Top Conversations <span className={styles.badge}>SUMMARY</span></span>
            </div>
            <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.conversations ? styles.chevronOpen : ''}`} />
          </div>
          {expandedSections.conversations && (
            <div className={styles.accordionContentNoPadding}>
              <div className={styles.premiumTable}>
                <div className={styles.tableHeaderRow}>
                  <span>SOURCE</span>
                  <span>DESTINATION</span>
                  <span>APPLICATION</span>
                  <span>VOLUME</span>
                  <span>SENT</span>
                  <span>RECEIVED</span>
                </div>
                <div className={styles.tableBodyScroll}>
                  {dashboardData.topConversations.map((item) => (
                    <div key={`${item.sourceIp}-${item.destinationIp}`} className={styles.premiumRow}>
                      <span className={styles.accentText} title={getFullName(item.sourceIp, item.sourceName)}>{getDeviceName(item.sourceIp, item.sourceName) || item.sourceIp}</span>
                      <span className={styles.accentText} title={getFullName(item.destinationIp, item.destinationName)}>{getDeviceName(item.destinationIp, item.destinationName) || item.destinationIp}</span>
                      <span className={styles.tagBadge}>{item.application}</span>
                      <span className={styles.monoText}>{formatBytes(item.bytes)}</span>
                      <span className={styles.monoText}>{formatBytes(item.sentBytes)}</span>
                      <span className={styles.monoText}>{formatBytes(item.receivedBytes)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Protocol Statistics */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('protocols')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper}>
                <Icon icon="mdi:chart-timeline-variant-shimmer" width={20} />
              </div>
              <span className={styles.headerTitle}>Protocol Statistics <span className={styles.badge}>DENSITY</span></span>
            </div>
            <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.protocols ? styles.chevronOpen : ''}`} />
          </div>
          {expandedSections.protocols && (
            <div className={styles.accordionContent}>
              <div className={styles.protocolWorkspace}>
                {/* Detailed Stats Grid */}
                <div className={styles.protocolStatsGrid}>
                  {dashboardData.protocols.map((s) => (
                      <div key={s.name} className={styles.protocolTile}>
                        <div className={styles.tileHeader}>
                          <div className={styles.tileIcon} style={{ color: s.color }}>
                            <Icon icon="mdi:swap-horizontal" width={18} />
                          </div>
                          <span className={styles.tileName}>{s.name}</span>
                          <span className={styles.tilePercent} style={{ color: s.color }}>{formatPercent(s.percent)}</span>
                        </div>
                        <div className={styles.tileBody}>
                          <div className={styles.tileValue}>{formatBytes(s.bytes)}</div>
                          <div className={styles.tileSubText}>{formatNumber(s.records)} records</div>
                        </div>
                      </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
