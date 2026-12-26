import { getDeviceKindName, getDeviceDashboardPath, getDeviceIconName } from '@/utils/network-topology/utils';
import { LIST_URL_KEY } from '@/utils/constants/network-monitoring';
import { Button } from '@/components/ui/button';
import { getTopologyDevice } from '@/networking/network-monitoring/network-monitoring-apis';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';
import { formatDayTime } from '@/utils/time';

const formatPercent = (value) => (value == null ? '-' : `${value}%`);

const MetricCard = ({ icon, label, value, color }) => (
  <div className={styles.metricCard}>
    <div className={styles.metricHeader}>
      <Icon icon={icon} width={20} height={20} />
      <span>{label}</span>
    </div>
    <div className={styles.metricValue} style={{ color: value == null ? 'var(--color-text-muted)' : color }}>
      {formatPercent(value)}
    </div>
    {value != null && (
      <div className={styles.metricBar}>
        <div
          className={styles.metricBarFill}
          style={{ width: `${Math.min(value, 100)}%`, backgroundColor: color }}
        />
      </div>
    )}
  </div>
);

export const DeviceDetailSidebar = ({
  device,
  connections,
  onClose,
  isOpen,
}) => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');

  const [details, setDetails] = useState(null);

  // Ports, readings and events: read when the panel opens and with every refresh of the map
  useEffect(() => {
    if (!isOpen || !device?.ip) return undefined;
    let current = true;
    getTopologyDevice(device.ip)
      .then((data) => current && setDetails({ ip: device.ip, ...data }))
      .catch(() => current && setDetails({ ip: device.ip, failed: true }));
    return () => {
      current = false;
    };
  }, [isOpen, device]);

  if (!isOpen || !device) return null;

  const own = details?.ip === device.ip ? details : null; // not those of the device before
  const getEmptyText = (text) => (own ? (own.failed ? 'Could not be loaded' : text) : 'Loading...');

  const dashboardPath = getDeviceDashboardPath(device);

  const handleOpenDashboard = () => {
    if (!dashboardPath) return;
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(LIST_URL_KEY);
    }
    router.push(dashboardPath);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'online':
        return 'var(--color-chart-green)';
      case 'offline':
        return 'var(--color-chart-red)';
      default:
        return 'var(--color-text-muted)';
    }
  };

  const getMetricColor = (value) => {
    if (value < 50) return 'var(--color-chart-green)';
    if (value < 80) return 'var(--color-chart-orange)';
    return 'var(--color-chart-red)';
  };

  const interfaces = own?.interfaces || [];
  const metrics = own?.metrics || [];
  const events = own?.events || [];
  const latency = device.latency_ms;
  const firmwareVersion = device.firmware_version;
  const headerSubtitle =
    [
      device.vendor,
      device.model,
      firmwareVersion ? `v${firmwareVersion}` : null,
    ]
      .filter(Boolean)
      .join(' • ') || device.ip || '';

  return (
    <>
      <div
        className={`${styles.overlay} ${isOpen ? styles.overlayOpen : ''}`}
        onClick={onClose}
      />
      <div className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ''}`}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerInfo}>
            <div
              className={styles.deviceIcon}
              style={{ borderColor: getStatusColor(device.status) }}
            >
              <Icon
                icon={getDeviceIconName(device.type)}
                width={32}
                height={32}
                style={{ color: getStatusColor(device.status) }}
              />
            </div>
            <div>
              <h2 className={styles.title}>{device.name}</h2>
              {headerSubtitle && (
                <p className={styles.subtitle}>{headerSubtitle}</p>
              )}
              <div
                className={styles.statusBadge}
                style={{ backgroundColor: getStatusColor(device.status) }}
              >
                {String(device.status || 'unknown').toUpperCase()}
              </div>
            </div>
          </div>
          <div className={styles.headerActions}>
            {dashboardPath && (
              <Button
                variant="outline"
                className={styles.dashboardIconBtn}
                onClick={handleOpenDashboard}
                title="Open Device Dashboard"
                aria-label="Open Device Dashboard"
              >
                <Icon icon="mdi:open-in-new" width={20} height={20} />
              </Button>
            )}
            <Button
              variant="outline"
              className={styles.closeBtn}
              onClick={onClose}
              title="Close"
              aria-label="Close"
            >
              <Icon icon="mdi:close" width={24} height={24} />
            </Button>
          </div>
        </div>

        {/* Tabs */}
        <div className={styles.tabs}>
          <Button
            variant={activeTab === 'overview' ? 'primary' : 'outline'}
            className={`${styles.tab} ${activeTab === 'overview' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </Button>
          <Button
            variant={activeTab === 'interfaces' ? 'primary' : 'outline'}
            className={`${styles.tab} ${activeTab === 'interfaces' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('interfaces')}
          >
            Interfaces
          </Button>
          <Button
            variant={activeTab === 'connections' ? 'primary' : 'outline'}
            className={`${styles.tab} ${activeTab === 'connections' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('connections')}
          >
            Connections
          </Button>
          <Button
            variant={activeTab === 'metrics' ? 'primary' : 'outline'}
            className={`${styles.tab} ${activeTab === 'metrics' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('metrics')}
          >
            Metrics
          </Button>
          <Button
            variant={activeTab === 'events' ? 'primary' : 'outline'}
            className={`${styles.tab} ${activeTab === 'events' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('events')}
          >
            Events
          </Button>
        </div>

        {/* Content */}
        <div className={styles.content}>
          {activeTab === 'overview' && (
            <div className={styles.overviewTab}>
              <div className={styles.infoGrid}>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Device Name</span>
                  <span className={styles.value}>{device.name}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>IP Address</span>
                  <span className={styles.value}>{device.ip || '-'}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Type</span>
                  <span className={styles.value}>{device.type || '-'}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Device Group</span>
                  <span className={styles.value}>{getDeviceKindName(device)}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Vendor</span>
                  <span className={styles.value}>{device.vendor || '-'}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Model</span>
                  <span className={styles.valueClamp} title={device.model || ''}>
                    {device.model || '-'}
                  </span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Version</span>
                  <span className={styles.value}>{firmwareVersion || '-'}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Status</span>
                  <span
                    className={styles.value}
                    style={{ color: getStatusColor(device.status) }}
                  >
                    {String(device.status || 'unknown').toUpperCase()}
                  </span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>Uptime</span>
                  <span className={styles.value}>{device.uptime || '-'}</span>
                </div>
                <div className={styles.infoItem}>
                  <span className={styles.label}>MAC Address</span>
                  <span className={styles.value}>{device.mac_address || '-'}</span>
                </div>
                {device.location && (
                  <div className={styles.infoItemFull}>
                    <span className={styles.label}>Location</span>
                    <span className={styles.value}>{device.location}</span>
                  </div>
                )}
              </div>

              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Quick Metrics</h3>
                <div className={styles.metricsGrid}>
                  <MetricCard icon="mdi:cpu-64-bit" label="CPU Usage" value={device.cpu} color={getMetricColor(device.cpu)} />
                  <MetricCard icon="mdi:memory" label="Memory Usage" value={device.memory} color={getMetricColor(device.memory)} />
                  <MetricCard icon="mdi:harddisk" label="Disk Usage" value={device.disk} color={getMetricColor(device.disk)} />
                  <div className={styles.metricCard}>
                    <div className={styles.metricHeader}>
                      <Icon icon="mdi:gauge" width={20} height={20} />
                      <span>Response Time</span>
                    </div>
                    <div className={styles.metricValue}>
                      {latency == null ? '-' : latency < 1 ? '<1 ms' : `${latency} ms`}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'interfaces' && (
            <div className={styles.interfacesTab}>
              <h3 className={styles.sectionTitle}>Network Interfaces</h3>
              <div className={styles.interfacesList}>
                {interfaces.length > 0 ? (
                  interfaces.map((iface) => (
                    <div key={iface.index} className={styles.interfaceCard}>
                      <div className={styles.interfaceHeader}>
                        <div className={styles.interfaceName}>
                          <Icon icon="mdi:ethernet" width={20} height={20} />
                          <span>{iface.name}</span>
                        </div>
                        <span
                          className={styles.interfaceStatus}
                          style={{
                            backgroundColor:
                              iface.status === 'up'
                                ? 'var(--color-success)'
                                : 'var(--color-danger)',
                          }}
                        >
                          {String(iface.status || 'unknown').toUpperCase()}
                        </span>
                      </div>
                      <div className={styles.interfaceDetails}>
                        <div className={styles.interfaceDetail}>
                          <span className={styles.label}>Speed</span>
                          <span>{iface.speed || '-'}</span>
                        </div>
                      </div>
                      {iface.description && (
                        <div className={styles.interfaceDescription}>
                          {iface.description}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className={styles.emptyState}>
                    <Icon icon="mdi:ethernet-off" width={48} height={48} />
                    <p>{getEmptyText('No interfaces found')}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'connections' && (
            <div className={styles.connectionsTab}>
              <h3 className={styles.sectionTitle}>
                Connected Devices
                {connections && connections.length > 0 ? ` (${connections.length})` : ''}
              </h3>
              {connections && connections.length > 0 ? (
                <div className={styles.connectionsList}>
                  {connections.map((conn) => (
                    <div key={conn.id} className={styles.connectionCard}>
                      <Icon icon="mdi:lan-connect" width={24} height={24} />
                      <div className={styles.connectionCardBody}>
                        <div className={styles.connectionNameRow}>
                          <div className={styles.connectionName}>
                            {conn.target}
                          </div>
                          {conn.status && (
                            <span
                              className={styles.connStatusDot}
                              style={{ backgroundColor: getStatusColor(conn.status) }}
                              title={String(conn.status).toUpperCase()}
                            />
                          )}
                        </div>
                        {conn.type && (
                          <div className={styles.connectionType}>{conn.type}</div>
                        )}
                        {conn.ip && <div className={styles.connIp}>{conn.ip}</div>}

                        {(conn.localPort || conn.remotePort) && (
                          <div className={styles.connPorts}>
                            <Icon icon="mdi:ethernet" width={14} height={14} />
                            <span className={styles.connPortTag}>
                              {conn.localPort || '?'}
                            </span>
                            <Icon icon="mdi:arrow-left-right" width={14} height={14} />
                            <span className={styles.connPortTag}>
                              {conn.remotePort || '?'}
                            </span>
                          </div>
                        )}

                        {conn.bandwidth && (
                          <div className={styles.connMeta}>
                            <span className={styles.connChip}>{conn.bandwidth}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <Icon icon="mdi:lan-disconnect" width={48} height={48} />
                  <p>No connections found</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'metrics' && (
            <div className={styles.metricsTab}>
              <h3 className={styles.sectionTitle}>Performance Metrics</h3>
              {metrics.length > 0 ? (
                <div className={styles.eventsList}>
                  {metrics.map((metric) => (
                    <div key={metric.time} className={styles.eventItem}>
                      <div
                        className={styles.eventIcon}
                        style={{ backgroundColor: 'var(--color-info)' }}
                      >
                        <Icon icon="mdi:chart-line" width={16} height={16} />
                      </div>
                      <div>
                        <div className={styles.eventTitle}>
                          CPU {formatPercent(metric.cpu)} / Memory {formatPercent(metric.memory)}
                        </div>
                        <div className={styles.eventTime}>
                          {formatDayTime(metric.time)}
                          {metric.latency_ms != null && ` • ${metric.latency_ms < 1 ? '<1' : metric.latency_ms} ms`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={styles.chartPlaceholder}>
                  <Icon icon="mdi:chart-line" width={48} height={48} />
                  <p>{getEmptyText('No metric history found')}</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'events' && (
            <div className={styles.eventsTab}>
              <h3 className={styles.sectionTitle}>Recent Events</h3>
              <div className={styles.eventsList}>
                {events.map((event) => (
                  <div
                    key={`${event.title}-${event.time}`}
                    className={styles.eventItem}
                  >
                    <div
                      className={styles.eventIcon}
                      style={{
                        backgroundColor:
                          event.severity === 'success'
                            ? 'var(--color-success)'
                            : event.severity === 'warning'
                              ? 'var(--color-warning)'
                              : event.severity === 'error'
                                ? 'var(--color-danger)'
                                : 'var(--color-info)',
                      }}
                    >
                      <Icon icon="mdi:information" width={16} height={16} />
                    </div>
                    <div className={styles.eventBody}>
                      <div className={styles.eventTitle}>{event.title}</div>
                      {event.description && (
                        <div className={styles.eventDesc}>{event.description}</div>
                      )}
                      {event.time && (
                        <div className={styles.eventTime}>
                          {formatDayTime(event.time)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {events.length === 0 && (
                  <div className={styles.emptyState}>
                    <Icon
                      icon="mdi:timeline-clock-outline"
                      width={48}
                      height={48}
                    />
                    <p>{getEmptyText('No recent events found')}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className={styles.footer}>
          <Button
            variant="outline"
            className={styles.btnSecondary}
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </>
  );
};
