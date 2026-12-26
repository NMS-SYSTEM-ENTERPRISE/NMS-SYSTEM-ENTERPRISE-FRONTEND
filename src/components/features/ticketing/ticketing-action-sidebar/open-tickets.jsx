'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { useTicketing } from '@/hooks/ticketing';
import styles from './styles.module.css';

/** Behind the bell: the newest tickets nobody has acknowledged yet. */
export const OpenTickets = () => {
  const { loadOpenTickets, handleOpenSidebar, handleCloseSidebar, setActiveCategory, summary, hasDateRange } = useTicketing();
  const [tickets, setTickets] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isMounted = true;
    loadOpenTickets()
      .then((loaded) => isMounted && setTickets(loaded))
      .catch(() => isMounted && setFailed(true));
    return () => {
      isMounted = false;
    };
  }, [loadOpenTickets]);

  if (failed) return <div className={styles.emptyState}>The open tickets could not be loaded.</div>;
  if (!tickets) return <div className={styles.emptyState}>Loading...</div>;
  if (tickets.length === 0) return <div className={styles.emptyState}>{hasDateRange ? 'No open tickets from the selected period.' : 'There are no open tickets.'}</div>;

  return (
    <div className={styles.section}>
      <div className={styles.alertList}>
        {tickets.map((ticket) => (
          <button
            key={ticket.id}
            type="button"
            className={styles.alertItem}
            onClick={() => handleOpenSidebar('details', ticket)}
          >
            <span className={styles.alertIcon}>
              <Icon icon="mdi:bell-ring" width={16} height={16} />
            </span>
            <span className={styles.alertContent}>
              <span className={styles.alertTitle}>{ticket.ref}</span>
              <span className={styles.alertTime}>{ticket.created}</span>
              <span className={styles.alertMsg}>{ticket.subject}</span>
            </span>
          </button>
        ))}
      </div>
      {summary?.open_tickets > tickets.length && (
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => {
            setActiveCategory('open');
            handleCloseSidebar();
          }}
        >
          See all {summary.open_tickets} open tickets
        </button>
      )}
    </div>
  );
};
