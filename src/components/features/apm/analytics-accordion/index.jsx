import {
  Activity,
  BarChart3,
  ChevronDown,
  Clock,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
} from 'recharts';
import styles from './styles.module.css';

// Accordion Item Component
const AccordionItem = ({
  title,
  icon: Icon,
  color,
  isOpen,
  onToggle,
  children,
  badge,
  badgeColor,
}) => {
  return (
    <div className={styles.accordionItem} data-open={isOpen}>
      <div className={styles.accordionHeader} onClick={onToggle}>
        <div className={styles.headerLeft}>
          <div
            className={styles.iconWrapper}
            style={{ color: isOpen ? color : '#94a3b8' }}
          >
            <Icon size={20} />
          </div>
          <span className={styles.headerTitle}>{title}</span>
        </div>
        <div className={styles.headerRight}>
          {badge && (
            <span
              className={styles.statBadge}
              style={{
                backgroundColor: isOpen
                  ? badgeColor || color
                  : 'var(--color-bg-tertiary)',
                color: isOpen ? '#fff' : 'var(--color-text-secondary)',
                border: isOpen ? 'none' : '1px solid var(--color-border)',
              }}
            >
              {badge}
            </span>
          )}
          <ChevronDown size={18} className={styles.chevron} />
        </div>
      </div>
      {isOpen && <div className={styles.accordionContent}>{children}</div>}
    </div>
  );
};

