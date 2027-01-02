import styles from '@/screens/network-monitoring/detail/styles.module.css';
import * as echarts from '@/lib/echarts';
import { useEffect, useMemo, useRef, useState } from 'react';
import 'react-grid-layout/css/styles.css';
import { Responsive, WidthProvider } from 'react-grid-layout/legacy';
import { MdDragIndicator } from 'react-icons/md';
import 'react-resizable/css/styles.css';

import { useDeviceHistory } from '@/hooks/network-monitoring/useDeviceHistory';
import { buildTimeAxis, buildTimePoints, buildTimeTooltip, hasValues } from '@/utils/network-monitoring/history-chart';
import { getBatteryColor, formatRuntime, getLoadColor, formatWithUnit } from '@/utils/network-monitoring/ups-format';
import {
  buildResponsiveLayouts,
  GRID_BREAKPOINTS,
  GRID_COLS,
} from '@/utils/network-monitoring/build-responsive-layouts';

const ResponsiveGridLayout = WidthProvider(Responsive);

// Summary cards, always shown
const CARDS = ['battery_charge', 'load_capacity', 'status', 'readings'];

// Trend charts of the history. A chart is shown only when the UPS reports at
// least one of its values, so a UPS that sends more (or fewer) values gets more (or fewer)
// charts. minSpan: the smallest range of the y axis, so a change of one device step (e.g.
// 0.18 V of battery voltage) is drawn as the small change it is, not as a full-height swing.
const TRENDS = [
  {
    key: 'ac_voltage', title: 'AC Voltage', unit: 'V', minSpan: 40, digits: 0,
    series: [
      { field: 'input_voltage', name: 'Input', color: '#3b82f6' },
      { field: 'output_voltage', name: 'Output', color: '#22c55e' },
    ],
  },
  {
    key: 'battery_voltage', title: 'Battery Voltage (DC)', unit: 'V', minSpan: 4, digits: 1, step: true,
    series: [{ field: 'battery_voltage', name: 'Battery', color: '#f97316', area: true }],
  },
  {
    key: 'battery_load', title: 'Battery Charge & Output Load', unit: '%', fixed: [0, 100], digits: 0,
    series: [
      { field: 'battery_charge_percent', name: 'Battery charge', color: '#22c55e' },
      { field: 'output_load_percent', name: 'Output load', color: '#3b82f6' },
    ],
  },
  {
    key: 'battery_temperature', title: 'Battery Temperature', unit: '°C', minSpan: 10, digits: 0,
    series: [{ field: 'battery_temperature', name: 'Temperature', color: '#ef4444', area: true }],
  },
  {
    key: 'frequency', title: 'Frequency', unit: 'Hz', minSpan: 2, digits: 1,
    series: [
      { field: 'input_frequency', name: 'Input', color: '#3b82f6' },
      { field: 'output_frequency', name: 'Output', color: '#22c55e' },
    ],
  },
];

// Cards in one row of four, then the charts two per row (a last chart alone takes the row)
const buildLayouts = (trends) => buildResponsiveLayouts([
  ...CARDS.map((i, n) => ({ i, x: n * 3, y: 0, w: 3, h: 3 })),
  ...trends.map((t, n) => {
    const alone = n === trends.length - 1 && n % 2 === 0;
    return { i: t.key, x: alone ? 0 : (n % 2) * 6, y: 3 + Math.floor(n / 2) * 3, w: alone ? 12 : 6, h: 3 };
  }),
]);

const BATTERY_STATUS = { normal: 'Normal', low: 'Low', depleted: 'Depleted', unknown: 'Unknown' };
const BATTERY_STATUS_COLOR = { normal: '#22c55e', low: '#f59e0b', depleted: '#ef4444' };

const TOOLTIP_BASE = { backgroundColor: 'rgba(0, 0, 0, 0.8)', borderColor: '#333', textStyle: { color: '#fff' } };
const GRID = { left: 8, right: 16, top: 32, bottom: 4, containLabel: true };

// y bound that keeps at least minSpan between min and max, centred on the data and
// rounded to a quarter of minSpan, so the axis ends on whole steps (e.g. 210 V, 39 V)
const buildAxisBound = (minSpan, side) => ({ min, max }) => {
  const span = max - min;
  const pad = Math.max(span * 0.1, (minSpan - span) / 2);
  const step = minSpan / 4;
  return side === 'min' ? Math.floor((min - pad) / step) * step : Math.ceil((max + pad) / step) * step;
};

