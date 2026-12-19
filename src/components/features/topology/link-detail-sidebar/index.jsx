import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import styles from './styles.module.css';

const getStatusColor = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'up' || s === 'online') return 'var(--color-chart-cyan)';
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
  portStatus,
  outRate,
  inRate,
  outOctets,
  inOctets,
  outPercent,
  inPercent,
  errors,
  discards,
  onInspectDevice,
}) => {
  const isDown = ['down', 'lowerlayerdown', 'notpresent', 'offline'].includes(
    String(portStatus || '').toLowerCase()
  );

  return (
    <div className={styles.endpointCard}>
      <div className={styles.endpointHeader}>
        <div className={styles.endpointTitleWrap}>
          <div className={styles.endpointRole}>{role}</div>
          <div className={styles.endpointName}>{name || deviceId}</div>
          <div className={styles.endpointMeta}>
            {ip && <span className={styles.endpointIp}>{ip}</span>}
            {port && <span className={styles.portChip}>{port}</span>}
            {portStatus && (
              <span
                className={`${styles.portStatus} ${
                  isDown ? styles.portDown : styles.portUp
                }`}
              >
                {portStatus}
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
          <div className={styles.trafficRate}>{outRate || '-'}</div>
          <div className={styles.trafficSub}>
            {[
              outPercent != null ? `${outPercent}% util` : null,
              outOctets ? `Total: ${outOctets}` : null,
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
          <div className={styles.trafficRate}>{inRate || '-'}</div>
          <div className={styles.trafficSub}>
            {[
              inPercent != null ? `${inPercent}% util` : null,
              inOctets ? `Total: ${inOctets}` : null,
            ]
              .filter(Boolean)
              .join(' • ') || '-'}
          </div>
        </div>
      </div>

      {(errors != null || discards != null) && (
        <div className={styles.healthRow}>
          <span>
            Errors:{' '}
            <strong className={errors > 0 ? styles.healthWarn : ''}>
              {errors ?? 0}
            </strong>
          </span>
          <span>
            Discards:{' '}
            <strong className={discards > 0 ? styles.healthWarn : ''}>
              {discards ?? 0}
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

  const srcName = connection.source_name || srcDev?.label || srcDev?.name || connection.source;
  const tgtName = connection.target_name || tgtDev?.label || tgtDev?.name || connection.target;
  const srcIp = connection.source_ip || srcDev?.ip;
  const tgtIp = connection.target_ip || tgtDev?.ip;

  const isBidirectional =
    Boolean(connection.is_bidirectional) ||
    connection.flow_direction === 'bidirectional';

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
              {srcName} {isBidirectional ? '↔' : '→'} {tgtName}
            </h2>
            <p className={styles.subtitle}>
              {connection.source_port || '?'} {isBidirectional ? '↔' : '→'}{' '}
              {connection.target_port || '?'}
            </p>
            <div className={styles.badgeRow}>
              <span
                className={styles.statusBadge}
                style={{ backgroundColor: getStatusColor(connection.status) }}
              >
                {String(connection.status || 'up').toUpperCase()}
              </span>
              <span className={styles.directionBadge}>
                <Icon
                  icon={isBidirectional ? 'mdi:swap-horizontal' : 'mdi:arrow-right'}
                  width={14}
                  height={14}
                />
                {isBidirectional ? 'Bidirectional' : 'Unidirectional'}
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
              {String(connection.connection_type || 'LLDP').toUpperCase()}
            </span>
          </div>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Link Type</span>
            <span className={styles.value}>
              {String(connection.link_type || 'Ethernet').toUpperCase()}
            </span>
          </div>
        </div>

        <EndpointCard
          role="Source / Upstream End"
          deviceId={connection.source}
          name={srcName}
          ip={srcIp}
          port={connection.source_port}
          portStatus={connection.source_port_status}
          outRate={connection.source_out_rate}
          inRate={connection.source_in_rate}
          outOctets={connection.source_out_octets}
          inOctets={connection.source_in_octets}
          outPercent={connection.source_out_percent}
          inPercent={connection.source_in_percent}
          errors={connection.source_errors}
          discards={connection.source_discards}
          onInspectDevice={onInspectDevice}
        />

        <EndpointCard
          role="Target / Downstream End"
          deviceId={connection.target}
          name={tgtName}
          ip={tgtIp}
          port={connection.target_port}
          portStatus={connection.target_port_status}
          outRate={connection.target_out_rate}
          inRate={connection.target_in_rate}
          outOctets={connection.target_out_octets}
          inOctets={connection.target_in_octets}
          outPercent={connection.target_out_percent}
          inPercent={connection.target_in_percent}
          errors={connection.target_errors}
          discards={connection.target_discards}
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
