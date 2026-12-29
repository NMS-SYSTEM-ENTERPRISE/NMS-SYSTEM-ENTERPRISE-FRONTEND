import { NoDataFound } from '@/components/ui/no-data-found';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { Fragment } from 'react';
import {
  getDeviceIcon,
  formatBps,
  formatLatency,
  formatPercent,
  getLevelColor,
  getStatusStyle,
} from '../helpers';
import styles from '../netpath.module.css';
import { formatTime } from '@/utils/time';

const formatCount = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Cameras, UPS and servers have no port name: only the switch end of their cable is known
const getPortLabel = (port) => port.name || 'device';

const getHopRole = (index, last) => {
  if (index === 0) return 'Source';
  return index === last ? 'Destination' : `Hop ${index}`;
};

const Tile = ({ label, value, note, color }) => (
  <div className={styles.tile}>
    <span className={styles.tileLabel}>{label}</span>
    <strong className={styles.tileValue} style={{ color }}>
      {value}
    </strong>
    <span className={styles.tileNote} title={note}>
      {note}
    </span>
  </div>
);

const getLinkColor = (link) => (link.status === 'down' ? 'var(--color-danger)' : 'var(--color-success)');

// Source -> hops -> destination on one line; it shrinks to the width of the screen
const Diagram = ({ hops, links }) => (
  <div className={styles.diagram}>
    {hops.map((hop, i) => (
      <Fragment key={hop.ip_address}>
        {i > 0 && (
          <div
            className={styles.cable}
            title={`${getPortLabel(links[i - 1].source_port)} → ${getPortLabel(links[i - 1].target_port)}`}
          >
            <span className={styles.cableText}>{formatBps(links[i - 1].speed_bps)}</span>
            <span className={styles.cableLine} style={{ background: getLinkColor(links[i - 1]) }} />
            <span className={styles.cableText}>{formatPercent(links[i - 1].usage_percent)}</span>
          </div>
        )}
        <div className={styles.node} title={`${hop.name} (${hop.ip_address})`}>
          <span className={styles.nodeRole}>{getHopRole(i, hops.length - 1)}</span>
          <span className={styles.nodeIcon} style={{ borderColor: getStatusStyle(hop.status).color }}>
            <img src={getDeviceIcon(hop.device_type, hop.status)} alt={hop.device_type || 'Device'} width={24} height={24} />
          </span>
          <span className={styles.nodeName}>{hop.name}</span>
        </div>
      </Fragment>
    ))}
  </div>
);

const Port = ({ port }) => (
  <span title={port.alias || undefined}>
    {getPortLabel(port)}
    {port.status && port.status !== 'up' && <em className={styles.bad}> {port.status}</em>}
  </span>
);

const HopRow = ({ hop, link, index, last }) => {
  const status = getStatusStyle(hop.status);
  return (
    <tr>
      <td className={styles.muted}>{getHopRole(index, last)}</td>
      <td>
        <div className={styles.deviceName}>
          {hop.name}
          {hop.single_point_of_failure && (
            <span className={styles.warnIcon} title="No other route: if this device fails, the path is cut">
              <Icon icon="mdi:alert-outline" width={14} height={14} />
            </span>
          )}
        </div>
        <div className={styles.sub}>
          {hop.ip_address}
          {(hop.model || hop.vendor) && ` · ${[hop.vendor, hop.model].filter(Boolean).join(' ')}`}
        </div>
      </td>
      <td>
        <span className={styles.status} style={{ color: status.color }}>
          {status.label}
        </span>
        <div className={styles.sub}>{hop.uptime ? `for ${hop.uptime}` : ''}</div>
      </td>
      <td>
        <span style={{ color: getLevelColor(hop.latency_ms, 100, 500) }}>{formatLatency(hop.latency_ms)}</span>
        <div className={styles.sub}>
          avg {formatLatency(hop.latency_avg_ms)} · max {formatLatency(hop.latency_max_ms)}
        </div>
      </td>
      <td>
        {formatPercent(hop.availability_percent)}
        <div className={styles.sub}>loss {formatPercent(hop.packet_loss_avg)}</div>
      </td>
      <td>
        <span style={{ color: getLevelColor(hop.cpu_percent, 70, 85) }}>{formatPercent(hop.cpu_percent)}</span>
        <div className={styles.sub} style={{ color: getLevelColor(hop.memory_percent, 70, 85) }}>
          mem {formatPercent(hop.memory_percent)}
        </div>
      </td>
      {link ? (
        <>
          <td className={styles.cableStart}>
            <span className={styles.ports}>
              <Port port={link.source_port} /> → <Port port={link.target_port} />
            </span>
            <div className={styles.sub}>
              <span style={{ color: getLinkColor(link) }}>{link.status === 'down' ? 'Down' : 'Up'}</span>
              {link.cables > 1 && ` · ${link.cables} cables`}
            </div>
          </td>
          <td>
            {formatBps(link.speed_bps)}
            <div className={styles.sub} style={{ color: getLevelColor(link.usage_percent, 70, 90) }}>
              {formatPercent(link.usage_percent)} used
            </div>
          </td>
          <td>
            <div className={styles.traffic}>→ {formatBps(link.forward_bps)}</div>
            <div className={styles.traffic}>← {formatBps(link.reverse_bps)}</div>
          </td>
          <td>
            {['source_port', 'target_port'].map((end) => (
              <div key={end} className={styles.traffic}>
                {link[end].errors == null ? '—' : link[end].errors.toLocaleString()}
              </div>
            ))}
          </td>
        </>
      ) : (
        <td className={styles.cableStart} colSpan={4}>
          <span className={styles.muted}>End of path</span>
        </td>
      )}
    </tr>
  );
};

