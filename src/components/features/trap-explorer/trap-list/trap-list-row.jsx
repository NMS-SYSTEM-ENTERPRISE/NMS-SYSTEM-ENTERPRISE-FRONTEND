'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { usePermissions } from '@/hooks/usePermissions';
import { getTrapSeverity } from '@/utils/constants/trap-explorer';
import { copyToClipboard } from '@/utils/copyToClipboard';
import { formatTrapCount, getTrapSourceName } from '@/utils/network-monitoring/trap-format';
import styles from './styles.module.css';
import { formatDay, formatTime } from '@/utils/time';

const Meta = ({ label, value, accent = false }) => (
  value ? (
    <div className={styles.metaItem}>
      <span className={styles.metaLabel}>{label}</span>
      <span className={clsx(styles.metaValue, accent && styles.metaValueAccent)}>{value}</span>
    </div>
  ) : null
);

export const TrapListRow = ({ trap, isExpanded, onToggle, onViewHistory, onAcknowledge }) => {
  const { can } = usePermissions();
  const { icon, color } = getTrapSeverity(trap);

  const handleCopy = async () => {
    if (await copyToClipboard(trap.message)) toast.success('Message copied');
    else toast.error('The message could not be copied');
  };

  return (
    <div className={styles.accordionRow} data-expanded={isExpanded}>
      <div className={styles.rowMain} onClick={onToggle}>
        <div className={styles.rowIdentity}>
          <div
            className={clsx(styles.rowIcon, isExpanded ? styles.rowIconExpanded : styles.rowIconDefault)}
            style={{ '--severity': color }}
          >
            <Icon icon={icon} width={18} height={18} />
          </div>
          <div className={styles.rowInfo}>
            <span className={styles.rowName}>{trap.name}</span>
            <span className={styles.rowSub} title={trap.message}>{trap.message}</span>
          </div>
        </div>

        <div className={styles.columnSource}>
          <div className={styles.sourceText} title={trap.source}>
            <Icon icon="mdi:ip-network" width={14} />
            <span className={styles.sourceName}>{getTrapSourceName(trap)}</span>
          </div>
        </div>

        <div className={styles.columnStats}>
          <span className={styles.countLabel}>Occurrences</span>
          <span className={styles.countValue}>{trap.count}</span>
        </div>

        <div className={styles.columnTime}>
          <span className={styles.timeLabel}>Last Seen</span>
          <span className={styles.timeValue}>{formatDay(trap.timestamp)}</span>
          <span className={styles.rowSub}>{formatTime(trap.timestamp, { seconds: true })}</span>
        </div>

        <div className={styles.rowStatus}>
          <Badge variant={trap.acknowledged ? 'success' : 'info'}>
            {trap.acknowledged ? 'Acknowledged' : 'New Trap'}
          </Badge>
        </div>

        <div className={styles.rowAction}>
          <Button
            variant="ghost"
            size="icon"
            className={styles.historyBtn}
            onClick={(e) => {
              e.stopPropagation();
              onViewHistory();
            }}
            title="View history"
          >
            <Icon icon="mdi:history" width={18} height={18} />
          </Button>
          <div className={styles.chevron}>
            <Icon icon="mdi:chevron-down" width={18} height={18} />
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className={styles.rowDetails}>
          <div className={styles.detailsContentWrapper}>
            <div className={styles.detailSection}>
              <h4 className={styles.sectionTitle}>
                <Icon icon="mdi:text-box-search-outline" />
                Message
              </h4>
              <div className={styles.messageBoxWrapper}>
                <div className={styles.messageHeader}>
                  <span className={styles.messageFormat}>{trap.name}</span>
                  <Button variant="ghost" size="icon" className={styles.copyBtn} title="Copy message" onClick={handleCopy}>
                    <Icon icon="mdi:content-copy" width={14} />
                  </Button>
                </div>
                <div className={styles.messageBox}>{trap.message}</div>
              </div>
            </div>

            <div className={styles.detailSection}>
              <h4 className={styles.sectionTitle}>
                <Icon icon="mdi:cog-box" />
                Technical Metadata
              </h4>
              <div className={styles.metadataGrid}>
                <Meta label="Object Identifier (OID)" value={trap.trapOid} />
                <div className={styles.metaRow}>
                  <Meta label="Source Address" value={trap.source} />
                  <Meta label="Device" value={trap.deviceName || 'Not a monitored device'} />
                </div>
                <div className={styles.metaRow}>
                  <Meta label="Interface" value={trap.interface} accent />
                  <Meta label="Interface Status" value={trap.status} />
                </div>
                <div className={styles.metaRow}>
                  <Meta label="Facility" value={trap.facility} />
                  <Meta label="Mnemonic" value={trap.mnemonic} />
                </div>
                <Meta label="User" value={trap.user} />
              </div>
            </div>

            <div className={styles.detailSection}>
              <h4 className={styles.sectionTitle}>
                <Icon icon="mdi:calendar-clock" />
                Status
              </h4>
              <div className={styles.timeline}>
                <div className={styles.timelineItem}>
                  <div className={styles.timelinePoint} style={{ background: color }} />
                  <div className={styles.timelineContent}>
                    <div className={styles.timelineHeader}>
                      <span className={styles.timelineLabel}>Last received</span>
                      <span className={styles.timelineTime}>{formatTime(trap.timestamp, { seconds: true })}</span>
                    </div>
                    <div className={styles.timelineSub}>{formatTrapCount(trap.count)}</div>
                  </div>
                </div>
                <div className={styles.timelineItem}>
                  <div
                    className={styles.timelinePoint}
                    style={trap.acknowledged ? { background: 'var(--color-success)' } : undefined}
                  />
                  <div className={styles.timelineContent}>
                    <div className={styles.timelineHeader}>
                      <span className={styles.timelineLabel}>
                        {trap.acknowledged ? 'Acknowledged' : 'Not acknowledged yet'}
                      </span>
                    </div>
                    {!trap.acknowledged && can('traps', 'write') && (
                      <Button variant="ghost" size="sm" onClick={onAcknowledge}>
                        <Icon icon="mdi:check-circle-outline" width={14} />
                        Acknowledge
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
