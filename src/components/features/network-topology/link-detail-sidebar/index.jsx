import { Button } from '@/components/ui/button';
import { getDeviceKindName } from '@/utils/network-topology/utils';
import { Icon } from '@iconify/react';
import styles from './styles.module.css';

const getStatusColor = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'up' || s === 'online') return 'var(--color-chart-green)';
  if (s === 'warning') return 'var(--color-chart-orange)';
  if (s === 'down' || s === 'offline') return 'var(--color-chart-red)';
  return 'var(--color-text-muted)';
};

const getUtilColor = (pct) => {
  if (pct == null) return 'var(--color-text-muted)';
  if (pct < 50) return 'var(--color-chart-green)';
  if (pct < 80) return 'var(--color-chart-orange)';
  return 'var(--color-chart-red)';
};

const EndpointCard = ({
  role,
  deviceId,
  name,
  ip,
  port,
  onInspectDevice,
}) => {
  const isDown = ['down', 'lowerlayerdown', 'notpresent', 'offline'].includes(
    String(port.status || '').toLowerCase()
  );

  return (
    <div className={styles.endpointCard}>
      <div className={styles.endpointHeader}>
        <div className={styles.endpointTitleWrap}>
          <div className={styles.endpointRole}>{role}</div>
          <div className={styles.endpointName}>{name || deviceId}</div>
          <div className={styles.endpointMeta}>
            {ip && <span className={styles.endpointIp}>{ip}</span>}
            {port.name && <span className={styles.portChip}>{port.name}</span>}
            {port.status && (
              <span
                className={`${styles.portStatus} ${
                  isDown ? styles.portDown : styles.portUp
                }`}
              >
                {port.status}
              </span>
            )}
          </div>
        </div>
        {onInspectDevice && deviceId && (
          <button
            type="button"
            className={styles.inspectBtn}
            onClick={() => onInspectDevice(deviceId)}
            title="Focus device & open Overview"
          >
            <Icon icon="mdi:crosshairs-gps" width={14} height={14} />
            <span>Inspect</span>
          </button>
        )}
      </div>

      <div className={styles.trafficGrid}>
        <div className={styles.trafficBox}>
          <div className={styles.trafficLabel}>
            <Icon icon="mdi:arrow-top-right" width={14} height={14} className={styles.txIcon} />
            <span>Sending (TX)</span>
          </div>
          <div className={styles.trafficRate}>{port.out_rate || '-'}</div>
          <div className={styles.trafficSub}>
            {[
              port.out_percent != null ? `${port.out_percent}% util` : null,
              port.out_octets ? `Total: ${port.out_octets}` : null,
            ]
              .filter(Boolean)
              .join(' • ') || '-'}
          </div>
        </div>

        <div className={styles.trafficBox}>
          <div className={styles.trafficLabel}>
            <Icon icon="mdi:arrow-bottom-left" width={14} height={14} className={styles.rxIcon} />
            <span>Receiving (RX)</span>
          </div>
          <div className={styles.trafficRate}>{port.in_rate || '-'}</div>
          <div className={styles.trafficSub}>
            {[
              port.in_percent != null ? `${port.in_percent}% util` : null,
              port.in_octets ? `Total: ${port.in_octets}` : null,
            ]
              .filter(Boolean)
              .join(' • ') || '-'}
          </div>
        </div>
      </div>

      {(port.errors != null || port.discards != null) && (
        <div className={styles.healthRow}>
          <span>
            Errors:{' '}
            <strong className={port.errors > 0 ? styles.healthWarn : ''}>
              {port.errors ?? '-'}
            </strong>
          </span>
          <span>
            Discards:{' '}
            <strong className={port.discards > 0 ? styles.healthWarn : ''}>
              {port.discards ?? '-'}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
};

export const LinkDetailSidebar = ({
  connection,
  deviceMap,
  onClose,
  onInspectDevice,
  isOpen,
}) => {
  if (!isOpen || !connection) return null;

  const srcDev = deviceMap?.get?.(connection.source);
  const tgtDev = deviceMap?.get?.(connection.target);

  const srcName = srcDev?.name || connection.source;
  const tgtName = tgtDev?.name || connection.target;
  const srcIp = srcDev?.ip;
  const tgtIp = tgtDev?.ip;

  const util = connection.utilization;

  return (
    <div className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ''}`}>
      <div className={styles.header}>
        <div className={styles.headerInfo}>
          <div
            className={styles.linkIcon}
            style={{ borderColor: getStatusColor(connection.status) }}
          >
            <Icon
              icon="mdi:lan-connect"
              width={26}
              height={26}
              style={{ color: getStatusColor(connection.status) }}
            />
          </div>
          <div className={styles.titleBlock}>
            <h2 className={styles.title}>
              {srcName} ↔ {tgtName}
            </h2>
            <p className={styles.subtitle}>
              {connection.source_port.name || '?'} ↔ {connection.target_port.name || '?'}
            </p>
            <div className={styles.badgeRow}>
              <span
                className={styles.statusBadge}
                style={{ backgroundColor: getStatusColor(connection.status) }}
              >
                {String(connection.status || 'up').toUpperCase()}
              </span>
            </div>
          </div>
        </div>
        <Button
          variant="outline"
          className={styles.closeBtn}
          onClick={onClose}
          title="Close"
          aria-label="Close"
        >
          <Icon icon="mdi:close" width={22} height={22} />
        </Button>
      </div>

      <div className={styles.content}>
        <div className={styles.summaryGrid}>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Link Speed</span>
            <span className={styles.value}>{connection.bandwidth || '-'}</span>
          </div>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Utilization</span>
            <span className={styles.value} style={{ color: getUtilColor(util) }}>
              {util != null ? `${util}%` : '-'}
            </span>
            {util != null && (
              <div className={styles.utilBar}>
                <div
                  className={styles.utilBarFill}
                  style={{
                    width: `${Math.min(util, 100)}%`,
                    backgroundColor: getUtilColor(util),
                  }}
                />
              </div>
            )}
          </div>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Discovery</span>
            <span className={styles.value}>
              {connection.connection_type === 'mac'
                ? 'MAC table'
                : String(connection.connection_type || 'LLDP').toUpperCase()}
            </span>
          </div>
        </div>

        <EndpointCard
          role={srcDev && getDeviceKindName(srcDev)}
          deviceId={connection.source}
          name={srcName}
          ip={srcIp}
          port={connection.source_port}
          onInspectDevice={onInspectDevice}
        />

        <EndpointCard
          role={tgtDev && getDeviceKindName(tgtDev)}
          deviceId={connection.target}
          name={tgtName}
          ip={tgtIp}
          port={connection.target_port}
          onInspectDevice={onInspectDevice}
        />
      </div>

      <div className={styles.footer}>
        <Button variant="outline" className={styles.btnSecondary} onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
};
