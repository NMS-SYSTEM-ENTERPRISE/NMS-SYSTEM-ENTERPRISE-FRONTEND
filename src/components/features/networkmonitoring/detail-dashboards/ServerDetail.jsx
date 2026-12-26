import styles from '@/screens/network-monitoring/detail/styles.module.css';
import * as echarts from '@/lib/echarts';
import { Activity, Cpu, HardDrive, Network, Info, Server, Cable } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MdMemory, MdDragIndicator } from 'react-icons/md';
import 'react-grid-layout/css/styles.css';
import { Responsive, WidthProvider } from 'react-grid-layout/legacy';
import 'react-resizable/css/styles.css';

import {
  buildResponsiveLayouts,
  GRID_BREAKPOINTS,
  GRID_COLS,
} from '@/utils/network-monitoring/build-responsive-layouts';
import { formatLatency } from '@/utils/network-monitoring/format-latency';

const ResponsiveGridLayout = WidthProvider(Responsive);

const LG_LAYOUT = [
  { i: 'sysInfo', x: 0, y: 0, w: 7, h: 4 },
  { i: 'status', x: 7, y: 0, w: 5, h: 4 },
  { i: 'cpu', x: 0, y: 4, w: 4, h: 3 },
  { i: 'memory', x: 4, y: 4, w: 4, h: 3 },
  { i: 'bandwidth', x: 8, y: 4, w: 4, h: 3 },
  { i: 'storage', x: 0, y: 7, w: 12, h: 4 },
  { i: 'processors', x: 0, y: 11, w: 12, h: 3 },
  { i: 'ports', x: 0, y: 14, w: 12, h: 4 },
];

const initialLayouts = buildResponsiveLayouts(LG_LAYOUT);

const STATUS_COLORS = { UP: '#10b981', DOWN: '#ef4444' };
const PORT_STATUS_COLORS = { up: '#10b981', down: '#ef4444', lowerLayerDown: '#ef4444', notPresent: '#ef4444' };
const getLoadColor = (pct) => (pct > 85 ? '#ef4444' : pct > 70 ? '#f59e0b' : '#10b981');
const NOT_REPORTED = 'Not reported by the device';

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
  pointer: {
    icon: 'path://M12.8,0.7l12,40.1H0.7L12.8,0.7z',
    length: '12%',
    width: 12,
    offsetCenter: [0, '-60%'],
    itemStyle: { color: 'auto' },
  },
  axisTick: { show: false },
  splitLine: { show: false },
  axisLabel: { distance: -40, color: '#9ca3af', fontSize: 10 },
  detail: { fontSize: 22, offsetCenter: [0, '15%'], valueAnimation: true, formatter: '{value}%', color: 'inherit', fontWeight: 'bold' },
};

const InfoRow = ({ label, value }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', borderBottom: '1px solid #1f2937', paddingBottom: '8px' }}>
    <span style={{ color: '#9ca3af', fontSize: '0.9rem', whiteSpace: 'nowrap' }}>{label}</span>
    <span style={{ color: '#f3f4f6', fontWeight: 500, fontSize: '0.85rem', textAlign: 'right', wordBreak: 'break-word' }}>{value ?? '-'}</span>
  </div>
);

