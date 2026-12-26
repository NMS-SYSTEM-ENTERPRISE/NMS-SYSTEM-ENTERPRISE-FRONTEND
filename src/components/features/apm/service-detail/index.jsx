"use client";
import { Icon } from '@iconify/react';
import * as echarts from '@/lib/echarts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Input } from '@/components/ui/input';
import styles from './styles.module.css';
import { useDateRange } from '@/contexts/date-range';
import { getApmAnalytics } from '@/networking/apm/apm-apis';
import { formatDayTime, formatShortDay, formatShortDayTime } from '@/utils/time';

const HOUR_MS = 60 * 60 * 1000;
const MAX_ENDPOINTS = 500;

const Chart = ({ option, height = '300px' }) => {
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  useEffect(() => {
    if (!chartRef.current) return;

    if (chartInstance.current) {
      chartInstance.current.dispose();
    }

    const chart = echarts.init(chartRef.current);
    chartInstance.current = chart;
    chart.setOption(option);

    const handleResize = () => {
      chart.resize();
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.dispose();
    };
  }, [option]);

  return <div ref={chartRef} style={{ width: '100%', height }} />;
};

// series: [{ name, color, data, type }]; null = not measured, shown as a gap
const buildChartOption = (history, series) => {
  const isHourly = history.length < 2 || history[1].timestamp - history[0].timestamp <= HOUR_MS;
  const hasLegend = series.length > 1;
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(17, 24, 39, 0.9)',
      borderColor: '#374151',
      textStyle: { color: '#f3f4f6' },
    },
    ...(hasLegend && {
      legend: { data: series.map(({ name }) => name), textStyle: { color: '#9ca3af' }, bottom: 0 },
    }),
    grid: { left: 10, right: 10, top: 10, bottom: hasLegend ? 30 : 20, containLabel: true },
    xAxis: {
      type: 'category',
      data: history.map(({ timestamp }) => (isHourly ? formatShortDayTime(timestamp) : formatShortDay(timestamp))),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#6b7280' },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { type: 'dashed', color: '#374151' } },
      axisLabel: { color: '#6b7280' },
    },
    series: series.map(({ name, color, data, type = 'line' }) => ({
      name,
      type,
      data,
      itemStyle: { color },
      ...(type === 'line' && {
        symbolSize: 4,
        lineStyle: { color, width: 2 },
        areaStyle: { color, opacity: 0.1 },
      }),
    })),
  };
};

