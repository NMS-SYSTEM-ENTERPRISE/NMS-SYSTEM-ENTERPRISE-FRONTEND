import { NoDataFound } from '@/components/ui/no-data-found';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { formatLatency, getLevelColor, getStatusStyle } from '../helpers';
import styles from '../netpath.module.css';

const toOptions = (values) => values.map((v) => ({ value: v, label: v }));
const REACHABLE_OPTIONS = [
  { value: 'true', label: 'Reachable' },
  { value: 'false', label: 'Not reachable' },
];

/** Every device a path leads to from the source. The filters are applied by the API. */
export const DestinationList = ({ analysis, filters, onFilter, types, groups, unlinked, onSelect }) => {
  const handleChange = (key) => (e) => onFilter({ ...filters, [key]: e.target.value });
  const total = analysis.total_reachable + analysis.total_unreachable;

  if (analysis.path_type === 'unavailable') {
    return (
      <div className={clsx(styles.panel, styles.center)}>
        <NoDataFound icon="mdi:lan-disconnect" title="No paths from this device" description={analysis.message} />
      </div>
    );
  }
  return (
    <div className={clsx(styles.panel, styles.listPanel)}>
      <div className={styles.filters}>
        <div className={styles.listTitle}>
          <strong style={{ color: analysis.total_unreachable ? 'var(--color-chart-orange)' : undefined }}>
            {analysis.total_reachable} of {total} devices reachable
          </strong>
          {unlinked > 0 && (
            <span className={styles.sub}>
              {unlinked} more: the switch they are connected to is not known yet
            </span>
          )}
        </div>
        <label className={styles.search}>
          <Icon icon="mdi:magnify" width={16} height={16} />
          <input value={filters.search} onChange={handleChange('search')} placeholder="Name or IP" aria-label="Search by name or IP" />
        </label>
        <SelectComponent className={styles.filter} placeholder="All types" options={toOptions(types)} value={filters.device_type} onChange={handleChange('device_type')} />
        <SelectComponent className={styles.filter} placeholder="All groups" options={toOptions(groups)} value={filters.device_group} onChange={handleChange('device_group')} />
        <SelectComponent className={styles.filter} placeholder="Any state" options={REACHABLE_OPTIONS} value={filters.reachable} onChange={handleChange('reachable')} isSearchable={false} />
      </div>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Device</th>
              <th>IP address</th>
              <th>Type</th>
              <th>Group</th>
              <th>Hops</th>
              <th>Status</th>
              <th>Ping</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {analysis.destinations.map((d) => (
              <tr key={d.ip_address} className={styles.clickable} onClick={() => onSelect(d.ip_address)}>
                <td className={styles.deviceName}>{d.name}</td>
                <td className={styles.muted}>{d.ip_address}</td>
                <td className={styles.muted}>{d.device_type || '—'}</td>
                <td className={styles.muted}>{d.device_group || '—'}</td>
                <td>{d.hop_count}</td>
                <td>
                  <span className={styles.status} style={{ color: getStatusStyle(d.status).color }}>
                    {getStatusStyle(d.status).label}
                  </span>
                  {!d.reachable && d.status !== 'DOWN' && <span className={styles.bad}> path cut</span>}
                </td>
                <td style={{ color: getLevelColor(d.latency_ms, 100, 500) }}>{formatLatency(d.latency_ms)}</td>
                <td className={styles.action}>
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(d.ip_address);
                    }}
                  >
                    View path
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!analysis.destinations.length && (
          <div className={styles.center}>
            <NoDataFound icon="mdi:filter-off-outline" title="No device matches" description="Change or clear the filters." />
          </div>
        )}
      </div>
    </div>
  );
};