const Empty = ({ text = NOT_REPORTED }) => (
  <div style={{ height: 'calc(100% - 50px)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: '0.85rem', padding: '16px', textAlign: 'center' }}>
    {text}
  </div>
);

// GET /network-monitoring/devices/{ip}: every value is what the device reports (null: not reported)
const ServerDetail = ({ data }) => {
  const cpuGaugeRef = useRef(null);
  const memoryGaugeRef = useRef(null);
  const processorChartRef = useRef(null);
  const chartsRef = useRef({});
  const [layouts, setLayouts] = useState(initialLayouts);

  const frontendData = data?.frontend_data || {};
  const identity = frontendData.identity || {};
  const sysInfo = frontendData.system_information || {};
  const perf = frontendData.performance_metrics || {};
  const storage = frontendData.storage || [];
  const hardware = frontendData.hardware || {};
  const processors = hardware.processors || [];
  const ports = frontendData.interfaces || [];
  const processorLoads = processors.map((p) => p.load_percent).join(','); // effect key: redraw only on new values
  const loadAverage = hardware.load_average
    ? ['1min', '5min', '15min'].map((w) => hardware.load_average[w] ?? '-').join(' / ')
    : null;
  const cpuLoad = perf.cpu_load_percent ?? null;
  const memLoad = perf.memory_consumption_percent ?? null;

  useEffect(() => {
    const drawGauge = (ref, name, value) => {
      if (!ref.current || value == null) return null;
      const chart = echarts.getInstanceByDom(ref.current) || echarts.init(ref.current);
      chart.setOption({ series: [{ ...GAUGE, name, data: [{ value: +value.toFixed(1) }] }] });
      return chart;
    };
    chartsRef.current.cpuGauge = drawGauge(cpuGaugeRef, 'CPU', cpuLoad);
    chartsRef.current.memoryGauge = drawGauge(memoryGaugeRef, 'Memory', memLoad);
    if (processorChartRef.current && processors.length > 0) {
      const chart = echarts.getInstanceByDom(processorChartRef.current) || echarts.init(processorChartRef.current);
      chart.setOption({
        grid: { left: 40, right: 16, top: 16, bottom: 28 },
        tooltip: { trigger: 'axis', formatter: (p) => `${p[0].name}: ${p[0].value ?? '-'}%` },
        xAxis: { type: 'category', data: processors.map((_, n) => `CPU ${n}`), axisLabel: { color: '#9ca3af', fontSize: 10 } },
        yAxis: { type: 'value', min: 0, max: 100, axisLabel: { color: '#9ca3af', formatter: '{value}%' }, splitLine: { lineStyle: { color: '#1f2937' } } },
        series: [{
          type: 'bar',
          data: processors.map((p) => ({ value: p.load_percent, itemStyle: { color: getLoadColor(p.load_percent ?? 0) } })),
        }],
      });
      chartsRef.current.processors = chart;
    }

    const handleResize = () => Object.values(chartsRef.current).forEach((chart) => chart && chart.resize());
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      Object.values(chartsRef.current).forEach((chart) => chart && chart.dispose());
      chartsRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpuLoad, memLoad, processorLoads]);

  const onLayoutChange = (currentLayout, allLayouts) => {
    setLayouts(allLayouts);
    setTimeout(() => Object.values(chartsRef.current).forEach((chart) => chart && chart.resize()), 300);
  };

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

  const statusColor = STATUS_COLORS[identity.status] || '#64748b';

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
      <div key="sysInfo" className={styles.widgetCard}>
        <WidgetTitle icon={Info} title="System Information" color="#3b82f6" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '16px', height: 'calc(100% - 50px)', overflowY: 'auto' }}>
          <InfoRow label="Host" value={sysInfo.sys_name || identity.name || data?.device_name} />
          <InfoRow label="IP Address" value={data?.device_ip} />
          <InfoRow label="OS / Description" value={sysInfo.os_info} />
          <InfoRow label="Uptime" value={sysInfo.uptime_days} />
          <InfoRow label="Location" value={sysInfo.location} />
          <InfoRow label="Contact" value={sysInfo.contact} />
          <InfoRow label="CPU cores" value={hardware.cpu_cores} />
          <InfoRow label="Memory (total)" value={hardware.memory_total} />
          <InfoRow label="Load average (1 / 5 / 15 min)" value={loadAverage} />
          <InfoRow label="Processes" value={sysInfo.processes} />
          <InfoRow label="Logged-in users" value={sysInfo.users} />
        </div>
      </div>

      <div key="status" className={styles.widgetCard}>
        <WidgetTitle icon={Activity} title="Status & Grouping" color="#8b5cf6" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px', alignItems: 'center', justifyContent: 'center', height: 'calc(100% - 50px)' }}>
          <div
            style={{
              padding: '10px 24px',
              borderRadius: '20px',
              border: `1px solid ${statusColor}`,
              color: statusColor,
              fontWeight: 'bold',
              fontSize: '1.1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: statusColor }} />
            {identity.status || 'UNKNOWN'}
          </div>
          <div style={{ color: '#9ca3af', fontSize: '0.85rem' }}>
            Latency: {formatLatency(identity.latency_ms)}
          </div>
          {sysInfo.nms_host && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#3b82f6', fontSize: '0.8rem' }}>
              <Server size={14} /> This NMS server (monitored automatically)
            </div>
          )}
          {identity.group?.length > 0 && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
              {identity.group.map((g) => (
                <span key={g} style={{ padding: '4px 10px', backgroundColor: '#1f2937', borderRadius: '4px', fontSize: '0.75rem', color: '#d1d5db', border: '1px solid #374151' }}>
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div key="cpu" className={styles.widgetCard}>
        <WidgetTitle icon={Cpu} title="CPU Utilization" color="#06b6d4" />
        {cpuLoad == null ? <Empty /> : <div ref={cpuGaugeRef} style={{ height: 'calc(100% - 50px)', width: '100%' }} />}
      </div>

      <div key="memory" className={styles.widgetCard}>
        <WidgetTitle icon={MdMemory} title="Memory Utilization" color="#f59e0b" />
        {memLoad == null ? <Empty /> : <div ref={memoryGaugeRef} style={{ height: 'calc(100% - 50px)', width: '100%' }} />}
      </div>

      <div key="bandwidth" className={styles.widgetCard}>
        <WidgetTitle icon={Network} title="Traffic (now)" color="#10b981" />
        <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100% - 50px)', justifyContent: 'center', gap: '20px', padding: '16px' }}>
          <InfoRow label="Traffic In" value={perf.total_bandwidth_in} />
          <InfoRow label="Traffic Out" value={perf.total_bandwidth_out} />
        </div>
      </div>

      <div key="storage" className={styles.widgetCard}>
        <WidgetTitle icon={HardDrive} title="Memory & Disks" color="#a855f7" />
        {storage.length === 0 ? (
          <Empty />
        ) : (
          <div style={{ height: 'calc(100% - 50px)', overflowY: 'auto', padding: '0 16px 16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ color: '#9ca3af', textAlign: 'left' }}>
                  <th style={{ padding: '8px 4px' }}>Name</th>
                  <th style={{ padding: '8px 4px' }}>Kind</th>
                  <th style={{ padding: '8px 4px' }}>Size</th>
                  <th style={{ padding: '8px 4px' }}>Used</th>
                  <th style={{ padding: '8px 4px', width: '30%' }}>Used %</th>
                </tr>
              </thead>
              <tbody>
                {storage.map((s) => (
                  <tr key={s.index} style={{ borderTop: '1px solid #1f2937', color: '#f3f4f6' }}>
                    <td style={{ padding: '8px 4px' }}>{s.description || `#${s.index}`}</td>
                    <td style={{ padding: '8px 4px', color: '#9ca3af' }}>{s.kind}</td>
                    <td style={{ padding: '8px 4px' }}>{s.size}</td>
                    <td style={{ padding: '8px 4px' }}>{s.used}</td>
                    <td style={{ padding: '8px 4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ flex: 1, height: '6px', background: '#1f2937', borderRadius: '3px' }}>
                          <div
                            style={{
                              width: `${Math.min(s.used_percent, 100)}%`,
                              height: '100%',
                              borderRadius: '3px',
                              background: s.used_percent > 85 ? '#ef4444' : s.used_percent > 70 ? '#f59e0b' : '#10b981',
                            }}
                          />
                        </div>
                        <span>{s.used_percent}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div key="processors" className={styles.widgetCard}>
        <WidgetTitle icon={Cpu} title={`Load per CPU${processors.length ? ` (${processors.length})` : ''}`} color="#06b6d4" />
        {processors.length === 0 ? <Empty /> : <div ref={processorChartRef} style={{ height: 'calc(100% - 50px)', width: '100%' }} />}
      </div>

      <div key="ports" className={styles.widgetCard}>
        <WidgetTitle icon={Cable} title="Network Ports" color="#10b981" />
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
                  <th style={{ padding: '8px 4px' }}>MAC</th>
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
                    <td style={{ padding: '8px 4px', color: '#9ca3af' }}>{p.mac_address || '-'}</td>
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

export default ServerDetail;
