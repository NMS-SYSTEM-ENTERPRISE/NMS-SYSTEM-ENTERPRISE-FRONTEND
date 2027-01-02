'use client';

import { SeverityBadge } from '@/components/features/trap-explorer/severity-badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { useTrapQuery } from '@/hooks/trap-explorer/useTrapQuery';
import { usePermissions } from '@/hooks/usePermissions';
import { getTrapSeverity } from '@/utils/constants/trap-explorer';
import { getTrapSourceName } from '@/utils/network-monitoring/trap-format';
import styles from './styles.module.css';
import { formatDayTime } from '@/utils/time';

const LATEST_QUERY = { limit: 50 };

export const TrapLiveStream = () => {
  const { refresh, refreshKey, isLive, handleAcknowledge } = useTrapExplorer();
  const { can } = usePermissions();
  const { items, summary, isLoading, isRefreshing, hasFailed } = useTrapQuery(LATEST_QUERY, refreshKey);

  return (
    <div className={styles.liveViewer}>

      {/* ── Controls Bar ── */}
      <div className={styles.liveControls}>
        <h3 className={styles.sectionTitle}>
          <Icon icon="mdi:access-point" width={18} />
          Live Trap Stream
        </h3>
        <div className={styles.controlButtons}>
          <span className={styles.liveIndicator} data-live={isLive}>
            <span className={styles.liveDot} />
            {isLive ? 'LIVE' : 'NOT CONNECTED'}
          </span>
          <button
            className={styles.refreshBtn}
            onClick={() => refresh()}
            disabled={isRefreshing}
            title="Refresh"
            aria-label="Refresh traps"
          >
            <Icon
              icon={isRefreshing ? 'mdi:loading' : 'mdi:refresh'}
              className={isRefreshing ? styles.spinning : ''}
              width={16}
            />
          </button>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      <div className={styles.liveStats}>
        <div className={styles.statCard}>
          <div className={styles.statValue}>{summary?.total ?? '—'}</div>
          <div className={styles.statLabel}>Total</div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statValue} ${styles.statValue_success}`}>{summary?.acknowledged ?? '—'}</div>
          <div className={styles.statLabel}>Acknowledged</div>
        </div>
        <div className={styles.statCard}>
          <div className={`${styles.statValue} ${styles.statValue_danger}`}>{summary?.unacknowledged ?? '—'}</div>
          <div className={styles.statLabel}>Unacknowledged</div>
        </div>
      </div>

      {/* ── Trap List ── */}
      <div className={styles.trapStream}>
        {items.length === 0 ? (
          <div className={styles.emptyState}>
            <Icon icon={hasFailed ? 'mdi:alert-circle' : 'mdi:inbox-outline'} width={36} />
            {isLoading && <span>Loading the traps…</span>}
            {hasFailed && <span>The traps could not be loaded.<br />Use the refresh button to try again.</span>}
            {!isLoading && !hasFailed && <span>No traps to display.<br />Waiting for incoming events…</span>}
          </div>
        ) : (
          items.map((trap) => (
              <div key={trap.id} className={styles.trapItem}>
                <div className={styles.trapSeverityBar} style={{ background: getTrapSeverity(trap).color }} />
                <div className={styles.trapContent}>
                  <div className={styles.trapHeader}>
                    <div className={styles.trapTime}>
                      <Icon icon="mdi:clock-outline" width={12} />
                      {formatDayTime(trap.timestamp, { seconds: true })}
                    </div>
                    <div className={styles.trapSource}>
                      <Icon icon="mdi:server" width={12} />
                      {getTrapSourceName(trap)}
                    </div>
                  </div>
                  <div className={styles.trapName}>{trap.name}</div>
                  <div className={styles.trapMessage}>{trap.message}</div>
                  <div className={styles.trapFooter}>
                    <SeverityBadge trap={trap} />
                    {!trap.acknowledged && can('traps', 'write') && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={styles.acknowledgeBtn}
                        onClick={() => handleAcknowledge(trap.id)}
                      >
                        <Icon icon="mdi:check-circle-outline" width={13} />
                        Acknowledge
                      </Button>
                    )}
                    {trap.acknowledged && (
                      <span className={styles.acknowledgedBadge}>
                        <Icon icon="mdi:check-circle" width={13} />
                        Acknowledged
                      </span>
                    )}
                  </div>
                </div>
              </div>
          ))
        )}
      </div>
    </div>
  );
};
