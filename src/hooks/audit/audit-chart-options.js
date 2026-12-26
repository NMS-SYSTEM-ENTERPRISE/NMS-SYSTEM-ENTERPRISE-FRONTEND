import {
  ACTION_COLORS,
  EVENTS_COLOR,
  FAILURE_COLOR,
  MODULE_COLORS,
  USER_COLOR,
  formatModuleName,
} from '@/utils/constants/audit';
import { formatShortDay, formatShortDayTime, formatTime } from '@/utils/time';

const TEXT_COLOR = '#9ca3af';
const GRID_LINE_COLOR = 'rgba(255, 255, 255, 0.06)';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(11, 15, 25, 0.95)',
  borderColor: 'rgba(255, 255, 255, 0.1)',
  textStyle: { color: '#f3f4f6', fontSize: 12 },
};
const INTEGER_AXIS = { type: 'value', min: 0, minInterval: 1 };

export const buildSparklineOption = (data, color) => ({
  grid: { left: 0, right: 0, top: 2, bottom: 1 },
  xAxis: { type: 'category', show: false, boundaryGap: false },
  yAxis: { ...INTEGER_AXIS, show: false },
  series: [
    {
      type: 'line',
      silent: true,
      data,
      smooth: true,
      smoothMonotone: 'x',
      showSymbol: false,
      lineStyle: { width: 2, color },
      areaStyle: { color, opacity: 0.1 },
    },
  ],
});

/** The top modules with their colour and share of all events; the rest together as "Other". */
export const calculateModuleShares = (modules, total) => {
  const moduleRows = modules.map(({ name, count }, index) => ({
    label: formatModuleName(name),
    count,
    color: MODULE_COLORS[index % MODULE_COLORS.length],
  }));
  const other = total - modules.reduce((sum, { count }) => sum + count, 0);
  if (other > 0) moduleRows.push({ label: 'Other', count: other, color: '#6b7280' });
  return moduleRows.map((row) => ({ ...row, percent: `${Math.round((row.count / (total || 1)) * 100)}%` }));
};

export const buildModulesOption = (shares) => ({
  tooltip: { ...TOOLTIP_STYLE, trigger: 'item', formatter: '{b}: {c} ({d}%)' },
  series: [
    {
      name: 'Modules',
      type: 'pie',
      radius: ['60%', '88%'],
      minAngle: 4,
      label: { show: false },
      itemStyle: { borderRadius: 4, borderColor: '#0b0f19', borderWidth: 2 },
      data: shares.map(({ label, count, color }) => ({ name: label, value: count, itemStyle: { color } })),
    },
  ],
});

const buildBarsOption = (rows, getColor) => ({
  tooltip: { ...TOOLTIP_STYLE, trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 4, right: 50, top: 0, bottom: 0, containLabel: true },
  xAxis: { type: 'value', show: false },
  yAxis: {
    type: 'category',
    inverse: true, // the most on top
    data: rows.map(({ name }) => name),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: TEXT_COLOR, fontSize: 12, width: 150, overflow: 'truncate' },
  },
  series: [
    {
      name: 'Events',
      type: 'bar',
      barWidth: 10,
      label: { show: true, position: 'right', color: '#f3f4f6', fontWeight: 'bold' },
      data: rows.map(({ name, count }) => ({
        value: count,
        itemStyle: { color: getColor(name), borderRadius: [0, 4, 4, 0] },
      })),
    },
  ],
});

export const buildUsersOption = (users) => buildBarsOption(users, () => USER_COLOR);
export const buildActionsOption = (actions) => buildBarsOption(actions, (name) => ACTION_COLORS[name] || TEXT_COLOR);

/** One point per day; in a short period one per hour, with the day when there is more than one. */
const formatTrendLabel = ({ day, hour }, index, trend) => {
  if (hour == null) return formatShortDay(day);
  const time = `${day}T${String(hour).padStart(2, '0')}:00`;
  return trend[0].day === trend.at(-1).day ? formatTime(time) : formatShortDayTime(time);
};

export const buildTimelineOption = (trend) => ({
  tooltip: { ...TOOLTIP_STYLE, trigger: 'axis' },
  legend: { right: 0, top: 0, itemWidth: 10, itemHeight: 10, icon: 'roundRect', textStyle: { color: TEXT_COLOR, fontSize: 12 } },
  grid: { left: 4, right: 12, top: 32, bottom: 0, containLabel: true },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: trend.map(formatTrendLabel),
    axisLine: { lineStyle: { color: GRID_LINE_COLOR } },
    axisTick: { show: false },
    axisLabel: { color: TEXT_COLOR, fontSize: 11 },
  },
  yAxis: {
    ...INTEGER_AXIS,
    splitLine: { lineStyle: { color: GRID_LINE_COLOR } },
    axisLabel: { color: TEXT_COLOR, fontSize: 11 },
  },
  series: [
    { name: 'All events', field: 'count', color: EVENTS_COLOR },
    { name: 'Failures', field: 'failures', color: FAILURE_COLOR },
  ].map(({ name, field, color }) => ({
    name,
    type: 'line',
    smooth: true,
    smoothMonotone: 'x',
    showSymbol: trend.length === 1, // one point alone would draw no line
    itemStyle: { color },
    lineStyle: { width: 2, color },
    areaStyle: { color, opacity: 0.12 },
    data: trend.map((point) => point[field]),
  })),
});
