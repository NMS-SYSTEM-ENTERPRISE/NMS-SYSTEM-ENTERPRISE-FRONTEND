import { ALL_LOGS_COLOR, LOG_SEVERITIES, SOURCES_COLOR, getSeverityColor } from '@/utils/constants/log-management';
import { formatShortDay, formatShortDayTime, formatTime } from '@/utils/time';

const TEXT = '#9ca3af';
const GRID_LINE = 'rgba(255, 255, 255, 0.06)';
const DAY = 24 * 60 * 60 * 1000;

const tooltip = {
  backgroundColor: 'rgba(11, 15, 25, 0.95)',
  borderColor: 'rgba(255, 255, 255, 0.1)',
  textStyle: { color: '#f3f4f6', fontSize: 12 },
};
const WHOLE_NUMBER_AXIS = { type: 'value', min: 0, minInterval: 1 };

/** The numbers of the overview; `field` is the matching line in the timeline of the summary. */
export const LOG_METRICS = [
  { field: 'total', label: 'Total Events', color: ALL_LOGS_COLOR, severities: LOG_SEVERITIES.map(({ value }) => value) },
  { field: 'critical', label: 'Errors & Critical', color: getSeverityColor('critical'), severities: ['emergency', 'alert', 'critical', 'error'] },
  { field: 'warnings', label: 'Warnings', color: getSeverityColor('warning'), severities: ['warning'] },
];

/** How many logs of these severities there are, also those that are not loaded. */
export const countLogs = (summary, severities) =>
  severities.reduce((sum, severity) => sum + (summary?.[`${severity}_logs`] || 0), 0);

export const buildSparklineOption = (timeline, { field, color }) => ({
  grid: { left: 0, right: 0, top: 4, bottom: 2 },
  xAxis: { type: 'category', show: false, boundaryGap: false },
  yAxis: { ...WHOLE_NUMBER_AXIS, show: false },
  series: [
    {
      type: 'line',
      silent: true,
      data: timeline.map((step) => step[field]),
      smooth: true,
      smoothMonotone: 'x',
      showSymbol: false,
      lineStyle: { width: 2, color },
      areaStyle: { color, opacity: 0.1 },
    },
  ],
});

/** How the steps of a time axis are written: the day, the day and the time, or the time only. */
export const getTimeLabelFormatter = (times) => {
  if (times.length < 2) return formatTime;
  if (new Date(times[1]) - new Date(times[0]) >= DAY) return formatShortDay;
  return new Date(times.at(-1)) - new Date(times[0]) >= DAY ? formatShortDayTime : formatTime;
};

export const buildTimelineOption = (timeline) => {
  const times = timeline.map(({ time }) => time);
  const formatLabel = getTimeLabelFormatter(times);
  return {
    tooltip: { ...tooltip, trigger: 'axis' },
    legend: { right: 0, top: 0, itemWidth: 10, itemHeight: 10, icon: 'roundRect', textStyle: { color: TEXT, fontSize: 12 } },
    grid: { left: 4, right: 16, top: 36, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: times.map((time) => formatLabel(time)),
      axisLine: { lineStyle: { color: GRID_LINE } },
      axisTick: { show: false },
      axisLabel: { color: TEXT, fontSize: 11, hideOverlap: true },
    },
    yAxis: {
      ...WHOLE_NUMBER_AXIS,
      splitLine: { lineStyle: { color: GRID_LINE } },
      axisLabel: { color: TEXT, fontSize: 11 },
    },
    series: LOG_METRICS.map(({ field, label: name, color }) => ({
      name,
      type: 'line',
      smooth: true,
      smoothMonotone: 'x',
      showSymbol: timeline.length === 1, // one step alone would draw no line
      itemStyle: { color },
      lineStyle: { width: 2, color },
      areaStyle: { color, opacity: 0.12 },
      data: timeline.map((step) => step[field]),
    })),
  };
};

export const buildSeverityOption = (summary) => {
  const rows = LOG_SEVERITIES.map(({ value, label, color }) => ({
    name: label,
    value: countLogs(summary, [value]),
    itemStyle: { color },
  })).filter((row) => row.value > 0);
  const counts = Object.fromEntries(rows.map((row) => [row.name, row.value]));
  return {
    tooltip: { ...tooltip, trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: {
      orient: 'vertical',
      left: '62%',
      top: 'middle',
      icon: 'circle',
      itemWidth: 9,
      itemHeight: 9,
      textStyle: { color: TEXT, fontSize: 12 },
      formatter: (name) => `${name}  ${counts[name]}`,
    },
    series: [
      {
        name: 'Severity',
        type: 'pie',
        radius: ['58%', '86%'],
        center: ['32%', '50%'],
        minAngle: 4,
        label: { show: false },
        itemStyle: { borderRadius: 4, borderColor: '#0b0f19', borderWidth: 2 },
        data: rows,
      },
    ],
  };
};

export const buildSourcesOption = (topSources, getSourceName) => ({
  tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 4, right: 56, top: 0, bottom: 0, containLabel: true },
  xAxis: { type: 'value', show: false },
  yAxis: {
    type: 'category',
    inverse: true, // the most on top
    data: topSources.map(({ name }) => getSourceName(name)),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: TEXT, fontSize: 12, width: 230, overflow: 'truncate' },
  },
  series: [
    {
      name: 'Logs',
      type: 'bar',
      barWidth: 10,
      itemStyle: { color: SOURCES_COLOR, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: '#f3f4f6', fontWeight: 'bold' },
      data: topSources.map(({ value }) => value),
    },
  ],
});