const ServiceDetail = () => {
  const router = useRouter();
  const { serviceId } = useParams();
  const serviceName = decodeURIComponent(serviceId);
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [loadState, setLoadState] = useState('loading'); // 'loading', 'done' or 'failed'
  const [loadedAt, setLoadedAt] = useState(null);
  const { hasDateRange, timeParams } = useDateRange();

  useEffect(() => {
    let isCurrent = true; // an older, slower answer must not replace a newer one
    setLoadState('loading');
    getApmAnalytics({ ...timeParams, service: serviceName, limit: MAX_ENDPOINTS })
      .then((data) => {
        if (!isCurrent) return;
        setAnalytics(data);
        setLoadedAt(new Date());
        setLoadState('done');
      })
      .catch((error) => {
        if (!isCurrent) return;
        console.error('Failed to load the service:', error);
        setAnalytics(null);
        setLoadState('failed');
      });
    return () => {
      isCurrent = false;
    };
  }, [serviceName, timeParams]);

  const { overview, averages } = analytics || {};
  const hasData = overview?.total_requests > 0;
  const emptyText = { loading: 'Loading...', failed: 'The data could not be loaded' }[loadState] || 'No data';

  const charts = useMemo(() => {
    const history = analytics?.history || [];
    const getValues = (key) => history.map((step) => step[key] ?? null);
    const stepMinutes = history.length > 1 ? (history[1].timestamp - history[0].timestamp) / 60000 : 60;
    return {
      responseTime: buildChartOption(history, [
        { name: 'Avg response time (ms)', color: '#06b6d4', data: getValues('avg_latency_ms') },
      ]),
      throughput: buildChartOption(history, [
        {
          name: `Requests per ${stepMinutes > 60 ? 'day' : 'hour'}`,
          color: '#eab308',
          data: getValues('requests'),
        },
      ]),
      requestsErrors: buildChartOption(history, [
        { name: 'Requests', color: '#3b82f6', data: getValues('requests'), type: 'bar' },
        { name: 'Errors', color: '#ef4444', data: getValues('errors'), type: 'bar' },
      ]),
      latency: buildChartOption(history, [
        { name: '95th percentile (ms)', color: '#8b5cf6', data: getValues('p95_latency_ms') },
      ]),
      errorCount: buildChartOption(history, [{ name: 'Errors', color: '#ef4444', data: getValues('errors') }]),
    };
  }, [analytics]);

  const endpoints = (analytics?.top_endpoints || []).filter(({ endpoint }) =>
    endpoint.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleBack = () => {
    router.push('/apm');
  };

  const renderChart = (option) =>
    hasData ? <Chart option={option} /> : <div className={styles.chartEmpty}>{emptyText}</div>;

  const renderKpi = (label, value, unit, color) => (
    <div className={styles.kpiCard}>
      <div className={styles.kpiLabel}>{label}</div>
      <div className={styles.kpiValue} style={{ color }}>
        {hasData && value != null ? value.toLocaleString() : '-'}
        {hasData && value != null && unit && <span className={styles.kpiUnit}>{unit}</span>}
      </div>
    </div>
  );

  return (
    <div className={styles.serviceDetail}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button className={styles.backBtn} onClick={handleBack}>
            <Icon icon="mdi:chevron-left" width={20} height={20} />
          </button>
          <div className={styles.serviceIcon}>
            <Icon icon="mdi:web" width={20} height={20} />
          </div>
          <h1 className={styles.title}>{serviceName}</h1>
          <div className={styles.languageBadge}>
            Python
          </div>
        </div>

        <div className={styles.headerRight}>
          <div className={styles.timeRangeSelector}>
            <span className={styles.timeRangeBtn}>
              <Icon icon="mdi:clock-outline" width={16} height={16} />
              {hasDateRange ? 'Selected period' : 'Last 24 Hours'}
            </span>
          </div>
          <span className={styles.timestamp}>
            {formatDayTime(loadedAt)}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${activeTab === 'overview' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'transactions' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('transactions')}
        >
          Transactions
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'logs' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('logs')}
        >
          Logs
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'jvm' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('jvm')}
        >
          JVM
        </button>
        <button
          className={`${styles.tab} ${activeTab === 'database' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('database')}
        >
          Database
        </button>
      </div>

      {/* Content */}
      <div className={styles.content}>
        {activeTab === 'overview' && (
          <>
            {/* KPI Cards */}
            <div className={styles.kpiRow}>
              {renderKpi('Response Time', averages?.avg_latency_ms, 'ms')}
              {renderKpi('P99 Response Time', overview?.p99_latency_ms, 'ms')}
              {renderKpi('Total Requests', overview?.total_requests)}
              {renderKpi('Request Throughput', averages?.requests_per_minute, 'tpm')}
              {renderKpi('Error Count', overview?.total_errors, '', 'var(--color-danger)')}
              {renderKpi('Error Percentage', averages?.error_rate, '%', 'var(--color-danger)')}
            </div>

            {/* Charts Row */}
            <div className={styles.chartsRow}>
              <div className={styles.chartCard}>
                <h3 className={styles.chartTitle}>Response Time</h3>
                <div className={styles.chartContainer}>
                  {renderChart(charts.responseTime)}
                </div>
              </div>

              <div className={styles.chartCard}>
                <h3 className={styles.chartTitle}>Request Throughput</h3>
                <div className={styles.chartContainer}>
                  {renderChart(charts.throughput)}
                </div>
              </div>
            </div>

            {/* Second Charts Row */}
            <div className={styles.chartsRow}>
              <div className={styles.chartCard}>
                <h3 className={styles.chartTitle}>Requests & Errors</h3>
                <div className={styles.chartContainer}>
                  {renderChart(charts.requestsErrors)}
                </div>
              </div>

              <div className={styles.chartCard}>
                <h3 className={styles.chartTitle}>Service Map</h3>
                <div className={styles.chartContainer}>
                  <div className={styles.chartEmpty}>No data: the connections between services are not measured</div>
                </div>
              </div>
            </div>

            {/* Latency Chart */}
            <div className={styles.fullWidthChartCard}>
              <h3 className={styles.chartTitle}>Latency (95th percentile)</h3>
              <div className={styles.chartContainer}>
                {renderChart(charts.latency)}
              </div>
            </div>

            {/* Error Count Chart */}
            <div className={styles.fullWidthChartCard}>
              <h3 className={styles.chartTitle}>Error Count</h3>
              <div className={styles.chartContainer}>
                {renderChart(charts.errorCount)}
              </div>
            </div>
          </>
        )}

        {activeTab === 'transactions' && (
          <>
            <div className={styles.searchBar}>
              <Icon icon="mdi:magnify" width={18} height={18} className={styles.searchIcon} />
              <Input
                placeholder="Search traces..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </div>

            <div className={styles.tableContainer}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>ROOT SPAN</th>
                    <th>TRACES</th>
                    <th>SPANS</th>
                    <th>TRACE DURATION</th>
                    <th>ERROR COUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {endpoints.length === 0 && (
                    <tr>
                      <td colSpan={5}>{emptyText}</td>
                    </tr>
                  )}
                  {endpoints.map(({ endpoint, count, avg_latency: averageMs, errors }) => (
                    <tr key={endpoint}>
                      <td className={styles.rootSpanCell}>
                        <Icon icon="mdi:chevron-right" width={16} height={16} />
                        {endpoint}
                      </td>
                      <td>{count.toLocaleString()}</td>
                      <td>Not measured</td>
                      <td>{averageMs} ms</td>
                      <td style={{ color: errors > 0 ? 'var(--color-danger)' : undefined }}>{errors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'jvm' && (
          <div className={styles.tabPlaceholder}>
            <Icon icon="mdi:language-java" width={64} height={64} />
            <p>JVM Monitoring - Coming Soon</p>
          </div>
        )}

        {activeTab === 'database' && (
          <div className={styles.tabPlaceholder}>
            <Icon icon="mdi:database" width={64} height={64} />
            <p>Database Monitoring - Coming Soon</p>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className={styles.tabPlaceholder}>
            <Icon icon="mdi:file-document-outline" width={64} height={64} />
            <p>Logs - Coming Soon</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ServiceDetail;
