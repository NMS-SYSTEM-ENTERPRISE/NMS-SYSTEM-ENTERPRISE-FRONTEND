'use client';

import { useDateRange } from '@/contexts/date-range';
import * as echarts from '@/lib/echarts';
import { getVirtualizationUsage } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatBytes, formatMhz, formatSpeed, getAxisUnit, REFRESH_MS, UNITS } from './format';
import { Panel } from './parts';
import styles from './virtualization.module.css';
import { formatShortDayTime, formatTime } from '@/utils/time';

const PERIODS = [
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
  { hours: 720, label: '30 days' },
];

const LOAD_CHARTS = [
  { key: 'cpu_mhz', title: 'CPU', icon: 'lucide:cpu', color: '#06b6d4', format: formatMhz, units: UNITS.mhz },
  { key: 'memory_bytes', title: 'Memory', icon: 'lucide:memory-stick', color: '#a855f7', format: formatBytes, units: UNITS.bytes },
  { key: 'network_bps', title: 'Network', icon: 'lucide:network', color: '#3b82f6', format: formatSpeed, units: UNITS.speed },
  { key: 'disk_bps', title: 'Disk', icon: 'lucide:hard-drive', color: '#14b8a6', format: formatSpeed, units: UNITS.speed },
];
const SPACE_CHARTS = [
  { key: 'used_bytes', title: 'Used space', icon: 'lucide:database', color: '#06b6d4', format: formatBytes, units: UNITS.bytes },
];

const HOUR_MS = 3600000;

const formatAxisTime = (value, hours) => (hours > 24 ? formatShortDayTime(value) : formatTime(value));

/**
 * One value over time. A break in the line means the vCenter has no values for that time.
 * start, end: the first and last time of the axis; without them the axis fits the values
 */
const LineChart = ({ points, chart, stepSeconds, hours, start, end }) => {
  const box = useRef(null);

  useEffect(() => {
    const instance = echarts.init(box.current);
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(box.current);
    return () => {
      resize.disconnect();
      instance.dispose();
    };
  }, []);

  useEffect(() => {
    const unit = getAxisUnit(Math.max(...points.map((p) => p[chart.key] || 0)), chart.units);
    const values = [];
    points.forEach((point, i) => {
      const time = new Date(point.time).getTime();
      const before = i && new Date(points[i - 1].time).getTime();
      if (before && time - before > stepSeconds * 2000) values.push([before + 1000, null]);
      values.push([time, point[chart.key] == null ? null : point[chart.key] / unit.size]);
    });
    echarts.getInstanceByDom(box.current).setOption(
      {
        animation: false,
        grid: { left: 8, right: 14, top: 12, bottom: 4, containLabel: true },
        tooltip: {
          trigger: 'axis',
          backgroundColor: '#121621',
          borderColor: '#374151',
          textStyle: { color: '#e4e7eb', fontSize: 12 },
          formatter: ([p]) => `${formatAxisTime(p.value[0], 48)}<br/><b>${chart.format(p.value[1] == null ? null : p.value[1] * unit.size)}</b>`,
        },
        xAxis: {
          type: 'time',
          min: start,
          max: end,
          axisLine: { lineStyle: { color: '#374151' } },
          axisLabel: { color: '#9ca3af', fontSize: 11, hideOverlap: true, formatter: (v) => formatAxisTime(v, hours) },
          splitLine: { show: false },
        },
        yAxis: {
          type: 'value',
          min: 0,
          splitNumber: 3,
          axisLabel: { color: '#9ca3af', fontSize: 11, formatter: (v) => `${v} ${unit.name}` },
          splitLine: { lineStyle: { color: '#1f2937' } },
        },
        series: [
          {
            type: 'line',
            data: values,
            showSymbol: values.length < 3,
            lineStyle: { color: chart.color, width: 2 },
            itemStyle: { color: chart.color },
            areaStyle: { color: chart.color, opacity: 0.12 },
          },
        ],
      },
      true
    );
  }, [points, chart, stepSeconds, hours, start, end]);

  return <div ref={box} className={styles.chart} role="img" aria-label={`${chart.title} over time`} />;
};

/**
 * CPU, memory, network and disk (or the used space of a datastore) over time.
 * kind: all | vcenter | cluster | host | vm | datastore. Without values a chart is left out.
 * Shows the period of the top bar, or the last hours chosen here.
 */
export const UsageCharts = ({ kind, objectId }) => {
  const [hours, setHours] = useState(24);
  const { hasDateRange, startTime, endTime, timeParams, clearDateRange } = useDateRange();
  // The period stays with its values: the axis never belongs to other values than the line
  const { data, loading, error, reload } = useLoader(
    () => getVirtualizationUsage({ kind, object_id: objectId, ...(hasDateRange ? timeParams : { hours }) }).then((usage) => ({
      ...usage,
      kind,
      objectId,
      chosenHours: hours,
      hours: hasDateRange ? (new Date(endTime) - new Date(startTime)) / HOUR_MS : hours,
      start: startTime,
      end: endTime,
    })),
    [kind, objectId, hours, timeParams]
  );
  usePolling(() => reload(true), REFRESH_MS * 5, true);

  const isOtherPeriod = data && (data.start !== startTime || data.end !== endTime || data.kind !== kind
    || data.objectId !== objectId || (!hasDateRange && data.chosenHours !== hours));
  const charts = useMemo(() => {
    if (error && isOtherPeriod) return [];
    const hasValues = ({ key }) => data?.points.some((p) => p[key] != null);
    return (kind === 'datastore' ? SPACE_CHARTS : LOAD_CHARTS).filter(hasValues);
  }, [data, kind, error, isOtherPeriod]);

  return (
    <div className={styles.usage}>
      <div className={styles.usageHead}>
        <span className={styles.usageTitle}>
          {hasDateRange ? `Usage from ${formatShortDayTime(startTime)} to ${formatShortDayTime(endTime)}` : 'Usage'}
        </span>
        <div className={ncm.segmented} role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.hours}
              type="button"
              aria-pressed={!hasDateRange && hours === p.hours}
              className={clsx(ncm.segment, !hasDateRange && hours === p.hours && ncm.segmentActive)}
              onClick={() => {
                setHours(p.hours);
                clearDateRange();
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {charts.length === 0 ? (
        <div className={styles.noUsage}>
          {error ? 'The usage could not be loaded.' : loading ? 'Loading…' : 'No usage values for this period.'}
        </div>
      ) : (
        <div className={clsx(styles.charts, charts.length === 1 && styles.chartsOne)}>
          {charts.map((chart) => (
            <Panel key={chart.key} title={chart.title} icon={chart.icon}>
              <LineChart points={data.points} chart={chart} stepSeconds={data.step_seconds} hours={data.hours}
                start={data.start} end={data.end} />
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
};
