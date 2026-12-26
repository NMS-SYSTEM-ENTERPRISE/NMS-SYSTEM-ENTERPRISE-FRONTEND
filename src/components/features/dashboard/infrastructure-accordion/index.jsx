'use client';

import {
  Battery,
  CheckCircle2,
  ChevronDown,
  ListFilter,
  Network,
  Server as ServerIcon,
  XCircle,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import CountUp from 'react-countup';
import { formatDayTime } from '@/utils/time';
import styles from './styles.module.css';

const CircularGauge = ({
  value,
  max = 100,
  color,
  size = 48,
  strokeWidth = 4,
}) => {
  const [currentValue, setCurrentValue] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setCurrentValue(value), 100);
    return () => clearTimeout(timer);
  }, [value]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const normalizedValue = Math.min(Math.max(currentValue, 0), max);
  const percent = max > 0 ? normalizedValue / max : 0;
  const offset = circumference - percent * circumference;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--color-bg-tertiary)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 2s ease-out' }}
      />
    </svg>
  );
};

const LatencyBar = ({ ping }) => {
  if (!ping) return <span style={{ color: 'var(--color-text-muted)' }}>—</span>;
  const ms = parseInt(ping);
  let blocks = 5;
  let color = '#059669'; // Muted Green
  if (ms > 200) {
    blocks = 1;
    color = '#b91c1c';
  } // Softer Red
  else if (ms > 100) {
    blocks = 2;
    color = '#c2410c';
  } // Softer Orange
  else if (ms > 50) {
    blocks = 3;
    color = '#ca8a04';
  } // Softer Yellow
  else if (ms > 20) {
    blocks = 4;
    color = '#059669';
  } // Muted Green

  return (
    <div className={styles.latencyViz}>
      <div className={styles.latencyStrip}>
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className={styles.latencyBlock}
            style={{
              backgroundColor: i < blocks ? color : 'var(--color-bg-tertiary)',
            }}
          />
        ))}
      </div>
      <div
        style={{
          width: '60px',
          color,
          fontSize: '0.85rem',
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {ping.startsWith('<') ? ping : <><CountUp end={ms} duration={2} separator="," /> ms</>}
      </div>
    </div>
  );
};

const DAYS_PER_UNIT = { d: 1, h: 1 / 24, m: 1 / 1440, s: 1 / 86400 };

/** '3d 12h' -> 3.5, '6h 30m' -> 0.27 */
const parseUptimeDays = (uptime) =>
  [...uptime.matchAll(/(\d+)\s*([dhms])/g)].reduce((days, [, count, unit]) => days + count * DAYS_PER_UNIT[unit], 0);

const UptimeVisual = ({ uptime }) => {
  if (!uptime)
    return <span style={{ color: 'var(--color-text-muted)' }}>—</span>;
  const days = parseUptimeDays(uptime);

  let color = '#b91c1c'; // Softer Red
  if (days >= 20)
    color = '#059669'; // Muted Green
  else if (days >= 5) color = '#ca8a04'; // Softer Yellow

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
      <CircularGauge
        value={days}
        max={30}
        color={color}
        size={28}
        strokeWidth={4}
      />
      <div
        style={{
          width: '70px',
          color,
          fontSize: '0.85rem',
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {days < 1 ? uptime : <><CountUp end={days} decimals={1} duration={2} /> days</>}
      </div>
    </div>
  );
};

const avatarColors = [
  '#5b9ef6',
  '#9b7dd9',
  '#d97bb5',
  '#d9a24d',
  '#4db896',
  '#4db8a6',
  '#8b8ff5',
  '#d47a8f',
];

const getAvatarData = (name) => {
  const cleanName = (name || 'Unknown').trim();
  const initial = cleanName.charAt(0).toUpperCase();
  const hash = Array.from(cleanName).reduce(
    (acc, char) => acc + char.charCodeAt(0),
    0
  );
  const color = avatarColors[hash % avatarColors.length];
  return { initial, color };
};

const getTypeVisuals = (type) => {
  const t = (type || '').toLowerCase();
  if (t.includes('ups') || t.includes('battery'))
    return {
      icon: <Battery size={16} />,
      color: '#059669',
      bg: 'rgba(5, 150, 105, 0.08)',
    };
  if (t.includes('switch') || t.includes('router') || t.includes('network'))
    return {
      icon: <Network size={16} />,
      color: '#0284c7',
      bg: 'rgba(2, 132, 199, 0.08)',
    };
  return {
    icon: <ServerIcon size={16} />,
    color: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.08)',
  };
};

