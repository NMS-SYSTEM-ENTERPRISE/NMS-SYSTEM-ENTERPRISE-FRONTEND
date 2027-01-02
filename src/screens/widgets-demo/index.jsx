'use client';

import AlertCountWidget from '@/components/common/alert-count-widget';
import { NoDataFound } from '@/components/ui/no-data-found';
import { getMainDashboard, mapDashboardResponse } from '@/networking/dashboard/dashboard-apis';
import { getAlertsOverview } from '@/networking/network-monitoring/network-monitoring-apis';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';

const ALERT_SEVERITIES = [
  { id: 'down', label: 'Down', color: '#ef4444' },
  { id: 'critical', label: 'Critical', color: '#ef4444' },
  { id: 'major', label: 'Major', color: '#f97316' },
  { id: 'warning', label: 'Warning', color: '#fbbf24' },
];
const TYPE_COLORS = ['#06b6d4', '#22c55e', '#fbbf24', '#f97316', '#ef4444', '#8b5cf6', '#ec4899', '#64748b'];

// Chart area in the drawing: 0 % at y 250, 100 % at y 50
const CHART = { left: 60, right: 780, bottom: 250, height: 200 };
const buildLine = (values) =>
  values
    .map((value, index) => {
      const x = CHART.left + (index / (values.length - 1)) * (CHART.right - CHART.left);
      return `${index ? 'L' : 'M'} ${x.toFixed(1)},${(CHART.bottom - (value / 100) * CHART.height).toFixed(1)}`;
    })
    .join(' ');

/** Devices per type, the largest first; what does not fit into the colors is one part */
const countTypes = (devices) => {
  const counts = {};
  devices.forEach(({ type }) => {
    counts[type] = (counts[type] || 0) + 1;
  });
  const types = Object.entries(counts).sort(([, a], [, b]) => b - a);
  const shown = types.slice(0, TYPE_COLORS.length - 1);
  const others = types.slice(shown.length).reduce((sum, [, count]) => sum + count, 0);
  return [...shown, ...(others ? [['Others', others]] : [])].map(([label, count], index) => ({
    label,
    count,
    color: TYPE_COLORS[index],
  }));
};

const buildPie = (types) => {
  const total = types.reduce((sum, { count }) => sum + count, 0);
  let end = 0;
  const parts = types.map(({ count, color }) => {
    const start = end;
    end += (count / total) * 100;
    return `${color} ${start}% ${end}%`;
  });
  return `conic-gradient(${parts.join(', ')})`;
};

