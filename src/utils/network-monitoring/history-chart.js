// Device history charts on a real time axis: every chart of a page covers the same window
// (the hours the history API was asked for), points sit at the time they were measured, and
// a stretch without measurements is drawn as a gap instead of being squeezed out.

export const HISTORY_HOURS = 24;

// A pause between two measurements longer than this many typical steps is a gap
const GAP_STEPS = 5;
const MIN_GAP_MS = 3 * 60 * 1000;

const typicalStep = (times) => {
  const steps = [];
  for (let i = 1; i < times.length; i += 1) steps.push(times[i] - times[i - 1]);
  if (!steps.length) return 0;
  steps.sort((a, b) => a - b);
  return steps[Math.floor(steps.length / 2)];
};

// [[time ms, value], ...] of one history field; a null point breaks the line at a gap
export const timePoints = (history, field) => {
  const rows = (history || []).map((h) => [new Date(h.time).getTime(), h[field] ?? null]);
  const gap = Math.max(MIN_GAP_MS, typicalStep(rows.map(([t]) => t)) * GAP_STEPS);
  const points = [];
  rows.forEach((row, i) => {
    if (i > 0 && row[0] - rows[i - 1][0] > gap) points.push([rows[i - 1][0] + 1, null]);
    points.push(row);
  });
  return points;
};

export const hasValues = (points) => points.some(([, v]) => v != null);

const pad = (n) => String(n).padStart(2, '0');
const clock = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dateClock = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${clock(ms)}`;
};

// The x axis of every history chart: the last `hours` up to now
export const timeAxis = (hours = HISTORY_HOURS, labelColor = '#9ca3af') => {
  const max = Date.now();
  return {
    type: 'time',
    min: max - hours * 3600 * 1000,
    max,
    splitNumber: 6,
    axisLabel: { color: labelColor, formatter: (v) => clock(v), hideOverlap: true },
    axisLine: { lineStyle: { color: '#374151' } },
    splitLine: { show: false },
  };
};

// Tooltip of a time-axis chart: date and time, then each series with its unit ('-' for no value)
export const timeTooltip = (unit = '', base = {}) => ({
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
    return [dateClock(t), ...lines].join('<br/>');
  },
});