// Map device type to route category
const getRouteCategoryFromType = (type) => {
  const t = (type || '').toLowerCase();
  if (t.includes('ups') || t.includes('battery')) return 'UPS';
  if (t.includes('switch') || t.includes('router') || t.includes('network'))
    return 'Network';
  return 'Server';
};

const DeviceTable = ({ devices, category, onRowClick }) => {
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  if (!devices || devices.length === 0) {
    return (
      <div className={styles.noData}>
        No devices available in this category.
      </div>
    );
  }

  const totalPages = Math.ceil(devices.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentDevices = devices.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div>
      <div className={styles.tableContainer}>
        <table className={styles.deviceTable}>
          <thead>
            <tr>
              <th>Device Name</th>
              <th>IP Address</th>
              <th style={{ textAlign: 'center' }}>Type</th>
              <th>Uptime</th>
              <th>Latency</th>
              <th style={{ textAlign: 'center' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {currentDevices.map((device, index) => {
              const isUp = device.status === 'UP';
              const avatar = getAvatarData(device.name);
              const typeVis = getTypeVisuals(device.type);

              return (
                <tr
                  key={index}
                  onClick={() => onRowClick(device)}
                  style={{
                    cursor: 'pointer',
                    transition: 'background-color 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor =
                      'rgba(34, 211, 238, 0.05)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <td>
                    <div className={styles.deviceNameContainer}>
                      <div
                        className={styles.avatar}
                        style={{ backgroundColor: avatar.color }}
                      >
                        {avatar.initial}
                      </div>
                      <span className={styles.deviceNameText}>
                        {device.name}
                      </span>
                    </div>
                  </td>
                  <td style={{ fontFamily: 'monospace' }}>{device.ip}</td>
                  <td style={{ textAlign: 'center' }}>
                    <div
                      className={styles.typeIconOnly}
                      style={{
                        color: typeVis.color,
                        backgroundColor: typeVis.bg,
                      }}
                      title={device.type}
                    >
                      {typeVis.icon}
                    </div>
                  </td>
                  <td>
                    <UptimeVisual uptime={device.uptime} />
                  </td>
                  <td>
                    <LatencyBar ping={device.ping} />
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    {device.status === 'UNKNOWN' ? (
                      <span style={{ color: 'var(--color-text-muted)' }} title="No ping in this period">—</span>
                    ) : (
                      <span
                        className={`${styles.statusIndicator} ${isUp ? styles.statusUp : styles.statusDown}`}
                        title={isUp ? 'Online' : 'Offline'}
                      >
                        {isUp ? (
                          <CheckCircle2 size={18} />
                        ) : (
                          <XCircle size={18} />
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className={styles.pagination}>
          <div className={styles.pageControls}>
            <button
              className={styles.pageButton}
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              className={styles.pageButton}
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// statusTime: the end of the selected period, when it is over; the devices are shown as they were then
export const InfrastructureAccordion = ({ statistics, statusTime }) => {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('total');
  const [activeType, setActiveType] = useState('All');
  const [isFilterVisible, setIsFilterVisible] = useState(false);

  if (!statistics) return null;

  const handleNavigateToDevice = (device) => {
    try {
      const routeCategory = getRouteCategoryFromType(device.type);
      const path = `/network-monitoring/${encodeURIComponent(routeCategory)}/${encodeURIComponent(device.ip)}`;
      router.push(path);
    } catch (error) {
      console.error('Navigation error:', error);
    }
  };

  const tabs = [
    {
      id: 'total',
      label: 'Total Devices',
      count: statistics.total || 0,
      data: statistics.total_devices || [],
    },
    {
      id: 'online',
      label: 'Online',
      count: statistics.online || 0,
      data: statistics.online_devices || [],
    },
    {
      id: 'offline',
      label: 'Offline',
      count: statistics.offline || 0,
      data: statistics.offline_devices || [],
    },
  ];

  const currentTabData = tabs.find((t) => t.id === activeTab)?.data || [];

  const availableTypes = [
    'All',
    ...Array.from(new Set(currentTabData.map((d) => d.type).filter(Boolean))),
  ];

  const filteredData =
    activeType === 'All'
      ? currentTabData
      : currentTabData.filter((d) => d.type === activeType);

  return (
    <div className={styles.accordionContainer}>
      <div className={styles.accordionItem} data-open={isOpen}>
        <div
          className={styles.accordionHeader}
          data-open={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          <div className={styles.headerLeft}>
            <div
              className={styles.iconWrapper}
              style={{ color: isOpen ? '#3b82f6' : '#94a3b8' }}
            >
              <ServerIcon size={20} />
            </div>
            <span className={styles.headerTitle}>
              Infrastructure Summary{statusTime && ` at ${formatDayTime(statusTime)}`}
            </span>
          </div>
          <div className={styles.headerRight}>
            <span
              className={styles.statBadge}
              style={{
                backgroundColor: isOpen
                  ? '#3b82f6'
                  : 'var(--color-bg-tertiary)',
                color: isOpen ? '#fff' : 'var(--color-text-secondary)',
                border: isOpen ? 'none' : '1px solid var(--color-border)',
              }}
            >
              {statistics.total || 0} Total
            </span>
            <ChevronDown size={18} className={styles.chevron} />
          </div>
        </div>

        {isOpen && (
          <div className={styles.accordionContent}>
            {/* Controls Row: Tabs and Filters */}
            <div className={styles.controlsRow}>
              <div className={styles.tabsGroup}>
                {tabs.map((tab, index) => (
                  <div
                    key={tab.id}
                    style={{ display: 'flex', alignItems: 'center' }}
                  >
                    <button
                      className={`${styles.tabButton} ${activeTab === tab.id ? styles.activeTab : ''}`}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setActiveType('All'); // Reset type filter when switching tabs
                      }}
                      title={tab.label}
                    >
                      {tab.id === 'total' && <ServerIcon size={16} />}
                      {tab.id === 'online' && <CheckCircle2 size={16} />}
                      {tab.id === 'offline' && <XCircle size={16} />}
                      <span className={styles.tabBadge}>{tab.count}</span>
                    </button>
                    {index < tabs.length - 1 && (
                      <div className={styles.verticalDivider}></div>
                    )}
                  </div>
                ))}
              </div>

              {availableTypes.length > 1 && (
                <div className={styles.filterGroup}>
                  <button
                    className={`${styles.filterToggleButton} ${isFilterVisible || activeType !== 'All' ? styles.activeFilter : ''}`}
                    onClick={() => setIsFilterVisible(!isFilterVisible)}
                    title="Filter by Device Type"
                  >
                    <ListFilter size={16} />
                    {activeType !== 'All' && (
                      <div className={styles.filterDot} />
                    )}
                  </button>

                  {(isFilterVisible || activeType !== 'All') && (
                    <div className={styles.subTabsGroup}>
                      {availableTypes.map((type) => {
                        const typeCount =
                          type === 'All'
                            ? currentTabData.length
                            : currentTabData.filter((d) => d.type === type)
                                .length;
                        const typeVis =
                          type === 'All'
                            ? {
                                icon: (
                                  <span style={{ fontWeight: 600 }}>All</span>
                                ),
                              }
                            : getTypeVisuals(type);

                        return (
                          <button
                            key={type}
                            className={`${styles.subTabButton} ${activeType === type ? styles.activeSubTab : ''}`}
                            onClick={() => setActiveType(type)}
                            title={type !== 'All' ? type : 'All Devices'}
                          >
                            {typeVis.icon}
                            <span className={styles.subTabBadge}>
                              {typeCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Table Content */}
            <DeviceTable
              devices={filteredData}
              category={activeType}
              onRowClick={handleNavigateToDevice}
            />
          </div>
        )}
      </div>
    </div>
  );
};