const buildTrendOption = (trend, history, range) => {
  const yAxis = {
    type: 'value',
    splitNumber: 4,
    splitLine: { lineStyle: { color: '#374151', type: 'dashed' } },
    axisLabel: { color: '#9ca3af', formatter: (v) => `${+v.toFixed(trend.digits)} ${trend.unit}` },
  };
  if (trend.fixed) {
    [yAxis.min, yAxis.max] = trend.fixed;
    yAxis.interval = (trend.fixed[1] - trend.fixed[0]) / 4;
  }
  else Object.assign(yAxis, { min: buildAxisBound(trend.minSpan, 'min'), max: buildAxisBound(trend.minSpan, 'max') });

  const series = trend.series
    .map((s) => ({ ...s, points: buildTimePoints(history, s.field, range) }))
    .filter((s) => hasValues(s.points));

  return {
    tooltip: buildTimeTooltip(trend.unit, TOOLTIP_BASE),
    legend: series.length > 1
      ? { data: series.map((s) => s.name), textStyle: { color: '#ccc' }, top: 0, icon: 'roundRect', itemHeight: 4 }
      : undefined,
    grid: GRID,
    xAxis: buildTimeAxis(range),
    yAxis,
    series: series.map((s) => ({
      name: s.name,
      type: 'line',
      data: s.points,
      step: trend.step ? 'end' : false,
      showSymbol: false,
      connectNulls: false,
      lineStyle: { width: 1.5, color: s.color },
      itemStyle: { color: s.color },
      areaStyle: s.area ? { color: s.color, opacity: 0.08 } : undefined,
    })),
  };
};

const buildRingOption = (name, value, color) => ({
  tooltip: { formatter: `${name}: ${value == null ? '-' : `${value}%`}` },
  series: [{
    name,
    type: 'pie',
    radius: ['70%', '85%'],
    center: ['50%', '50%'],
    silent: value == null,
    label: { show: true, position: 'center', formatter: value == null ? '-' : `${value}%`, fontSize: 30, fontWeight: 'bold', color: '#fff' },
    labelLine: { show: false },
    data: [
      { value: value ?? 0, name, itemStyle: { color } },
      { value: 100 - (value ?? 0), name: 'Rest', itemStyle: { color: 'rgba(255,255,255,0.05)' }, label: { show: false } },
    ],
  }],
});

const InfoRow = ({ label, value, color }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid #1f2937', paddingBottom: '6px' }}>
    <span style={{ color: '#9ca3af', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>{label}</span>
    <span style={{ color: color || '#f3f4f6', fontWeight: 600, fontSize: '0.85rem', textAlign: 'right' }}>{value}</span>
  </div>
);

// Only the rows the UPS reports: no empty line for a value it does not send
const InfoRows = ({ rows }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 16px', height: '100%', overflowY: 'auto' }}>
    {rows.filter((r) => r.value != null && r.value !== '').map((r) => <InfoRow key={r.label} {...r} />)}
  </div>
);

const Widget = ({ title, children }) => (
  <>
    <div className={`${styles.widgetHeader} drag-handle`}>
      <span>{title}</span>
      <MdDragIndicator className={styles.dragIcon} />
    </div>
    <div className={styles.widgetBody}>{children}</div>
  </>
);

// Draws itself: the grid adds the trend widgets one render after the history has arrived
const TrendChart = ({ trend, history, range }) => {
  const elementRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    chartRef.current = echarts.init(elementRef.current);
    const observer = new ResizeObserver(() => chartRef.current.resize());
    observer.observe(elementRef.current);
    return () => {
      observer.disconnect();
      chartRef.current.dispose();
    };
  }, []);

  useEffect(() => {
    chartRef.current.setOption(buildTrendOption(trend, history, range), true);
  }, [trend, history, range]);

  return <div ref={elementRef} style={{ width: '100%', height: '100%' }} />;
};

