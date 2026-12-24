'use client';

import { Icon } from '@iconify/react';
import { CreateTicket } from '@/components/features/ticketing/ticketing-action-sidebar/create-ticket';
import { OpenTickets } from '@/components/features/ticketing/ticketing-action-sidebar/open-tickets';
import { TicketDetails } from '@/components/features/ticketing/ticketing-action-sidebar/ticket-details';
import { useTicketing } from '@/hooks/ticketing';
import styles from './styles.module.css';

const MODES = {
  create: { title: 'Create Ticket', icon: 'mdi:plus-circle', Content: CreateTicket },
  'open-tickets': { title: 'Open Tickets', icon: 'mdi:bell', Content: OpenTickets },
  details: { title: 'Ticket Details', icon: 'mdi:ticket-account', Content: TicketDetails },
};

export const TicketingActionSidebar = () => {
  const { sidebarState, handleCloseSidebar } = useTicketing();
  if (!sidebarState.isOpen) return null;

  const { title, icon, Content } = MODES[sidebarState.mode];

  return (
    <div className={styles.sidebarOverlay} onClick={handleCloseSidebar}>
      <div className={styles.sidebar} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <Icon icon={icon} width={24} height={24} className={styles.headerIcon} />
            <h2>{title}</h2>
          </div>
          <button type="button" className={styles.closeBtn} onClick={handleCloseSidebar} aria-label="Close">
            <Icon icon="mdi:close" width={24} height={24} />
          </button>
        </div>

        <div className={styles.content}>
          <Content />
        </div>
      </div>
    </div>
  );
};
