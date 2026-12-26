import { dayKey, dayStart, formatShortDay, formatShortDayTime, formatTime } from '@/utils/time';

// Device history charts on a real time axis: every chart of a page covers the same window
// (the range the history API was asked for), points sit at the time they were measured, and
// a stretch without measurements is drawn as a gap instead of being squeezed out.

export const HISTORY_HOURS = 24;
const HOUR_MS = 3600 * 1000;

// A pause between two measurements longer than this many typical steps is a gap
const GAP_STEPS = 5;
const MIN_GAP_MS = 3 * 60 * 1000;
const HISTORY_STEPS = 1000; // the API averages the history into at most this many steps

const getMedianStep = (times) => {
  const steps = [];
  for (let i = 1; i < times.length; i += 1) steps.push(times[i] - times[i - 1]);
  if (!steps.length) return 0;
  steps.sort((a, b) => a - b);
  return steps[Math.floor(steps.length / 2)];
};

// [[time ms, value], ...] of one history field; a null point breaks the line at a gap
export const buildTimePoints = (history, field, range) => {
  const rows = (history || []).map((h) => [new Date(h.time).getTime(), h[field] ?? null]);
  const historyStep = (range ? range.end - range.start : HISTORY_HOURS * HOUR_MS) / HISTORY_STEPS;
  const gap = Math.max(MIN_GAP_MS, Math.max(historyStep, getMedianStep(rows.map(([t]) => t))) * GAP_STEPS);
  const points = [];
  rows.forEach((row, i) => {
    if (i > 0 && row[0] - rows[i - 1][0] > gap) points.push([rows[i - 1][0] + 1, null]);
    points.push(row);
  });
  return points;
};

export const hasValues = (points) => points.some(([, v]) => v != null);

const formatDayLabel = (time) =>
  time === Date.parse(dayStart(dayKey(time))) ? formatShortDay(time) : formatShortDayTime(time);

// The x axis of every history chart: the range { start, end }, or the last HISTORY_HOURS up to now.
// The labels show the day when the range is longer than a day.
export const buildTimeAxis = (range) => {
  const max = range ? range.end : Date.now();
  const min = range ? range.start : max - HISTORY_HOURS * HOUR_MS;
  const formatLabel = max - min > 24 * HOUR_MS ? formatDayLabel : (time) => formatTime(time);
  return {
    type: 'time',
    min,
    max,
    splitNumber: 6,
    axisLabel: { color: '#9ca3af', formatter: formatLabel, hideOverlap: true },
    axisLine: { lineStyle: { color: '#374151' } },
    splitLine: { show: false },
  };
};

// Tooltip of a time-axis chart: date and time, then each series with its unit ('-' for no value)
export const buildTimeTooltip = (unit = '', base = {}) => ({
  trigger: 'axis',
  ...base,
  formatter: (params) => {
    const list = Array.isArray(params) ? params : [params];
    if (!list.length) return '';
    const lines = list.map((p) => {
      const v = Array.isArray(p.value) ? p.value[1] : p.value;
      return `${p.marker}${p.seriesName}: ${v == null ? '-' : `${v}${unit ? ` ${unit}` : ''}`}`;
    });
    const t = Array.isArray(list[0].value) ? list[0].value[0] : list[0].axisValue;
    return [formatShortDayTime(t), ...lines].join('<br/>');
  },
});
