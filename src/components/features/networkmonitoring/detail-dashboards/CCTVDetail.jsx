import styles from '@/screens/network-monitoring/detail/styles.module.css';
import * as echarts from '@/lib/echarts';
import { Activity, Cable, Camera, Cpu, Network, Timer, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MdDragIndicator } from 'react-icons/md';
import 'react-grid-layout/css/styles.css';
import { Responsive, WidthProvider } from 'react-grid-layout/legacy';
import 'react-resizable/css/styles.css';

import { useDeviceHistory } from '@/hooks/network-monitoring/useDeviceHistory';
import { buildTimeAxis, buildTimePoints, buildTimeTooltip, hasValues } from '@/utils/network-monitoring/history-chart';
import {
  buildResponsiveLayouts,
  GRID_BREAKPOINTS,
  GRID_COLS,
} from '@/utils/network-monitoring/build-responsive-layouts';
import { formatLatency } from '@/utils/network-monitoring/format-latency';
import { formatDayTime } from '@/utils/time';

const ResponsiveGridLayout = WidthProvider(Responsive);

const LG_LAYOUT = [
  { i: 'camera', x: 0, y: 0, w: 6, h: 4 },
  { i: 'status', x: 6, y: 0, w: 3, h: 4 },
  { i: 'cpu', x: 9, y: 0, w: 3, h: 4 },
  { i: 'network', x: 0, y: 4, w: 6, h: 4 },
  { i: 'streams', x: 6, y: 4, w: 6, h: 4 },
  { i: 'latency', x: 0, y: 8, w: 6, h: 3 },
  { i: 'cpuHistory', x: 6, y: 8, w: 6, h: 3 },
  { i: 'ports', x: 0, y: 11, w: 12, h: 3 },
];

const initialLayouts = buildResponsiveLayouts(LG_LAYOUT);

const STATUS_COLORS = { UP: '#10b981', DOWN: '#ef4444' };
const PORT_STATUS_COLORS = { up: '#10b981', down: '#ef4444', lowerLayerDown: '#ef4444', notPresent: '#ef4444' };
// Cameras write their own clock as '2026/12/26 9:09:04' or '2026-12-26 10:53:1'
const formatCameraClock = (text) => text && formatDayTime(`${text.replaceAll('-', '/')} +0530`, { seconds: true });
const NOT_REPORTED = 'Not reported by the camera';
const NO_CAMERA_DATA = 'The camera has not sent its details yet: they appear after its next SNMP poll';

const GAUGE = {
  type: 'gauge',
  startAngle: 180,
  endAngle: 0,
  radius: '90%',
  center: ['50%', '75%'],
  min: 0,
  max: 100,
  splitNumber: 4,
  axisLine: { lineStyle: { width: 14, color: [[0.6, '#10b981'], [0.85, '#f59e0b'], [1, '#ef4444']] } },
  pointer: { icon: 'path://M12.8,0.7l12,40.1H0.7L12.8,0.7z', length: '12%', width: 12, offsetCenter: [0, '-60%'], itemStyle: { color: 'auto' } },
  axisTick: { show: false },
  splitLine: { show: false },
  axisLabel: { distance: -40, color: '#9ca3af', fontSize: 10 },
  detail: { fontSize: 22, offsetCenter: [0, '15%'], valueAnimation: true, formatter: '{value}%', color: 'inherit', fontWeight: 'bold' },
};

// points: [[time, value], ...] from buildTimePoints (a null point is a gap)
const buildLineOption = ({ points, range, name, color, unit, max }) => ({
  grid: { left: 48, right: 16, top: 16, bottom: 28 },
  tooltip: buildTimeTooltip(unit),
  xAxis: buildTimeAxis(range),
  yAxis: { type: 'value', min: 0, max, axisLabel: { color: '#9ca3af', formatter: `{value} ${unit}` }, splitLine: { lineStyle: { color: '#1f2937' } } },
  series: [{ name, type: 'line', data: points, showSymbol: false, connectNulls: false, lineStyle: { color, width: 2 }, areaStyle: { color, opacity: 0.12 } }],
});