/** One path, source to destination: summary, picture, and the live values of every device and cable. */
export const PathView = ({ analysis }) => {
  const { hops, links } = analysis;
  if (!hops.length) {
    return (
      <div className={clsx(styles.panel, styles.center)}>
        <NoDataFound icon="mdi:lan-disconnect" title="Path not known" description={analysis.message} />
      </div>
    );
  }
  const destination = hops[hops.length - 1];
  const critical = hops.filter((h) => h.single_point_of_failure);
  const healthy = analysis.reachable && links.every((l) => l.status !== 'down');
  let color = 'var(--color-danger)';
  if (analysis.reachable) color = healthy ? 'var(--color-success)' : 'var(--color-chart-orange)';

  return (
    <>
      <div className={styles.tiles}>
        <Tile
          label="Path"
          value={analysis.reachable ? 'Reachable' : 'Interrupted'}
          note={analysis.message}
          color={color}
        />
        <Tile label="Hops" value={analysis.hop_count} note={`${formatCount(hops.length, 'device')} on the path`} />
        <Tile
          label="Ping to destination"
          value={formatLatency(destination.latency_ms)}
          note={`from the NMS server · avg ${formatLatency(destination.latency_avg_ms)}`}
          color={getLevelColor(destination.latency_ms, 100, 500)}
        />
        <Tile label="Slowest cable" value={formatBps(analysis.slowest_bps)} note="limits the speed of the path" />
        <Tile
          label="Busiest cable"
          value={formatPercent(analysis.busiest_percent)}
          note="of its speed in use now"
          color={getLevelColor(analysis.busiest_percent, 70, 90)}
        />
        <Tile
          label="No other route"
          value={analysis.reachable ? critical.length : '—'}
          note={
            !analysis.reachable
              ? 'the path is interrupted'
              : critical.length
                ? 'devices that would cut this path if they fail'
                : 'every hop can be avoided'
          }
          color={critical.length ? 'var(--color-chart-orange)' : undefined}
        />
      </div>

      <div className={styles.panel}>
        <Diagram hops={hops} links={links} />
      </div>

      <div className={clsx(styles.panel, styles.scroll)}>
        <table className={clsx(styles.table, styles.pathTable)}>
          <thead>
            <tr>
              <th />
              <th>Device</th>
              <th>Status</th>
              <th>Ping</th>
              <th title="From the pings of the last 24 hours">Up, 24 h</th>
              <th>CPU</th>
              <th className={styles.cableStart}>Cable to next device</th>
              <th>Speed</th>
              <th>Traffic now</th>
              <th title="Port errors at each end, counted by the device since its last restart">Errors</th>
            </tr>
          </thead>
          <tbody>
            {hops.map((hop, i) => (
              <HopRow key={hop.ip_address} hop={hop} link={links[i]} index={i} last={hops.length - 1} />
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.footnote}>
        Shortest route over the cables the switches report (LLDP and MAC tables). Port values were read at{' '}
        {formatTime(destination.polled_at || hops[0].polled_at, { seconds: true })}.
      </p>
    </>
  );
};
