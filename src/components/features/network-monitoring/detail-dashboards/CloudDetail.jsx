import styles from '@/screens/network-monitoring/detail/styles.module.css';
import { useState } from 'react';
import 'react-grid-layout/css/styles.css';
import { Responsive, WidthProvider } from 'react-grid-layout/legacy';
import { FiActivity, FiCpu, FiDatabase, FiHardDrive, FiLayers, FiServer, FiShare2 } from 'react-icons/fi';
import { MdDragIndicator } from 'react-icons/md';
import 'react-resizable/css/styles.css';
import { NoDataFound } from '@/components/ui/no-data-found';
import {
  buildResponsiveLayouts,
  GRID_BREAKPOINTS,
  GRID_COLS,
} from '@/utils/network-monitoring/build-responsive-layouts';

const ResponsiveGridLayout = WidthProvider(Responsive);

const STATS = [
  { id: 'stat1', label: 'Total EC2 Instances', icon: FiServer, color: '#0ea5e9' },
  { id: 'stat2', label: 'Total RDS Instances', icon: FiDatabase, color: '#eab308' },
  { id: 'stat3', label: 'Total S3 Bucket Size', icon: FiHardDrive, color: '#22c55e' },
  { id: 'stat4', label: 'Total ELB Instances', icon: FiShare2, color: '#3b82f6' },
  { id: 'stat5', label: 'DynamoDB Tables', icon: FiActivity, color: '#f97316' },
  { id: 'stat6', label: 'Application ELB Instances', icon: FiLayers, color: '#a855f7' },
];

const WIDGETS = [
  { id: 'heatmap', title: 'Health Overview', icon: FiActivity },
  { id: 'cloudWatch', title: 'AWS Cloud Watch Overview' },
  { id: 'cpu', title: 'Total EC2 CPU Usage', icon: FiCpu },
  { id: 'topEC2', title: 'Top 5 EC2 Instances by I/O' },
  { id: 'network', title: 'AWS Network In/Out', icon: FiShare2 },
];

const LG_LAYOUT = [
  { i: 'stat1', x: 0, y: 0, w: 2, h: 1 },
  { i: 'stat2', x: 2, y: 0, w: 2, h: 1 },
  { i: 'stat3', x: 4, y: 0, w: 2, h: 1 },
  { i: 'stat4', x: 6, y: 0, w: 2, h: 1 },
  { i: 'stat5', x: 8, y: 0, w: 2, h: 1 },
  { i: 'stat6', x: 10, y: 0, w: 2, h: 1 },
  { i: 'heatmap', x: 0, y: 1, w: 8, h: 3 },
  { i: 'cloudWatch', x: 8, y: 1, w: 4, h: 3 },
  { i: 'cpu', x: 0, y: 4, w: 4, h: 3 },
  { i: 'topEC2', x: 4, y: 4, w: 4, h: 3 },
  { i: 'network', x: 8, y: 4, w: 4, h: 3 },
];

const initialLayouts = buildResponsiveLayouts(LG_LAYOUT);

const CARD_STYLE = { background: '#111827', border: '1px solid #374151' };

// The NMS does not collect cloud data yet: every widget shows that it has none
const CloudDetail = () => {
  const [layouts, setLayouts] = useState(initialLayouts);

  return (
    <ResponsiveGridLayout
      className="layout"
      layouts={layouts}
      breakpoints={GRID_BREAKPOINTS}
      cols={GRID_COLS}
      rowHeight={120}
      margin={[16, 16]}
      containerPadding={[0, 0]}
      compactType="vertical"
      onLayoutChange={(_layout, allLayouts) => setLayouts(allLayouts)}
      draggableHandle=".drag-handle"
    >
      {STATS.map(({ id, label, icon: Icon, color }) => (
        <div key={id} className={styles.widgetCard} style={{ ...CARD_STYLE, justifyContent: 'space-between' }}>
          <div className={`${styles.dragController} drag-handle`} style={{ position: 'absolute', top: 8, left: 8, zIndex: 10, opacity: 0.5 }}>
            <MdDragIndicator size={16} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', marginLeft: '24px' }}>
            <span style={{ color }}><Icon size={20} /></span>
            <span style={{ fontSize: '12px', color: '#9ca3af', fontWeight: 500 }}>{label}</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#fff', paddingLeft: '12px' }}>—</div>
        </div>
      ))}

      {WIDGETS.map(({ id, title, icon: Icon }) => (
        <div key={id} className={styles.widgetCard} style={CARD_STYLE}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div className={`${styles.dragController} drag-handle`}>
                <MdDragIndicator />
              </div>
              <h3 className={styles.widgetTitle} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {Icon && <Icon />} {title}
              </h3>
            </div>
          </div>
          <NoDataFound description="No cloud data is collected for this device." icon="mdi:cloud" />
        </div>
      ))}
    </ResponsiveGridLayout>
  );
};

export default CloudDetail;
