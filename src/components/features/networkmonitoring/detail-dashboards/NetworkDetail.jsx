import styles from '@/screens/network-monitoring/detail/styles.module.css';
import * as echarts from '@/lib/echarts';
import { useEffect, useMemo, useRef, useState } from 'react';
import 'react-grid-layout/css/styles.css';
import { Responsive, WidthProvider } from 'react-grid-layout/legacy';
import { MdDragIndicator } from 'react-icons/md';
import 'react-resizable/css/styles.css';

import { useDeviceHistory } from '@/hooks/network-monitoring/useDeviceHistory';
import {
  buildResponsiveLayouts,
  GRID_BREAKPOINTS,
  GRID_COLS,
} from '@/utils/network-monitoring/build-responsive-layouts';
import { formatLatency } from '@/utils/network-monitoring/format-latency';
import { formatPortLoad, formatPortSpeed, getPortStatus, getPortTypeName, PORT_STATUS_COLORS } from '@/utils/network-monitoring/port-format';
import { buildTimeAxis, buildTimePoints, buildTimeTooltip } from '@/utils/network-monitoring/history-chart';
import { formatShortDayTime } from '@/utils/time';

// The names come from the device: they must not be read as HTML
const { encodeHTML } = echarts.format;

const ResponsiveGridLayout = WidthProvider(Responsive);

// --- Dynamic Chart Rendering Engine ---
// We initialize state inside the component using the `data` prop.

const LG_LAYOUT = [
  { i: 'avail', x: 0, y: 0, w: 6, h: 3 },
  { i: 'ifAvail', x: 6, y: 0, w: 6, h: 3 },
  { i: 'heatmap', x: 0, y: 3, w: 12, h: 3 },
  { i: 'latency', x: 0, y: 6, w: 4, h: 3 },
  { i: 'cpu', x: 4, y: 6, w: 4, h: 3 },
  { i: 'memory', x: 8, y: 6, w: 4, h: 3 },
  { i: 'downtime', x: 0, y: 9, w: 4, h: 3 },
  { i: 'traffic', x: 4, y: 9, w: 4, h: 3 },
  { i: 'packets', x: 8, y: 9, w: 4, h: 3 },
];

const initialLayouts = buildResponsiveLayouts(LG_LAYOUT);

const formatDuration = (seconds) => {
  const totalSec = Math.round(seconds);
  if (totalSec < 60) return `${totalSec} s`;
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMin = mins % 60;
    return remMin > 0 ? `${hrs} h ${remMin} m` : `${hrs} h`;
  }
  return remSec > 0 ? `${mins} m ${remSec} s` : `${mins} m`;
};

// Time the device did not answer pings: each DOWN record lasts until the next record (the last
// one until the end of the range), and DOWN records in a row are one outage
const getOutages = (history, end) => {
  const outages = [];
  let activeOutage = null;
  history.forEach((record, idx) => {
    if (record.status === 'DOWN') {
      const recordEnd = new Date(history[idx + 1]?.time ?? end);
      if (activeOutage) activeOutage.end = recordEnd;
      else activeOutage = { start: new Date(record.time), end: recordEnd };
    } else if (activeOutage) {
      outages.push(activeOutage);
      activeOutage = null;
    }
  });
  if (activeOutage) outages.push(activeOutage);
  return outages;
};

// The order is the status number of the heatmap
const PORT_STATUSES = ['Up', 'Down', 'Unknown'];

const buildDowntimeRows = ({ history, range, error }, device) => {
  if (error) return [{ device, window: error, time: '–' }];
  if (!history.length) return range ? [{ device, window: 'No data in the selected period', time: '–' }] : [];
  if (!history.some((record) => record.status)) {
    return [{ device, window: `No ping data in ${range ? 'the selected period' : 'last 24h'}`, time: '–' }];
  }
  const outages = getOutages(history, range ? range.end : Date.now());
  if (!outages.length) {
    return [{ device, window: `No downtime in ${range ? 'the selected period' : 'last 24h'}`, time: '0 m' }];
  }
  const formatOutageTime = (time) => formatShortDayTime(time, { seconds: true });
  return outages.map(({ start, end }) => ({
    device,
    window: `${formatOutageTime(start)} → ${formatOutageTime(end)}`,
    time: formatDuration(Math.max(0, (end - start) / 1000)),
  }));
};

