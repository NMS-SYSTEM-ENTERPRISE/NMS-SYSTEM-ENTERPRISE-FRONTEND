const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// An alert has the same colour in every chart
const ALERT_COLORS = {
  'Device Down': '#ef4444',
  'High CPU Utilization': '#f97316',
  'Elevated CPU Utilization': '#eab308',
  'High Memory Utilization': '#a855f7',
  'Elevated Memory Utilization': '#6366f1',
};
const OTHER_COLORS = ['#06b6d4', '#10b981', '#3b82f6', '#ec4899', '#84cc16', '#14b8a6', '#d946ef', '#64748b'];

const alertColors = (names) => {
  const others = names.filter((name) => !ALERT_COLORS[name]);
  return (name) => ALERT_COLORS[name] || OTHER_COLORS[others.indexOf(name) % OTHER_COLORS.length];
};

export const dayLabel = (day) =>
  new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

const tooltip = () => ({
  backgroundColor: cssVar('--color-bg-primary'),
  borderColor: cssVar('--color-border'),
  textStyle: { color: cssVar('--color-text-primary'), fontSize: 11 },
});

const legend = () => ({
  type: 'scroll',
  textStyle: { color: cssVar('--color-text-muted'), fontSize: 11 },
  itemWidth: 10,
  itemHeight: 10,
  icon: 'circle',
});

const dayAxes = (days, unit) => {
  const line = { color: cssVar('--color-border') };
  const label = { color: cssVar('--color-text-muted'), fontSize: 10 };
  return {
    grid: { left: 8, right: 8, bottom: 28, top: unit ? 28 : 12, containLabel: true },
    xAxis: { type: 'category', data: days.map(dayLabel), axisLine: { lineStyle: line }, axisLabel: label },
    yAxis: {
      type: 'value', minInterval: 1, name: unit, nameTextStyle: label,
      splitLine: { lineStyle: { ...line, type: 'dashed' } }, axisLabel: label,
    },
  };
};

/** Share of each alert name: [{ name, count }] */
export const classificationOption = (classification) => {
  const color = alertColors(classification.map((item) => item.name).sort());
  return {
    tooltip: { ...tooltip(), trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { ...legend(), bottom: 0 },
    series: [{
      type: 'pie',
      radius: ['50%', '76%'],
      center: ['50%', '44%'],
      itemStyle: { borderRadius: 4, borderColor: cssVar('--color-bg-primary'), borderWidth: 2 },
      label: { show: false },
      data: classification.map(({ name, count }) => ({ name, value: count, itemStyle: { color: color(name) } })),
    }],
  };
};

/** Alerts opened per day, one stacked bar per alert name: [{ day, counts: { name: count } }] */
export const perDayOption = (perDay, classification) => {
  const names = classification.map((item) => item.name);
  const color = alertColors([...names].sort());
  return {
    tooltip: { ...tooltip(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...legend(), bottom: 0 },
    ...dayAxes(perDay.map((item) => item.day)),
    series: names.map((name) => ({
      name, type: 'bar', stack: 'total', barMaxWidth: 32, itemStyle: { color: color(name) },
      data: perDay.map((item) => item.counts[name] || 0),
    })),
  };
};

/** One value per day */
export const dailyOption = (days, values, { name, color, unit }) => ({
  tooltip: { ...tooltip(), trigger: 'axis', axisPointer: { type: 'shadow' } },
  ...dayAxes(days, unit),
  series: [{
    name, type: 'bar', barMaxWidth: 32, data: values, itemStyle: { color, borderRadius: [4, 4, 0, 0] },
  }],
});