// Performance Trend Widget. average: of the period of the chart; without it the newest value and its change are shown
const PerformanceTrendWidget = ({ title, data, average, color, icon: Icon }) => {
  const chartData = data.map((val, i) => ({ time: i, value: val }));
  const currentValue = data[data.length - 1];
  const previousValue = data[data.length - 2];
  const change = previousValue
    ? (((currentValue - previousValue) / previousValue) * 100).toFixed(1)
    : '0.0';
  const isPositive = change > 0;

  return (
    <div className={styles.analyticsWidget}>
      <div className={styles.analyticsWidgetInner}>
        {/* Header with icon and title */}
        <div className={styles.analyticsWidgetHeader}>
          <div
            className={styles.analyticsIconBadge}
            style={{ backgroundColor: color + '15' }}
          >
            <Icon size={20} style={{ color }} />
          </div>
          <div className={styles.analyticsWidgetInfo}>
            <span className={styles.analyticsWidgetTitle}>{title}</span>
            {average === undefined ? (
              <div
                className={styles.analyticsWidgetTrend}
                style={{ color: isPositive ? 'var(--color-success)' : 'var(--color-danger)' }}
              >
                {isPositive ? (
                  <TrendingUp size={14} />
                ) : (
                  <TrendingDown size={14} />
                )}
                <span>{Math.abs(change)}%</span>
              </div>
            ) : (
              <span className={styles.analyticsWidgetSubtitle}>Average</span>
            )}
          </div>
        </div>

        {/* Large value display */}
        <div className={styles.analyticsWidgetValue}>
          <span style={{ color }}>{(average ?? currentValue).toLocaleString()}</span>
        </div>

        {/* Chart area */}
        <div className={styles.analyticsWidgetChart}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient
                  id={`gradient-analytics-${title}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={color} stopOpacity={0.5} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2.5}
                fill={`url(#gradient-analytics-${title})`}
                dot={false}
                isAnimationActive={true}
                animationDuration={1000}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

// Distribution Chart Widget
const DistributionWidget = ({ title, data, color }) => {
  const chartData = data.map((item, i) => ({
    name: item.label,
    value: item.value,
  }));
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className={styles.analyticsWidget}>
      <div className={styles.analyticsWidgetInner}>
        {/* Header */}
        <div className={styles.analyticsWidgetHeader}>
          <div
            className={styles.analyticsIconBadge}
            style={{ backgroundColor: color + '15' }}
          >
            <BarChart3 size={20} style={{ color }} />
          </div>
          <div className={styles.analyticsWidgetInfo}>
            <span className={styles.analyticsWidgetTitle}>{title}</span>
            <span className={styles.analyticsWidgetSubtitle}>
              {total.toLocaleString()} total
            </span>
          </div>
        </div>

        {/* Chart */}
        <div className={styles.distributionChartContainer}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 10, left: 10, bottom: 10 }}
            >
              <Bar dataKey="value" radius={[0, 0, 0, 0]} barSize={40}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={color}
                    opacity={0.9 - index * 0.12}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Legend */}
        <div className={styles.distributionLegend}>
          {data.slice(0, 3).map((item, idx) => (
            <div key={idx} className={styles.legendItem}>
              <div
                className={styles.legendDot}
                style={{ backgroundColor: color, opacity: 0.9 - idx * 0.12 }}
              />
              <span className={styles.legendLabel}>{item.label}</span>
              <span className={styles.legendValue}>
                {item.value.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// Top Services Performance Table
const TopServicesTable = ({ services }) => {
  return (
    <div className={styles.analyticsTable}>
      <table className={styles.traceTable}>
        <thead>
          <tr>
            <th>SERVICE</th>
            <th>REQUESTS</th>
            <th>AVG LATENCY</th>
            <th>ERROR RATE</th>
            <th>THROUGHPUT</th>
          </tr>
        </thead>
        <tbody>
          {services.map((service, idx) => (
            <tr key={idx} className={styles.traceRow}>
              <td>
                <div className={styles.serviceCell}>
                  <span className={styles.serviceName}>{service.name}</span>
                  <span className={styles.serviceType}>{service.type}</span>
                </div>
              </td>
              <td className={styles.metricCell}>
                {service.requests.toLocaleString()}
              </td>
              <td>
                <span
                  className={styles.durationValue}
                  style={{
                    color:
                      service.avgLatency > 1000
                        ? 'var(--color-danger)'
                        : service.avgLatency > 500
                          ? 'var(--color-warning)'
                          : 'var(--color-success)',
                  }}
                >
                  {service.avgLatency} ms
                </span>
              </td>
              <td>
                <span
                  className={styles.errorRate}
                  style={{
                    color:
                      service.errorRate > 5
                        ? 'var(--color-danger)'
                        : service.errorRate > 2
                          ? 'var(--color-warning)'
                          : 'var(--color-success)',
                  }}
                >
                  {service.errorRate}%
                </span>
              </td>
              <td className={styles.metricCell}>{service.throughput} tpm</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const AnalyticsAccordion = ({
  performanceData,
  averages,
  hasDateRange,
  distributionData,
  topServices,
}) => {
  const [openSections, setOpenSections] = useState({
    performance: true,
    distribution: true,
    topServices: true,
  });

  const toggle = (section) => {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const themes = {
    performance: 'var(--color-chart-blue, #3b82f6)', // Blue
    distribution: 'var(--color-chart-purple, #8b5cf6)', // Purple
    topServices: 'var(--color-chart-cyan)', // Cyan
  };

  return (
    <div className={styles.accordionContainer}>
      {/* Performance Trends Section */}
      <AccordionItem
        title="Performance Trends"
        icon={TrendingUp}
        color={themes.performance}
        isOpen={openSections.performance}
        onToggle={() => toggle('performance')}
        badge={hasDateRange ? 'Selected period' : 'Last 24h'}
        badgeColor="#10b981"
      >
        <div className={styles.fullLayout}>
          <div className={styles.metricsWidgetGrid}>
            <PerformanceTrendWidget
              title="Request Rate"
              data={performanceData.requestRate}
              average={averages?.requests_per_minute}
              color="var(--color-chart-blue, #3b82f6)"
              icon={Activity}
            />
            <PerformanceTrendWidget
              title="Response Time"
              data={performanceData.responseTime}
              average={averages?.avg_latency_ms}
              color="var(--color-chart-purple, #8b5cf6)"
              icon={Clock}
            />
            <PerformanceTrendWidget
              title="Error Rate"
              data={performanceData.errorRate}
              average={averages?.error_rate}
              color="var(--color-danger)"
              icon={Zap}
            />
          </div>
        </div>
      </AccordionItem>

      {/* Distribution Analysis Section */}
      <AccordionItem
        title="Distribution Analysis"
        icon={BarChart3}
        color={themes.distribution}
        isOpen={openSections.distribution}
        onToggle={() => toggle('distribution')}
        badge="Overview"
        badgeColor="#8b5cf6"
      >
        <div className={styles.fullLayout}>
          {distributionData ? (
            <div className={styles.metricsWidgetGrid}>
              <DistributionWidget
                title="Response Time Distribution"
                data={distributionData.responseTime}
                color="var(--color-chart-purple, #8b5cf6)"
              />
              <DistributionWidget
                title="Request Distribution"
                data={distributionData.requests}
                color="var(--color-chart-blue, #3b82f6)"
              />
              <DistributionWidget
                title="Error Distribution"
                data={distributionData.errors}
                color="var(--color-danger)"
              />
            </div>
          ) : (
            <p className={styles.analyticsWidgetSubtitle} style={{ padding: 16 }}>No distribution data is recorded for a selected period.</p>
          )}
        </div>
      </AccordionItem>

      {/* Top Services Section */}
      <AccordionItem
        title="Top Services Performance"
        icon={Activity}
        color={themes.topServices}
        isOpen={openSections.topServices}
        onToggle={() => toggle('topServices')}
        badge={`${topServices.length} Services`}
        badgeColor="#06b6d4"
      >
        <div className={styles.fullLayout}>
          <TopServicesTable services={topServices} />
        </div>
      </AccordionItem>
    </div>
  );
};