const NetworkDetail = ({ data }) => {
  // Chart Refs
  const availabilityRef = useRef(null);
  const heatmapRef = useRef(null);
  const latencyRef = useRef(null);
  const cpuRef = useRef(null);
  const memoryRef = useRef(null);
  const trafficRef = useRef(null);
  const packetsRef = useRef(null);

  // Chart Instances
  const chartsRef = useRef({});

  const [layouts, setLayouts] = useState(initialLayouts);
  const { history, range, error } = useDeviceHistory(data);
  // The widgets with the current state say so while the others show an old period
  const nowText = range ? ' (now)' : '';
  const deviceLabel = data?.frontend_data?.identity?.name || data?.device_ip;
  const downtimeRows = useMemo(
    () => buildDowntimeRows({ history, range, error }, deviceLabel),
    [history, range, error, deviceLabel]
  );

  const initChart = (ref, option) => {
    if (ref.current) {
      const chart = echarts.init(ref.current);
      chart.setOption(option);
      return chart;
    }
    return null;
  };

  useEffect(() => {
    const commonTooltip = {
      trigger: 'axis',
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      borderColor: '#333',
      textStyle: { color: '#fff' },
    };

    const commonGrid = {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    };

    // Process Dynamic Data
    const interfaces = data?.frontend_data?.interfaces || [];
    const interfaceSummary = data?.frontend_data?.interface_summary || {};
    const totalIfaces = interfaceSummary.total_interfaces || interfaces.length;
    const countPorts = (status) => interfaces.filter((i) => getPortStatus(i.oper_status) === status).length;
    const upIfaces = interfaceSummary.interfaces_up ?? countPorts('Up');
    const downIfaces = interfaceSummary.interfaces_down ?? countPorts('Down');
    const unknownIfaces = interfaceSummary.interfaces_unknown ?? countPorts('Unknown');

    const availabilityData = [
      { value: upIfaces, name: 'Up', itemStyle: { color: '#22c55e' } },
      { value: downIfaces, name: 'Down', itemStyle: { color: '#ef4444' } },
      ...(unknownIfaces ? [{ value: unknownIfaces, name: 'Unknown', itemStyle: { color: PORT_STATUS_COLORS.Unknown } }] : []),
    ];
    const maxCols = 24;
    const numCols = Math.min(maxCols, totalIfaces || 1);
    const numRows = Math.ceil((totalIfaces || 1) / numCols);

    const heatmapData = [];
    interfaces.forEach((iface, idx) => {
      const col = idx % numCols;
      const row = Math.floor(idx / numCols);
      heatmapData.push([col, row, PORT_STATUSES.indexOf(getPortStatus(iface.oper_status))]);
    });

    const interfaceAvailabilityData = [
      { label: 'Down', value: downIfaces, color: '#ef4444' },
      { label: 'Up', value: upIfaces, color: '#22c55e' },
      ...(unknownIfaces ? [{ label: 'Unknown', value: unknownIfaces, color: PORT_STATUS_COLORS.Unknown }] : []),
    ];


    // [time, value] at the time each value was measured; a value the device did not report
    // is null and a stretch without measurements is a gap, never 0
    const latencyData = buildTimePoints(history, 'latency_ms', range);
    const packetLossData = buildTimePoints(history, 'packet_loss', range);
    const cpuData = buildTimePoints(history, 'cpu_load_percent', range);
    const memoryData = buildTimePoints(history, 'memory_consumption_percent', range);

    // Busiest ports now (rate between the device's two latest SNMP walks), Mbps
    const busiestPorts = interfaces
      .filter((p) => p.in_bps != null || p.out_bps != null)
      .sort((a, b) => (b.in_bps || 0) + (b.out_bps || 0) - (a.in_bps || 0) - (a.out_bps || 0))
      .slice(0, 6);
    const toMbps = (bps) => (bps != null ? +(bps / 1e6).toFixed(2) : null);
    const interfaceTrafficData = {
      categories: busiestPorts.map((p) => p.name || p.description),
      series: [
        { name: 'In (Mbps)', data: busiestPorts.map((p) => toMbps(p.in_bps)), color: '#3b82f6' },
        { name: 'Out (Mbps)', data: busiestPorts.map((p) => toMbps(p.out_bps)), color: '#22c55e' },
      ],
    };

    // 1. Network Device Availability (Donut)
    chartsRef.current.availability = initChart(availabilityRef, {
      tooltip: { trigger: 'item' },
      series: [
        {
          name: 'Availability',
          type: 'pie',
          radius: ['60%', '80%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          label: {
            show: true,
            position: 'center',
            formatter: `Total\n${totalIfaces}`,
            fontSize: 20,
            fontWeight: 'bold',
            color: '#fff',
            lineHeight: 30,
          },
          labelLine: { show: false },
          data: availabilityData,
        },
      ],
    });

    // 2. Network Heatmap (Hexagonal)
    const renderHexagon = (params, api) => {
      var xValue = api.value(0);
      var yValue = api.value(1);
      var point = api.coord([xValue, yValue]);
      var size = api.size([1, 1]);
      var width = size[0];
      var height = size[1];

      if (yValue % 2 !== 0) {
        point[0] = point[0] + width / 2;
      }

      var r = (Math.min(width, height) / 2) * 0.95;

      var points = [];
      for (var i = 0; i < 6; i++) {
        var angle = (Math.PI / 3) * i;
        points.push([
          point[0] + r * Math.cos(angle),
          point[1] + r * Math.sin(angle),
        ]);
      }

      return {
        type: 'polygon',
        shape: { points: points },
        style: { fill: api.visual('color'), stroke: '#1f2937', lineWidth: 1 },
      };
    };

    chartsRef.current.heatmap = initChart(heatmapRef, {
      tooltip: {
        position: (point, params, dom, rect, size) => {
          // Smart positioning to avoid viewport cutoff
          let x = point[0] + 10;
          let y = point[1] - size.contentSize[1] - 10;

          // Check if tooltip goes off-screen and adjust
          const viewportWidth = window.innerWidth;
          const viewportHeight = window.innerHeight;

          // Right edge check
          if (x + size.contentSize[0] > viewportWidth - 20) {
            x = viewportWidth - size.contentSize[0] - 20;
          }

          // Left edge check
          if (x < 20) {
            x = 20;
          }

          // Top edge check - if goes above, put below cursor
          if (y < 20) {
            y = point[1] + 10;
          }

          // Bottom edge check
          if (y + size.contentSize[1] > viewportHeight - 20) {
            y = viewportHeight - size.contentSize[1] - 20;
          }

          return [x, y];
        },
        backgroundColor: 'rgba(0, 0, 0, 0.95)',
        borderColor: 'rgba(255, 255, 255, 0.15)',
        borderWidth: 1,
        textStyle: { color: '#fff', fontSize: 12 },
        padding: [10, 14],
        formatter: (params) => {
          if (!params.value) return '';
          const col = params.value[0];
          const row = params.value[1];

          // Calculate port index
          const portIdx = row * numCols + col;
          const iface = interfaces[portIdx];

          if (!iface) {
            return `<div style="padding: 4px 0;">Port ${portIdx + 1}: No Data</div>`;
          }

          const status = getPortStatus(iface.oper_status);
          const statusColor = PORT_STATUS_COLORS[status];

          return `
            <div style="min-width: 200px;">
              <div style="font-weight: bold; margin-bottom: 8px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px;">
                Port Information
              </div>
              <div style="margin: 6px 0;">
                <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Port:</span>
                <span style="color: #fff; font-weight: 500;">${encodeHTML(iface.name || iface.description || `Port ${portIdx + 1}`)}</span>
              </div>
              <div style="margin: 6px 0;">
                <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Status:</span>
                <span style="color: ${statusColor}; font-weight: 600;">${status.toUpperCase()}</span>
              </div>
              ${iface.ip_address
              ? `<div style="margin: 6px 0;">
                <span style="color: #9ca3af; min-width: 50px; display: inline-block;">IP:</span>
                <span style="color: #3b82f6;">${encodeHTML(iface.ip_address)}</span>
              </div>`
              : ''
            }
              ${iface.mac_address
              ? `<div style="margin: 6px 0;">
                <span style="color: #9ca3af; min-width: 50px; display: inline-block;">MAC:</span>
                <span style="color: #fff; font-size: 11px; font-family: monospace;">${encodeHTML(iface.mac_address)}</span>
              </div>`
              : ''
            }
              ${iface.port_type
              ? `<div style="margin: 6px 0;">
                <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Type:</span>
                <span style="color: #fff;">${encodeHTML(getPortTypeName(iface.port_type))}</span>
              </div>`
              : ''
            }
              ${formatPortSpeed(iface)
              ? `<div style="margin: 6px 0;">
                <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Speed:</span>
                <span style="color: #fff;">${formatPortSpeed(iface)}</span>
              </div>`
              : ''
            }
              <div style="margin: 6px 0; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 6px;">
                <div style="margin: 4px 0;">
                  <span style="color: #9ca3af; min-width: 50px; display: inline-block;">IN:</span>
                  <span style="color: #3b82f6; font-weight: 500;">${formatPortLoad(iface.in_rate, iface.in_percent)}</span>
                </div>
                <div style="margin: 4px 0;">
                  <span style="color: #9ca3af; min-width: 50px; display: inline-block;">OUT:</span>
                  <span style="color: #22c55e; font-weight: 500;">${formatPortLoad(iface.out_rate, iface.out_percent)}</span>
                </div>
              </div>
            </div>
          `;
        },
      },
      grid: { top: 20, bottom: 20, left: 20, right: 20 },
      // Each port centred in its cell (boundaryGap), rows evenly spaced; one spare column
      // when there is more than one row, because odd rows are shifted half a cell right
      xAxis: {
        show: false,
        type: 'category',
        data: Array.from({ length: numCols + (numRows > 1 ? 1 : 0) }, (_, i) => i),
        boundaryGap: true,
      },
      yAxis: {
        show: false,
        type: 'category',
        data: Array.from({ length: numRows }, (_, i) => i),
        boundaryGap: true,
        inverse: true,
      },
      visualMap: {
        min: 0,
        max: PORT_STATUSES.length - 1,
        calculable: false,
        show: false,
        inRange: { color: PORT_STATUSES.map((status) => PORT_STATUS_COLORS[status]) },
      },
      series: [
        {
          type: 'custom',
          renderItem: renderHexagon,
          data: heatmapData,
          animation: false,
        },
      ],
    });

    // 3. Network Device Latency: too many points for bars;
    // a line coloured by threshold (green up to 30 ms, yellow, orange, red above 80 ms)
    chartsRef.current.latency = initChart(latencyRef, {
      tooltip: buildTimeTooltip('ms', commonTooltip),
      grid: commonGrid,
      xAxis: buildTimeAxis(range),
      yAxis: {
        type: 'value',
        min: 0,
        minInterval: 1,
        axisLabel: { color: '#9ca3af', formatter: '{value} ms' },
        splitLine: { lineStyle: { color: '#374151', type: 'dashed' } },
      },
      visualMap: {
        show: false,
        dimension: 1,
        pieces: [
          { lte: 30, color: '#22c55e' },
          { gt: 30, lte: 50, color: '#eab308' },
          { gt: 50, lte: 80, color: '#f97316' },
          { gt: 80, color: '#ef4444' },
        ],
      },
      series: [
        {
          name: 'Latency',
          type: 'line',
          data: latencyData,
          showSymbol: false,
          connectNulls: false,
          lineStyle: { width: 1.5 },
          areaStyle: { opacity: 0.1 },
        },
      ],
    });

    // 4. CPU Usage Over Time (Line instead of Pie to show history correctly)
    chartsRef.current.cpu = initChart(cpuRef, {
      tooltip: buildTimeTooltip('%', commonTooltip),
      grid: commonGrid,
      xAxis: buildTimeAxis(range),
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: '#9ca3af' },
        splitLine: { lineStyle: { color: '#374151', type: 'dashed' } },
      },
      series: [
        {
          name: 'CPU Usage',
          type: 'line',
          data: cpuData,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(249, 115, 22, 0.8)' },
              { offset: 1, color: 'rgba(249, 115, 22, 0.05)' },
            ]),
          },
          itemStyle: { color: '#f97316' },
          lineStyle: { width: 2 },
          showSymbol: false,
          smooth: true,
        },
      ],
    });

    // 5. Memory Usage Over Time (Line instead of Bar to show history)
    chartsRef.current.memory = initChart(memoryRef, {
      tooltip: buildTimeTooltip('%', commonTooltip),
      grid: commonGrid,
      xAxis: buildTimeAxis(range),
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: '#9ca3af' },
        splitLine: { lineStyle: { color: '#374151', type: 'dashed' } },
      },
      series: [
        {
          name: 'Memory Usage',
          type: 'line',
          data: memoryData,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(249, 115, 22, 0.8)' },
              { offset: 1, color: 'rgba(249, 115, 22, 0.05)' },
            ]),
          },
          itemStyle: { color: '#f97316' },
          lineStyle: { width: 2 },
          showSymbol: false,
          smooth: true,
        },
      ],
    });

    // 6. Interface Traffic Utilization (Stacked Bar)
    chartsRef.current.traffic = initChart(trafficRef, {
      tooltip: commonTooltip,
      grid: commonGrid,
      xAxis: {
        type: 'category',
        data: interfaceTrafficData.categories,
        axisLabel: { color: '#9ca3af' },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#9ca3af' },
        splitLine: { lineStyle: { color: '#374151', type: 'dashed' } },
      },
      series: interfaceTrafficData.series.map((s) => ({
        name: s.name,
        type: 'bar',
        stack: 'total',
        data: s.data,
        itemStyle: { color: s.color },
        barWidth: '40%',
      })),
    });

    // 7. Packet loss of the pings over time
    chartsRef.current.packets = initChart(packetsRef, {
      tooltip: buildTimeTooltip('%', commonTooltip),
      grid: commonGrid,
      xAxis: buildTimeAxis(range),
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { color: '#9ca3af', formatter: '{value} %' },
        splitLine: { lineStyle: { color: '#374151', type: 'dashed' } },
      },
      series: [
        {
          name: 'Packet loss',
          type: 'line',
          data: packetLossData,
          itemStyle: { color: '#ef4444' },
          lineStyle: { width: 2 },
          showSymbol: false,
        },
      ],
    });

    // Attach dynamic stats to refs so they can be read by render function if needed
    chartsRef.current.interfaceAvailabilityData = interfaceAvailabilityData;
    chartsRef.current.heatmapStats = { up: upIfaces, down: downIfaces, unknown: unknownIfaces };

    const handleResize = () => {
      Object.values(chartsRef.current).forEach((item) => {
        if (item && typeof item.resize === 'function') item.resize();
      });
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      Object.values(chartsRef.current).forEach((chart) => {
        if (chart && typeof chart.dispose === 'function') chart.dispose();
      });
    };
  }, [data, history, range]);

  // Helper for small gauges/donuts
  const renderSmallGauge = (item, size = 80) => {
    const radius = size / 2 - 5;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (100 / 100) * circumference; // Full circle for now

    return (
      <div
        className={styles.smallGaugeItem}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div style={{ position: 'relative', width: size, height: size }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#374151"
              strokeWidth="6"
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={item.color}
              strokeWidth="6"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={0}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              fontSize: '18px',
              fontWeight: 'bold',
              color: item.color,
            }}
          >
            {item.value}
          </div>
        </div>
        <span style={{ fontSize: '12px', color: '#9ca3af', marginTop: '4px' }}>
          {item.label}
        </span>
      </div>
    );
  };

  const onLayoutChange = (currentLayout, allLayouts) => {
    setLayouts(allLayouts);
    setTimeout(() => {
      Object.values(chartsRef.current).forEach((item) => {
        if (item && typeof item.resize === 'function') item.resize();
      });
    }, 300);
  };

  const sysInfo = data?.frontend_data?.system_information || {};
  const perf = data?.frontend_data?.performance_metrics || {};
  const ifSummary = data?.frontend_data?.interface_summary || {};
  const totalIfacesCard = ifSummary.total_interfaces ?? (data?.frontend_data?.interfaces?.length || 0);
  const upIfacesCard = ifSummary.interfaces_up ?? 0;
  const downIfacesCard = ifSummary.interfaces_down ?? 0;
  const unknownIfacesCard = ifSummary.interfaces_unknown ?? 0;

  const formatUptime = (days) => {
    if (days === null || days === undefined) return '—';
    const num = Number(days);
    if (Number.isNaN(num)) return String(days);
    if (num < 1) return `${Math.round(num * 24)}h`;
    const d = Math.floor(num);
    const h = Math.round((num - d) * 24);
    return h > 0 ? `${d}d ${h}h` : `${d}d`;
  };

  const switchDetails = [
    { label: 'Vendor', value: sysInfo.vendor || '—' },
    { label: 'Model', value: sysInfo.model || '—' },
    { label: 'Firmware', value: sysInfo.version ? `v${sysInfo.version}` : '—' },
    { label: 'MAC Address', value: sysInfo.mac_address || '—', mono: true },
    { label: 'Uptime', value: formatUptime(sysInfo.uptime_days) },
    { label: `Latency${nowText}`, value: perf.latency_ms != null ? formatLatency(perf.latency_ms) : '—' },
    { label: `CPU Load${nowText}`, value: perf.cpu_load_percent != null ? `${perf.cpu_load_percent}%` : '—' },
    { label: `Memory Usage${nowText}`, value: perf.memory_consumption_percent != null ? `${perf.memory_consumption_percent}%` : '—' },
    { label: `Bandwidth In${nowText}`, value: perf.total_bandwidth_in || '—' },
    { label: `Bandwidth Out${nowText}`, value: perf.total_bandwidth_out || '—' },
    { label: `Interfaces${nowText}`, value: `${upIfacesCard} Up / ${downIfacesCard} Down${unknownIfacesCard ? ` / ${unknownIfacesCard} Unknown` : ''} (${totalIfacesCard})` },
    { label: 'Location', value: sysInfo.location || '—' },
  ];

  return (
    <>
      <div
        className={styles.widgetCard}
        style={{
          height: 'auto',
          minHeight: 'unset',
          flexShrink: 0,
          marginBottom: '16px',
          padding: '16px 20px',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '14px 24px',
          }}
        >
          {switchDetails.map((item) => (
            <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--color-text-secondary, #94a3b8)',
                }}
              >
                {item.label}
              </span>
              <span
                title={String(item.value)}
                style={{
                  fontSize: '13px',
                  fontWeight: 500,
                  color: 'var(--color-text-primary, #f1f5f9)',
                  fontFamily: item.mono ? 'monospace' : 'inherit',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--color-danger)' }}>
          The charts over time have no data: {error}
        </p>
      )}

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
    >
      <div key="avail" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>Network Device Availability{nowText}</h3>
          </div>
        </div>
        <div ref={availabilityRef} className={styles.chartContainer}></div>
      </div>

      <div key="heatmap" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>Network Heatmap{nowText}</h3>
          </div>
          <div style={{ display: 'flex', gap: '8px', fontSize: '10px' }}>
            <span style={{ color: '#ef4444' }}>
              {chartsRef.current?.heatmapStats?.down || 0} Down
            </span>
            <span style={{ color: '#22c55e' }}>
              {chartsRef.current?.heatmapStats?.up || 0} Up
            </span>
            {chartsRef.current?.heatmapStats?.unknown > 0 && (
              <span style={{ color: PORT_STATUS_COLORS.Unknown }}>
                {chartsRef.current.heatmapStats.unknown} Unknown
              </span>
            )}
          </div>
        </div>
        <div ref={heatmapRef} className={styles.chartContainer}></div>
      </div>

      <div key="ifAvail" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>Interface Availability{nowText}</h3>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-around',
            alignItems: 'center',
            height: '100%',
          }}
        >
          {(chartsRef.current?.interfaceAvailabilityData || []).map(
            (item, idx) => (
              <div key={idx}>{renderSmallGauge(item)}</div>
            )
          )}
        </div>
      </div>

      <div key="latency" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>Network Device Latency</h3>
          </div>
        </div>
        <div ref={latencyRef} className={styles.chartContainer}></div>
      </div>

      <div key="cpu" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>CPU Usage Trend</h3>
          </div>
        </div>
        <div ref={cpuRef} className={styles.chartContainer}></div>
      </div>

      <div key="memory" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>Memory Usage Trend</h3>
          </div>
        </div>
        <div ref={memoryRef} className={styles.chartContainer}></div>
      </div>

      <div key="downtime" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>Network Device Downtime</h3>
          </div>
        </div>
        <div className={styles.tableContainer}>
          <table className={styles.dataTable}>
            <thead>
              <tr>
                <th>Device</th>
                <th>From → To</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {downtimeRows.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ color: '#0ea5e9' }}>{row.device}</td>
                  <td style={{ color: row.time === '0 m' ? '#22c55e' : 'inherit' }}>{row.window}</td>
                  <td>{row.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div key="traffic" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>
              Busiest Interfaces (Mbps, now)
            </h3>
          </div>
        </div>
        <div ref={trafficRef} className={styles.chartContainer}></div>
      </div>

      <div key="packets" className={styles.widgetCard}>
        <div className={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div className={`${styles.dragController} drag-handle`}>
              <MdDragIndicator />
            </div>
            <h3 className={styles.widgetTitle}>
              Packet Loss (%)
            </h3>
          </div>
        </div>
        <div ref={packetsRef} className={styles.chartContainer}></div>
      </div>
      </ResponsiveGridLayout>
    </>
  );
};

export default NetworkDetail;
