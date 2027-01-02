'use client';

import { SeverityBadge } from '@/components/features/trap-explorer/severity-badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useEffect, useRef, useState } from 'react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { getTrapSourceName } from '@/utils/network-monitoring/trap-format';
import styles from './styles.module.css';
import { formatTime } from '@/utils/time';

/** The traps that arrived since the page was opened. */
const Viewer = ({ onClose }) => {
  const { liveTraps, isLive } = useTrapExplorer();
  const [paused, setPaused] = useState(null); // the traps on screen when Pause was pressed
  const [cleared, setCleared] = useState([]);
  const [filterText, setFilterText] = useState('');
  const logsEndRef = useRef(null);

  const text = filterText.toLowerCase();
  const logs = (paused || liveTraps).filter(
    (trap) => !cleared.includes(trap.key)
      && [trap.message, trap.name, trap.source, trap.deviceName].some((value) => value?.toLowerCase().includes(text))
  );

  useEffect(() => {
    if (!paused) logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveTraps, paused]);

  const status = paused ? 'Paused' : isLive ? 'Live' : 'Not connected';

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <div className={styles.title}>
            <Icon icon="mdi:pulse" width={24} height={24} className={styles.icon} />
            <h2>Live Trap Viewer</h2>
          </div>
          <div className={styles.actions}>
            <div className={styles.statusIndicator}>
              <span className={`${styles.dot} ${status === 'Live' ? styles.active : styles.paused}`} />
              {status}
            </div>
            <Button variant="ghost" size="icon" className={styles.closeBtn} onClick={onClose}>
              <Icon icon="mdi:close" width={24} height={24} />
            </Button>
          </div>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.searchBox}>
            <div className={styles.searchBar}>
              <Icon icon="mdi:magnify" width={16} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="Filter logs..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className={styles.searchInput}
              />
              {filterText && (
                <button className={styles.searchClearBtn} onClick={() => setFilterText('')} aria-label="Clear">
                  <Icon icon="mdi:close-circle" width={14} />
                </button>
              )}
            </div>
          </div>
          <div className={styles.controls}>
            <Button variant="ghost" className={styles.controlBtn} onClick={() => setPaused(paused ? null : liveTraps)}>
              <Icon icon={paused ? 'mdi:play' : 'mdi:pause'} width={18} height={18} />
              {paused ? 'Resume' : 'Pause'}
            </Button>
            <Button variant="ghost" className={styles.controlBtn} onClick={() => setCleared((paused || liveTraps).map((trap) => trap.key))}>
              <Icon icon="mdi:delete-sweep" width={18} height={18} />
              Clear
            </Button>
          </div>
        </div>

        <div className={styles.logContainer}>
          <table className={styles.logTable}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Severity</th>
                <th>Source</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.key} className={styles.logRow}>
                  <td className={styles.timeCell}>{formatTime(log.timestamp, { seconds: true })}</td>
                  <td>
                    <SeverityBadge trap={log} />
                  </td>
                  <td className={styles.sourceCell}>{getTrapSourceName(log)}</td>
                  <td className={styles.messageCell}>{log.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div ref={logsEndRef} />
          {logs.length === 0 && (
            <div className={styles.emptyState}>Waiting for incoming traps...</div>
          )}
        </div>
      </div>
    </div>
  );
};

export const LiveTrapViewer = () => {
  const { showLiveViewer, setShowLiveViewer } = useTrapExplorer();
  return showLiveViewer ? <Viewer onClose={() => setShowLiveViewer(false)} /> : null;
};
