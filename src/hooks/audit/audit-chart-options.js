import {
  ACTION_COLORS,
  EVENTS_COLOR,
  FAILURE_COLOR,
  MODULE_COLORS,
  USER_COLOR,
  moduleLabel,
} from '@/utils/constants/audit';

const TEXT = '#9ca3af';
const GRID_LINE = 'rgba(255, 255, 255, 0.06)';

const tooltip = {
  backgroundColor: 'rgba(11, 15, 25, 0.95)',
  borderColor: 'rgba(255, 255, 255, 0.1)',
  textStyle: { color: '#f3f4f6', fontSize: 12 },
};
const wholeNumbers = { type: 'value', min: 0, minInterval: 1 };

export const buildSparklineOption = (data, color) => ({
  grid: { left: 0, right: 0, top: 2, bottom: 1 },
  xAxis: { type: 'category', show: false, boundaryGap: false },
  yAxis: { ...wholeNumbers, show: false },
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
export const moduleShares = (modules, total) => {
  const shown = modules.map(({ name, count }, index) => ({
    label: moduleLabel(name),
    count,
    color: MODULE_COLORS[index % MODULE_COLORS.length],
  }));
  const other = total - modules.reduce((sum, { count }) => sum + count, 0);
  if (other > 0) shown.push({ label: 'Other', count: other, color: '#6b7280' });
  return shown.map((row) => ({ ...row, percent: `${Math.round((row.count / (total || 1)) * 100)}%` }));
};

export const buildModulesOption = (shares) => ({
  tooltip: { ...tooltip, trigger: 'item', formatter: '{b}: {c} ({d}%)' },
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

const buildBarsOption = (rows, colorOf) => ({
  tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 4, right: 50, top: 0, bottom: 0, containLabel: true },
  xAxis: { type: 'value', show: false },
  yAxis: {
    type: 'category',
    inverse: true, // the most on top
    data: rows.map(({ name }) => name),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: TEXT, fontSize: 12, width: 150, overflow: 'truncate' },
  },
  series: [
    {
      name: 'Events',
      type: 'bar',
      barWidth: 10,
      label: { show: true, position: 'right', color: '#f3f4f6', fontWeight: 'bold' },
      data: rows.map(({ name, count }) => ({
        value: count,
        itemStyle: { color: colorOf(name), borderRadius: [0, 4, 4, 0] },
      })),
    },
  ],
});

export const buildUsersOption = (users) => buildBarsOption(users, () => USER_COLOR);
export const buildActionsOption = (actions) => buildBarsOption(actions, (name) => ACTION_COLORS[name] || TEXT);

export const buildTimelineOption = (trend) => ({
  tooltip: { ...tooltip, trigger: 'axis' },
  legend: { right: 0, top: 0, itemWidth: 10, itemHeight: 10, icon: 'roundRect', textStyle: { color: TEXT, fontSize: 12 } },
  grid: { left: 4, right: 12, top: 32, bottom: 0, containLabel: true },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: trend.map(({ day }) =>
      new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })),
    axisLine: { lineStyle: { color: GRID_LINE } },
    axisTick: { show: false },
    axisLabel: { color: TEXT, fontSize: 11 },
  },
  yAxis: {
    ...wholeNumbers,
    splitLine: { lineStyle: { color: GRID_LINE } },
    axisLabel: { color: TEXT, fontSize: 11 },
  },
  series: [
    { name: 'All events', field: 'count', color: EVENTS_COLOR },
    { name: 'Failures', field: 'failures', color: FAILURE_COLOR },
  ].map(({ name, field, color }) => ({
    name,
    type: 'line',
    smooth: true,
    smoothMonotone: 'x',
    showSymbol: trend.length === 1, // one day alone would draw no line
    itemStyle: { color },
    lineStyle: { width: 2, color },
    areaStyle: { color, opacity: 0.12 },
    data: trend.map((day) => day[field]),
  })),
});