const UPSDetail = ({ data }) => {
  const batteryRef = useRef(null);
  const loadRef = useRef(null);
  const chartsRef = useRef({});

  const { history, range, error, periodText } = useDeviceHistory(data);
  // The cards with the current state say so while the charts show an old period
  const nowText = range ? ' (now)' : '';

  const ups = data?.frontend_data?.ups_metrics || {};
  const charge = ups.battery_charge_percent ?? null;
  const load = ups.output_load_percent ?? null;

  // The trend charts this UPS has data for
  const trends = useMemo(
    () => TRENDS.filter((t) => t.series.some((s) => history.some((h) => h[s.field] != null))),
    [history],
  );
  const trendKeys = trends.map((t) => t.key).join(',');
  // The layout follows the charts shown. A layout the grid reports back (after a drag or
  // resize) is kept for that set of charts, and only when it really differs: storing every
  // report as a new object makes the grid report again, an endless render loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const defaultLayouts = useMemo(() => buildLayouts(trends), [trendKeys]);
  const [savedLayouts, setSavedLayouts] = useState(null);
  const layouts = savedLayouts && savedLayouts.key === trendKeys ? savedLayouts.layouts : defaultLayouts;

  useEffect(() => {
    const draw = (key, el, option) => {
      if (!el) return;
      const chart = echarts.getInstanceByDom(el) || echarts.init(el);
      chart.setOption(option, true);
      chartsRef.current[key] = chart;
    };

    draw('battery', batteryRef.current, buildRingOption('Battery charge', charge, getBatteryColor(charge)));
    draw('load', loadRef.current, buildRingOption('Output load', load, getLoadColor(load)));

    const handleResize = () => Object.values(chartsRef.current).forEach((chart) => chart && chart.resize());
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      Object.values(chartsRef.current).forEach((chart) => chart && chart.dispose());
      chartsRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const onLayoutChange = (_layout, allLayouts) => {
    setSavedLayouts((prev) => {
      const current = prev && prev.key === trendKeys ? prev.layouts : defaultLayouts;
      return JSON.stringify(current) === JSON.stringify(allLayouts) ? prev : { key: trendKeys, layouts: allLayouts };
    });
    setTimeout(() => {
      Object.values(chartsRef.current).forEach((chart) => chart && chart.resize());
    }, 200);
  };

  const status = ups.battery_status;
  const alarms = ups.alarms_present;
  const inputRange = ups.input_voltage_min != null && ups.input_voltage_max != null
    ? `${formatWithUnit(ups.input_voltage_min, 'V')} – ${formatWithUnit(ups.input_voltage_max, 'V')}`
    : null;

  return (
    <div className={styles.detailContainer}>
      <ResponsiveGridLayout
        className="layout"
        layouts={layouts}
        breakpoints={GRID_BREAKPOINTS}
        cols={GRID_COLS}
        rowHeight={100}
        margin={[16, 16]}
        containerPadding={[0, 0]}
        compactType="vertical"
        onLayoutChange={onLayoutChange}
        draggableHandle=".drag-handle"
        isResizable={true}
      >
        <div key="battery_charge" className={styles.widgetCard}>
          <Widget title={`Battery Charge${nowText}`}>
            <div ref={batteryRef} style={{ width: '100%', height: '100%' }} />
          </Widget>
        </div>

        <div key="load_capacity" className={styles.widgetCard}>
          <Widget title={`Output Load${nowText}`}>
            <div ref={loadRef} style={{ width: '100%', height: '100%' }} />
          </Widget>
        </div>

        <div key="status" className={styles.widgetCard}>
          <Widget title={`Status${nowText}`}>
            <InfoRows rows={[
              { label: 'Battery', value: status ? BATTERY_STATUS[status] || status : null, color: BATTERY_STATUS_COLOR[status] },
              { label: 'Est. runtime', value: formatRuntime(ups.battery_minutes_remaining) },
              { label: 'Active alarms', value: alarms ?? null, color: alarms > 0 ? '#ef4444' : '#22c55e' },
              { label: 'Battery temperature', value: formatWithUnit(ups.battery_temperature, '°C') },
              { label: 'Battery voltage', value: formatWithUnit(ups.battery_voltage, 'V', 2) },
            ]} />
          </Widget>
        </div>

        <div key="readings" className={styles.widgetCard}>
          <Widget title={`Input / Output${nowText}`}>
            <InfoRows rows={[
              { label: 'Input voltage', value: formatWithUnit(ups.input_voltage, 'V') },
              { label: 'Input range (recorded)', value: inputRange },
              { label: 'Input frequency', value: formatWithUnit(ups.input_frequency, 'Hz') },
              { label: 'Output voltage', value: formatWithUnit(ups.output_voltage, 'V') },
              { label: 'Output frequency', value: formatWithUnit(ups.output_frequency, 'Hz') },
            ]} />
          </Widget>
        </div>

        {trends.map((t) => (
          <div key={t.key} className={styles.widgetCard}>
            <Widget title={`${t.title} (${periodText})`}>
              <TrendChart trend={t} history={history} range={range} />
            </Widget>
          </div>
        ))}
      </ResponsiveGridLayout>
      {(range || error) && !trends.length && (
        <p style={{ color: '#9ca3af', fontSize: '0.85rem', textAlign: 'center', padding: '32px' }}>
          {error || 'No UPS values in the selected period'}
        </p>
      )}
    </div>
  );
};

export default UPSDetail;