const InfoRow = ({ label, value }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', borderBottom: '1px solid #1f2937', paddingBottom: '8px' }}>
    <span style={{ color: '#9ca3af', fontSize: '0.9rem', whiteSpace: 'nowrap' }}>{label}</span>
    <span style={{ color: '#f3f4f6', fontWeight: 500, fontSize: '0.85rem', textAlign: 'right', wordBreak: 'break-word' }}>{value ?? '-'}</span>
  </div>
);

// Only the rows with a value: a camera that does not report a field shows no empty line for it
const InfoRows = ({ rows }) => {
  const shown = rows.filter(([, value]) => value != null && value !== '');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '16px', height: 'calc(100% - 50px)', overflowY: 'auto' }}>
      {shown.map(([label, value]) => (
        <InfoRow key={label} label={label} value={value} />
      ))}
    </div>
  );
};

const TH = { padding: '8px 4px', fontWeight: 500 };
const TD = { padding: '8px 4px' };

const Empty = ({ text = NOT_REPORTED }) => (
  <div style={{ height: 'calc(100% - 50px)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: '0.85rem', padding: '16px', textAlign: 'center' }}>
    {text}
  </div>
);

const WidgetTitle = ({ icon: Icon, title, color }) => (
  <div className={styles.cardHeader}>
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <div className={`${styles.dragController} drag-handle`}>
        <MdDragIndicator />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', marginLeft: '8px' }}>
        <div
          className={styles.widgetIconBox}
          style={{
            color,
            background: `rgba(${parseInt(color.slice(1, 3), 16)}, ${parseInt(color.slice(3, 5), 16)}, ${parseInt(color.slice(5, 7), 16)}, 0.1)`,
            marginRight: '8px',
          }}
        >
          <Icon size={16} />
        </div>
        <h3 className={styles.widgetTitle}>{title}</h3>
      </div>
    </div>
  </div>
);

// GET /network-monitoring/devices/{ip} (+ /history): every value is what the camera reports
// or what the NMS measured (ping); null: not reported, shown as '-'
const CCTVDetail = ({ data }) => {
  const cpuGaugeRef = useRef(null);
  const latencyRef = useRef(null);
  const cpuHistoryRef = useRef(null);
  const chartsRef = useRef({});
  const [layouts, setLayouts] = useState(initialLayouts);
  const { history, range, error, periodText } = useDeviceHistory(data);
  // The values of the current state say so while the charts show an old period
  const nowText = range ? ' (now)' : '';
  const emptyText = error || (range ? 'No data in the selected period' : undefined);

  const frontendData = data?.frontend_data || {};
  const identity = frontendData.identity || {};
  const sysInfo = frontendData.system_information || {};
  const perf = frontendData.performance_metrics || {};
  const camera = frontendData.camera || {};
  const hasCamera = Boolean(frontendData.camera);
  const network = camera.network || {};
  const streams = camera.streams || [];
  const ports = frontendData.interfaces || [];
  const cpu = perf.cpu_load_percent ?? camera.cpu_percent ?? null;
  const statusColor = STATUS_COLORS[identity.status] || '#64748b';

  const latencies = buildTimePoints(history, 'latency_ms', range);
  const cpuValues = buildTimePoints(history, 'cpu_load_percent', range);
  const hasLatency = hasValues(latencies);
  const hasCpuHistory = hasValues(cpuValues);
  // A record is the average of ping_count pings
  const countPings = (records) => records.reduce((sum, h) => sum + (h.ping_count ?? 1), 0);
  const pings = history.filter((h) => h.status);
  const availability = pings.length
    ? +((countPings(pings.filter((h) => h.status === 'UP')) / countPings(pings)) * 100).toFixed(1)
    : null;
  const historyKey = `${history.length}:${history.length ? history[history.length - 1].time : ''}`;

  useEffect(() => {
    const draw = (key, ref, option) => {
      if (!ref.current) return;
      const chart = echarts.getInstanceByDom(ref.current) || echarts.init(ref.current);
      chart.setOption(option, true);
      chartsRef.current[key] = chart;
    };
    if (cpu != null) {
      draw('cpuGauge', cpuGaugeRef, { series: [{ ...GAUGE, name: 'CPU', data: [{ value: +Number(cpu).toFixed(1) }] }] });
    }
    if (hasLatency) draw('latency', latencyRef, buildLineOption({ points: latencies, range, name: 'Latency', color: '#f59e0b', unit: 'ms' }));
    if (hasCpuHistory) draw('cpuHistory', cpuHistoryRef, buildLineOption({ points: cpuValues, range, name: 'CPU', color: '#06b6d4', unit: '%', max: 100 }));

    const handleResize = () => Object.values(chartsRef.current).forEach((chart) => chart && chart.resize());
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      Object.values(chartsRef.current).forEach((chart) => chart && chart.dispose());
      chartsRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpu, historyKey, range, hasLatency, hasCpuHistory]);

  const onLayoutChange = (currentLayout, allLayouts) => {
    setLayouts(allLayouts);
    setTimeout(() => Object.values(chartsRef.current).forEach((chart) => chart && chart.resize()), 300);
  };

  const mac = network.mac_address || ports.find((p) => p.mac_address)?.mac_address;

  return (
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
      <div key="camera" className={styles.widgetCard}>
        <WidgetTitle icon={Camera} title="Camera Information" color="#3b82f6" />
        {!hasCamera ? (
          <Empty text={NO_CAMERA_DATA} />
        ) : (
          <InfoRows
            rows={[
              ['Camera name', camera.name],
              ['Model', camera.model],
              ['Manufacturer', camera.manufacturer],
              ['Device class', camera.device_class],
              ['Serial number', camera.serial_number],
              ['Firmware', camera.firmware || camera.software_version],
              ['Hardware version', camera.hardware_version],
              ['Video channels', camera.video_channels],
              ['Camera clock', formatCameraClock(camera.device_time)],
            ]}
          />
        )}
      </div>

      <div key="status" className={styles.widgetCard}>
        <WidgetTitle icon={Activity} title="Status" color="#8b5cf6" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', alignItems: 'center', justifyContent: 'center', height: 'calc(100% - 50px)' }}>
          <div style={{ padding: '8px 20px', borderRadius: '20px', border: `1px solid ${statusColor}`, color: statusColor, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: statusColor }} />
            {identity.status || 'UNKNOWN'}
          </div>
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <InfoRow label={`Latency${nowText}`} value={formatLatency(identity.latency_ms)} />
            <InfoRow label={`Availability (${range ? periodText : '24 h'})`} value={availability != null ? `${availability}%` : null} />
            <InfoRow label="Uptime" value={camera.run_time || sysInfo.uptime_days} />
            <InfoRow label="Group" value={identity.group?.length ? identity.group.join(', ') : 'Ungrouped'} />
          </div>
        </div>
      </div>

      <div key="cpu" className={styles.widgetCard}>
        <WidgetTitle icon={Cpu} title={`CPU Utilization${nowText}`} color="#06b6d4" />
        {cpu == null ? <Empty /> : <div ref={cpuGaugeRef} style={{ height: 'calc(100% - 50px)', width: '100%' }} />}
      </div>

      <div key="network" className={styles.widgetCard}>
        <WidgetTitle icon={Network} title="Network Settings" color="#ec4899" />
        <InfoRows
          rows={[
            ['IP address', network.ip_address || data?.device_ip],
            ['Addressing', network.addressing],
            ['Subnet mask', network.subnet_mask],
            ['Gateway', network.gateway],
            ['DNS', [network.dns_primary, network.dns_secondary].filter(Boolean).join(', ')],
            ['MAC address', mac],
            ['Max connections', network.max_connections],
            ['Service ports', (network.ports || []).map((p) => `${p.service} ${p.port}`).join(' · ')],
          ]}
        />
      </div>

      <div key="streams" className={styles.widgetCard}>
        <WidgetTitle icon={Video} title="Video Streams" color="#6366f1" />
        {streams.length === 0 ? (
          <Empty text={hasCamera ? NOT_REPORTED : NO_CAMERA_DATA} />
        ) : (
          <div style={{ height: 'calc(100% - 50px)', overflowY: 'auto', padding: '0 16px 16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ color: '#9ca3af', textAlign: 'left' }}>
                  <th style={TH}>Channel</th>
                  <th style={TH}>Stream</th>
                  <th style={TH}>Codec</th>
                  <th style={TH}>Resolution</th>
                  <th style={TH}>Frame rate</th>
                  <th style={TH}>Bit rate</th>
                </tr>
              </thead>
              <tbody>
                {streams.map((st) => (
                  <tr key={`${st.channel}-${st.stream}`} style={{ borderTop: '1px solid #1f2937', color: '#f3f4f6' }}>
                    <td style={TD}>{st.channel}</td>
                    <td style={TD}>{st.stream}</td>
                    <td style={TD}>{st.codec ?? '-'}</td>
                    <td style={TD}>{st.resolution ?? '-'}</td>
                    <td style={TD}>{st.frame_rate != null ? `${st.frame_rate} fps` : '-'}</td>
                    <td style={TD}>{st.bit_rate_kbps != null ? `${st.bit_rate_kbps} kbit/s` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div key="latency" className={styles.widgetCard}>
        <WidgetTitle icon={Timer} title={`Latency (${periodText})`} color="#f59e0b" />
        {!hasLatency ? <Empty text={error || `No ping replies in the ${periodText}`} /> : <div ref={latencyRef} style={{ height: 'calc(100% - 50px)', width: '100%' }} />}
      </div>

      <div key="cpuHistory" className={styles.widgetCard}>
        <WidgetTitle icon={Cpu} title={`CPU (${periodText})`} color="#06b6d4" />
        {!hasCpuHistory ? <Empty text={emptyText} /> : <div ref={cpuHistoryRef} style={{ height: 'calc(100% - 50px)', width: '100%' }} />}
      </div>

      <div key="ports" className={styles.widgetCard}>
        <WidgetTitle icon={Cable} title="Network Port & Traffic" color="#10b981" />
        {ports.length === 0 ? (
          <Empty />
        ) : (
          <div style={{ height: 'calc(100% - 50px)', overflowY: 'auto', padding: '0 16px 16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ color: '#9ca3af', textAlign: 'left' }}>
                  <th style={{ padding: '8px 4px' }}>Port</th>
                  <th style={{ padding: '8px 4px' }}>Status</th>
                  <th style={{ padding: '8px 4px' }}>Speed</th>
                  <th style={{ padding: '8px 4px' }}>In (now)</th>
                  <th style={{ padding: '8px 4px' }}>Out (now)</th>
                  <th style={{ padding: '8px 4px' }}>Errors (in / out)</th>
                </tr>
              </thead>
              <tbody>
                {ports.map((p) => (
                  <tr key={p.index} style={{ borderTop: '1px solid #1f2937', color: '#f3f4f6' }}>
                    <td style={{ padding: '8px 4px' }}>{p.name || p.description}</td>
                    <td style={{ padding: '8px 4px', color: PORT_STATUS_COLORS[p.oper_status] || '#64748b' }}>{p.oper_status || '-'}</td>
                    <td style={{ padding: '8px 4px' }}>{p.speed || '-'}</td>
                    <td style={{ padding: '8px 4px' }}>{p.in_rate || '-'}</td>
                    <td style={{ padding: '8px 4px' }}>{p.out_rate || '-'}</td>
                    <td style={{ padding: '8px 4px', color: '#9ca3af' }}>
                      {p.in_errors ?? '-'} / {p.out_errors ?? '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ResponsiveGridLayout>
  );
};

export default CCTVDetail;
