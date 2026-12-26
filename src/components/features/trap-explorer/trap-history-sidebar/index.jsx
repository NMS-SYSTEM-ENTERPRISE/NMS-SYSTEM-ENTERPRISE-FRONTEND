'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useMemo } from 'react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { useTrapQuery } from '@/hooks/trap-explorer/useTrapQuery';
import { formatTrapCount, getTrapSourceName } from '@/utils/network-monitoring/trap-format';
import styles from './styles.module.css';
import { formatDayTime } from '@/utils/time';

const HISTORY_ROWS = 50;

/** The traps of this kind from the same device, of the date range when one is chosen, newest first. */
const HistoryPanel = ({ trap, onClose }) => {
  const { refreshKey, hasDateRange, timeParams } = useTrapExplorer();
  const query = useMemo(
    () => ({ trapName: trap.name, sourceIp: trap.source, limit: HISTORY_ROWS, ...timeParams }),
    [trap.name, trap.source, timeParams]
  );
  const history = useTrapQuery(query, refreshKey);

  return (
    <>
      <div className={styles.overlay} onClick={onClose} role="presentation" />
      <aside className={styles.sidebar}>
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <Icon icon="mdi:history" width={22} />
            <span>Trap Detail & History</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <Icon icon="mdi:close" width={22} />
          </Button>
        </div>

        <div className={styles.content}>
          <div className={styles.trapSummary}>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Trap</span>
                <span className={styles.summaryValue}>{trap.name}</span>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Object Identifier</span>
                <span className={styles.summaryValue}>{trap.trapOid}</span>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Source</span>
                <span className={styles.summaryValue}>{getTrapSourceName(trap)}</span>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Interface</span>
                <span className={styles.summaryValue}>{trap.interface || '—'}</span>
              </div>
            </div>
            {trap.mnemonic && (
              <div className={styles.mnemonicBadge}>
                <Icon icon="mdi:label-outline" />
                {trap.mnemonic}
              </div>
            )}
          </div>

          <div className={styles.logList}>
            <h3 className={styles.sectionTitle}>
              <Icon icon="mdi:format-list-checks" />
              Received From This Device{hasDateRange && ' In The Selected Period'}
            </h3>
            <div className={styles.logContainer}>
              {history.isLoading && <div className={styles.logDetail}>Loading…</div>}
              {history.hasFailed && <div className={styles.logDetail}>The history could not be loaded.</div>}
              {!history.isLoading && !history.hasFailed && history.items.length === 0 && (
                <div className={styles.logDetail}>None{hasDateRange && ' in the selected period'}.</div>
              )}
              {history.items.map((item) => (
                <div key={item.id} className={styles.logItem}>
                  <div className={styles.logLine} />
                  <div className={styles.logDot} />
                  <div className={styles.logInfo}>
                    <div className={styles.logHeader}>
                      <span className={styles.logTime}>{formatDayTime(item.timestamp, { seconds: true })}</span>
                      <Badge variant={item.acknowledged ? 'success' : 'info'}>
                        {item.acknowledged ? 'Acknowledged' : 'New trap'}
                      </Badge>
                    </div>
                    <div className={styles.logMessage}>{item.message}</div>
                    <div className={styles.logDetail}>{formatTrapCount(item.count)}</div>
                  </div>
                </div>
              ))}
              {history.total > history.items.length && (
                <div className={styles.logDetail}>The latest {history.items.length} of {history.total} are shown.</div>
              )}
            </div>
          </div>

          <div className={styles.payloadSection}>
            <h3 className={styles.sectionTitle}>
              <Icon icon="mdi:code-json" />
              Values In This Trap
            </h3>
            <div className={styles.rawContainer}>
              <pre className={styles.rawPayload}>{trap.values || 'The trap had no values.'}</pre>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export const TrapHistorySidebar = () => {
  const { selectedTrapForHistory, setSelectedTrapForHistory } = useTrapExplorer();
  if (!selectedTrapForHistory) return null;
  return <HistoryPanel trap={selectedTrapForHistory} onClose={() => setSelectedTrapForHistory(null)} />;
};