/** The widget types with the values of the NMS: open alerts, and the last 24 hours of the Control Center */
const WidgetsDemo = () => {
  const [data, setData] = useState(null);
  const [isFailed, setIsFailed] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let isOpen = true;
    Promise.all([getMainDashboard(), getAlertsOverview()])
      .then(([dashboard, overview]) => isOpen && setData({ ...mapDashboardResponse(dashboard), overview }))
      .catch((error) => {
        console.error('Failed to load the widgets:', error);
        if (isOpen) setIsFailed(true);
      });
    return () => {
      isOpen = false;
    };
  }, []);

  if (!data) {
    return isFailed ? (
      <NoDataFound
        title="Widgets Not Loaded"
        description="The values could not be loaded. Refresh the page to try again."
        icon="mdi:database-off-outline"
      />
    ) : null;
  }

  const { cpuMonitorData, memoryMonitorData } = data.performance;
  const highestCpu = cpuMonitorData[0];
  const highestMemory = memoryMonitorData[0];
  const memoryPercent = parseFloat(highestMemory?.value);
  const cpuLine = highestCpu?.sparkline.length > 1 ? buildLine(highestCpu.sparkline) : '';
  const cpuRows = cpuMonitorData.filter(({ monitor }) => monitor.toLowerCase().includes(search.trim().toLowerCase()));
  const deviceTypes = countTypes(data.statistics.total_devices);

  return (
    <div className={styles.widgetsDemo}>
      {/* Content */}
      <div className={styles.content}>
        {/* Alert Count Widget */}
        <div className={styles.alertCountSection}>
          <AlertCountWidget
            alerts={ALERT_SEVERITIES.map(({ id, label, color }) => ({
              label,
              color,
              count: data.overview.severities[id] ?? 0,
            }))}
          />
        </div>

        {/* CPU Widgets Section */}
        <div className={styles.sectionTitle}>CPU Widgets</div>

        <div className={styles.cpuSection}>
          {/* CPU Chart */}
          <div className={styles.cpuWidget}>
            <h3 className={styles.widgetTitle}>
              {highestCpu ? `Highest CPU, latest readings: ${highestCpu.monitor}` : 'Highest CPU'}
            </h3>
            {cpuLine ? (
              <svg width="100%" height="300" viewBox="0 0 800 300">
                <defs>
                  <linearGradient id="cpuGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.1" />
                  </linearGradient>
                </defs>
                {[100, 75, 50, 25, 0].map((percent) => (
                  <text key={percent} x="20" y={CHART.bottom - percent * 2 + 4} fill="#888" fontSize="11">
                    {percent}%
                  </text>
                ))}
                <path
                  d={`${cpuLine} L ${CHART.right},${CHART.bottom} L ${CHART.left},${CHART.bottom} Z`}
                  fill="url(#cpuGradient)"
                />
                <path d={cpuLine} stroke="#06b6d4" strokeWidth="2" fill="none" />
              </svg>
            ) : (
              <NoDataFound title="No CPU readings" description="No device has enough CPU readings yet." />
            )}
          </div>

          {/* CPU Grid */}
          <div className={styles.cpuGrid}>
            <h3 className={styles.widgetTitle}>Devices with the highest CPU</h3>
            <div className={styles.gridSearch}>
              <Icon icon="mdi:magnify" width={16} height={16} />
              <input type="text" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>DEVICE</th>
                  <th>CPU</th>
                </tr>
              </thead>
              <tbody>
                {cpuRows.map((row) => (
                  <tr key={row.monitor}>
                    <td>{row.monitor}</td>
                    <td>{row.value}</td>
                  </tr>
                ))}
                {cpuRows.length === 0 && (
                  <tr>
                    <td colSpan={2}>No device found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Memory Widgets Section */}
        <div className={styles.sectionTitle}>Memory and Device Widgets</div>

        <div className={styles.memorySection}>
          {/* Memory Gauge */}
          <div className={styles.memoryGauge}>
            <h3 className={styles.widgetTitle}>
              {highestMemory ? `Highest memory: ${highestMemory.monitor}` : 'Highest memory'}
            </h3>
            {Number.isNaN(memoryPercent) ? (
              <NoDataFound title="No memory readings" description="No device has sent its memory use yet." />
            ) : (
              <svg width="100%" height="350" viewBox="0 0 400 350">
                <circle cx="200" cy="200" r="125" fill="none" stroke="#3a3a3a" strokeWidth="30" />
                {/* Progress arc (cyan) */}
                <circle
                  cx="200"
                  cy="200"
                  r="125"
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth="30"
                  pathLength="100"
                  strokeDasharray={`${memoryPercent} 100`}
                  transform="rotate(-90 200 200)"
                />
                <text x="200" y="215" textAnchor="middle" fill="currentColor" fontSize="44" fontWeight="bold">
                  {highestMemory.value}
                </text>
              </svg>
            )}
          </div>

          {/* Device types */}
          <div className={styles.memoryPie}>
            <h3 className={styles.widgetTitle}>Devices by type</h3>
            {deviceTypes.length ? (
              <div className={styles.pieContainer}>
                <div className={styles.pie} style={{ background: buildPie(deviceTypes) }} />
                <div className={styles.pieLegend}>
                  {deviceTypes.map((item) => (
                    <div key={item.label} className={styles.legendItem}>
                      <span className={styles.legendColor} style={{ backgroundColor: item.color }} />
                      <span className={styles.legendLabel}>{item.label}</span>
                      <span className={styles.legendValue}>{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <NoDataFound title="No devices" description="No device is monitored yet." />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default WidgetsDemo;
