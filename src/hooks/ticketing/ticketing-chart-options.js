import { TICKET_STATUSES } from '@/utils/constants/ticketing';

const CREATED_COLOR = '#22d3ee';
const WORKLOAD_COLOR = '#a78bfa';
const TEXT = '#9ca3af';
const GRID_LINE = 'rgba(255, 255, 255, 0.06)';
const CLOSED_COLOR = TICKET_STATUSES.find(({ id }) => id === 'closed').color;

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

export const buildStatusPieOption = (counts, total) => ({
  tooltip: { trigger: 'item' },
  title: {
    text: String(total),
    subtext: 'TOTAL',
    left: 'center',
    top: '34%',
    itemGap: 4,
    textStyle: { color: '#f3f4f6', fontSize: 24, fontWeight: 'bold' },
    subtextStyle: { color: TEXT, fontSize: 10, fontWeight: 'bold' },
  },
  series: [
    {
      name: 'Status',
      type: 'pie',
      radius: ['68%', '90%'],
      minAngle: 6, // one ticket among hundreds can still be seen
      label: { show: false },
      itemStyle: { borderColor: '#0b0f19', borderWidth: 2 },
      data: TICKET_STATUSES.filter(({ id }) => counts[id] > 0).map(({ id, label, color }) => ({
        name: label,
        value: counts[id],
        itemStyle: { color },
      })),
    },
  ],
});

export const buildPerDayOption = (timeline) => ({
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  legend: { right: 0, top: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: TEXT, fontSize: 12 } },
  grid: { left: 4, right: 4, top: 34, bottom: 0, containLabel: true },
  xAxis: {
    type: 'category',
    data: timeline.map(({ day }) =>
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
    { name: 'Created', field: 'created', color: CREATED_COLOR },
    { name: 'Closed', field: 'finished', color: CLOSED_COLOR },
  ].map(({ name, field, color }) => ({
    name,
    type: 'bar',
    barMaxWidth: 14,
    itemStyle: { color, borderRadius: [3, 3, 0, 0] },
    data: timeline.map((day) => day[field]),
  })),
});

export const buildTechWorkloadOption = (workload) => ({
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 4, right: 40, top: 4, bottom: 4, containLabel: true },
  xAxis: { ...wholeNumbers, show: false },
  yAxis: {
    type: 'category',
    inverse: true, // the most tickets on top
    data: workload.map(({ name }) => name),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: TEXT, fontSize: 12, width: 120, overflow: 'truncate' },
  },
  series: [
    {
      name: 'Tickets to do',
      type: 'bar',
      barMaxWidth: 14,
      itemStyle: { color: WORKLOAD_COLOR, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: '#fff', fontWeight: 'bold' },
      data: workload.map(({ count }) => count),
    },
  ],
});
