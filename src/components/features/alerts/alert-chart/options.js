import { dayKey, formatShortDay, formatShortDayTime, formatTime } from '@/utils/time';

const getCssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// An alert has the same colour in every chart
const ALERT_COLORS = {
  'Device Down': '#ef4444',
  'High CPU Utilization': '#f97316',
  'Elevated CPU Utilization': '#eab308',
  'High Memory Utilization': '#a855f7',
  'Elevated Memory Utilization': '#6366f1',
};
const OTHER_COLORS = ['#06b6d4', '#10b981', '#3b82f6', '#ec4899', '#84cc16', '#14b8a6', '#d946ef', '#64748b'];

const createColorGetter = (names) => {
  const others = names.filter((name) => !ALERT_COLORS[name]);
  return (name) => ALERT_COLORS[name] || OTHER_COLORS[others.indexOf(name) % OTHER_COLORS.length];
};

/** The steps of a chart are days ('2026-12-24') or, in a short period, hours (a time) */
export const isHourly = (steps) => steps[0]?.length > 10;

export const formatChartSteps = (steps) => {
  if (!isHourly(steps)) return steps.map((step) => formatShortDay(step));
  const isOneDay = dayKey(steps[0]) === dayKey(steps.at(-1));
  return steps.map((step) => (isOneDay ? formatTime(step) : formatShortDayTime(step)));
};

const buildTooltip = () => ({
  backgroundColor: getCssVar('--color-bg-primary'),
  borderColor: getCssVar('--color-border'),
  textStyle: { color: getCssVar('--color-text-primary'), fontSize: 11 },
});

const buildLegend = () => ({
  type: 'scroll',
  textStyle: { color: getCssVar('--color-text-muted'), fontSize: 11 },
  itemWidth: 10,
  itemHeight: 10,
  icon: 'circle',
});

const buildAxes = (steps, unit) => {
  const line = { color: getCssVar('--color-border') };
  const label = { color: getCssVar('--color-text-muted'), fontSize: 10 };
  return {
    grid: { left: 8, right: 8, bottom: 28, top: unit ? 28 : 12, containLabel: true },
    xAxis: { type: 'category', data: formatChartSteps(steps), axisLine: { lineStyle: line }, axisLabel: label },
    yAxis: {
      type: 'value', minInterval: 1, name: unit, nameTextStyle: label,
      splitLine: { lineStyle: { ...line, type: 'dashed' } }, axisLabel: label,
    },
  };
};

/** Share of each alert name: [{ name, count }] */
export const buildClassificationOption = (classification) => {
  const getColor = createColorGetter(classification.map((item) => item.name).sort());
  return {
    tooltip: { ...buildTooltip(), trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { ...buildLegend(), bottom: 0 },
    series: [{
      type: 'pie',
      radius: ['50%', '76%'],
      center: ['50%', '44%'],
      itemStyle: { borderRadius: 4, borderColor: getCssVar('--color-bg-primary'), borderWidth: 2 },
      label: { show: false },
      data: classification.map(({ name, count }) => ({ name, value: count, itemStyle: { color: getColor(name) } })),
    }],
  };
};

/** Alerts opened per day or hour, one stacked bar per alert name: [{ day, counts: { name: count } }] */
export const buildPerDayOption = (perDay, classification) => {
  const names = classification.map((item) => item.name);
  const getColor = createColorGetter([...names].sort());
  return {
    tooltip: { ...buildTooltip(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...buildLegend(), bottom: 0 },
    ...buildAxes(perDay.map((item) => item.day)),
    series: names.map((name) => ({
      name, type: 'bar', stack: 'total', barMaxWidth: 32, itemStyle: { color: getColor(name) },
      data: perDay.map((item) => item.counts[name] || 0),
    })),
  };
};

/** One value per day or hour */
export const buildBarOption = (steps, values, { name, color, unit }) => ({
  tooltip: { ...buildTooltip(), trigger: 'axis', axisPointer: { type: 'shadow' } },
  ...buildAxes(steps, unit),
  series: [{
    name, type: 'bar', barMaxWidth: 32, data: values, itemStyle: { color, borderRadius: [4, 4, 0, 0] },
  }],
});
