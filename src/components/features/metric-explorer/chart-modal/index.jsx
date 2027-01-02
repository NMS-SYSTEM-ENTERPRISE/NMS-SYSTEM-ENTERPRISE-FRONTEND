import { Icon } from '@iconify/react';
import * as echarts from '@/lib/echarts';
import { useEffect, useRef } from 'react';
import { getAverage, getTimeLabels, getUnitText } from '../metric-chart';
import { TIME_RANGES } from '../time-range-selector';
import { Button } from '@/components/ui/button';
import styles from './styles.module.css';
import { formatDayTime } from '@/utils/time';

const { encodeHTML } = echarts.format;

export const ChartModal = ({ metric, hasDateRange, onClose }) => {
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  const { data = [], name, displayName, monitor, unit = '%', timeRange } = metric;
  const displayTitle = displayName || name;
  const selectedRange = TIME_RANGES.find((range) => range.value === timeRange);

  // Calculate statistics
  const values = data.map((d) => d.value);
  const hasData = values.length > 0;
  const currentValue = hasData ? values[values.length - 1] : null;
  // A point is an average: its lowest and highest measured value come with it
  const min = hasData ? Math.min(...data.map((d) => d.min_value ?? d.value)) : null;
  const max = hasData ? Math.max(...data.map((d) => d.max_value ?? d.value)) : null;
  const avg = getAverage(name, data);
  const formatValue = (value) => (value == null ? '—' : `${Number(value).toFixed(2)}${getUnitText(unit)}`);

  useEffect(() => {
    if (!chartRef.current || !hasData) return;
    if (chartInstance.current) {
      chartInstance.current.dispose();
    }
    const chart = echarts.init(chartRef.current);
    chartInstance.current = chart;

    const timeLabels = getTimeLabels(data, 12);

    const option = {
      grid: { left: 80, right: 40, top: 50, bottom: 80 },
      xAxis: {
        type: 'category',
        data: timeLabels,
        axisLabel: { color: '#9ca3af', fontSize: 14, interval: (_, label) => label !== '', hideOverlap: true },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#9ca3af', fontSize: 14, formatter: `{value}${getUnitText(unit)}` },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: '#1f2937' } },
      },
      series: [
        {
          type: 'line',
          data: values,
          smooth: true,
          lineStyle: { color: '#06b6d4', width: 3 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(6, 182, 212, 0.5)' },
                { offset: 0.5, color: 'rgba(6, 182, 212, 0.2)' },
                { offset: 1, color: 'rgba(6, 182, 212, 0.0)' },
              ],
            },
          },
          symbol: 'circle',
          symbolSize: 7,
          itemStyle: { color: '#06b6d4' },
        },
      ],
      tooltip: {
        trigger: 'axis',
        formatter: (params) => {
          const point = data[params[0].dataIndex];
          return `${formatDayTime(point.timestamp, { seconds: true })}<br/>${encodeHTML(displayTitle)}: <strong>${encodeHTML(formatValue(point.value))}</strong>`;
        },
      },
    };
    chart.setOption(option);

    return () => {
      if (chartInstance.current) {
        chartInstance.current.dispose();
      }
    };
  }, [data, displayTitle, hasData, unit]);

  // Resize chart when modal opens
  useEffect(() => {
    if (chartInstance.current) {
      setTimeout(() => {
        chartInstance.current.resize();
      }, 100);
    }
  }, []);

  // Close on Escape key
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);


  const formatDateRange = () => {
    if (!hasData) return 'No data available';
    const text = ({ timestamp }) => formatDayTime(timestamp, { seconds: true });
    return `${text(data[0])}\n${text(data[data.length - 1])}`;
  };

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div
        className={styles.modalContent}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div className={styles.modalTitle}>
            <h3>
              {displayTitle} of {monitor?.split('(')[0] || 'Monitor'}
            </h3>
          </div>
          <div className={styles.modalActions}>
            <div className={styles.timeControls}>
              {!hasDateRange && (
                <Button variant="ghost" className={styles.timeBtn}>{selectedRange?.shortLabel}</Button>
              )}
              <Button variant="ghost" className={styles.timeBtn}>
                {hasDateRange ? 'Selected period' : selectedRange?.label}
              </Button>
              <div className={styles.dateRange}>
                {formatDateRange()
                  .split('\n')
                  .map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
              </div>
            </div>
            <Button variant="primary" className={styles.saveBtn} title="Save as Widget" disabled>
              Not available yet
            </Button>
            <Button variant="ghost" className={styles.closeBtn} onClick={onClose}>
              <Icon icon="mdi:close" width={20} height={20} />
            </Button>
          </div>
        </div>

        <div className={styles.chartArea}>
          {hasData ? (
            <div ref={chartRef} style={{ width: '100%', height: '100%' }} />
          ) : (
            <div style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', color: '#9ca3af' }}>
              {metric.message || 'No data available for this metric yet.'}
            </div>
          )}
        </div>

        <div className={styles.chartStats}>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Metric</span>
            <span className={styles.statValue}>{name}</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Monitor</span>
            <span className={styles.statValue} style={{ color: 'var(--color-chart-cyan)' }}>
              {monitor || 'N/A'}
            </span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Value</span>
            <span className={styles.statValue}>{formatValue(currentValue)}</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Min</span>
            <span className={styles.statValue}>{formatValue(min)}</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Max</span>
            <span className={styles.statValue}>{formatValue(max)}</span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Avg</span>
            <span className={styles.statValue}>{formatValue(avg)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
