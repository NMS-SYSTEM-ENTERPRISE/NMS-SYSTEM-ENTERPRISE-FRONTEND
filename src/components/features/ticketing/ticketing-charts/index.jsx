'use client';

import { useMemo } from 'react';
import clsx from 'clsx';
import { TicketingChart } from '@/components/features/ticketing/ticketing-chart';
import { getStatusClass } from '@/components/features/ticketing/shared/badges';
import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import {
  buildPerDayOption,
  buildStatusPieOption,
  buildWorkloadOption,
} from '@/hooks/ticketing/ticketing-chart-options';
import { isHourly } from '@/components/features/alerts/alert-chart/options';
import { TICKET_STATUSES } from '@/utils/constants/ticketing';
import { useTicketing } from '@/hooks/ticketing';

const Card = ({ title, empty, children }) => (
  <div className={sharedStyles.distributionCard}>
    <span className={sharedStyles.subHeader}>{title}</span>
    {empty ? <div className={clsx(sharedStyles.emptyState, sharedStyles.cardEmpty)}>{empty}</div> : children}
  </div>
);

export const TicketingCharts = () => {
  const { summary, statusCounts, tickets, handleOpenSidebar, hasDateRange } = useTicketing();
  const total = summary?.total_tickets || 0;
  const workload = summary?.workload;
  const timeline = summary?.timeline;

  const noTickets = hasDateRange ? 'No ticket was created in the selected period.' : 'There are no tickets yet.';
  const step = isHourly((timeline || []).map(({ day }) => day)) ? 'Hour' : 'Day';

  const pieOption = useMemo(() => buildStatusPieOption(statusCounts, total), [statusCounts, total]);
  const perDayOption = useMemo(() => buildPerDayOption(timeline || []), [timeline]);
  const workloadOption = useMemo(() => buildWorkloadOption(workload || []), [workload]);

  return (
    <div className={sharedStyles.distributionGrid}>
      <Card title="Ticket Distribution" empty={total === 0 && noTickets}>
        <div className={sharedStyles.chartFlex}>
          <TicketingChart option={pieOption} size="pie" />
          <div className={sharedStyles.legendList}>
            {TICKET_STATUSES.map(({ id, label, color }) => (
              <div key={id} className={sharedStyles.legendRow}>
                <span className={sharedStyles.legendDot} style={{ background: color }} />
                {label}
                <span className={sharedStyles.legendCount}>{statusCounts[id]}</span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card title={hasDateRange ? `Tickets Per ${step} (Selected Period)` : 'Tickets Per Day (Last 14 Days)'}>
        <TicketingChart option={perDayOption} size="bar" />
      </Card>

      <Card title="Technician Workload" empty={!workload?.length && 'No open or acknowledged tickets.'}>
        <TicketingChart option={workloadOption} size="bar" />
      </Card>

      <Card title="Latest Tickets" empty={tickets.length === 0 && noTickets}>
        <div>
          {tickets.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              className={sharedStyles.latestRow}
              onClick={() => handleOpenSidebar('details', ticket)}
            >
              <span className={sharedStyles.ticketId}>{ticket.ref}</span>
              <span className={sharedStyles.subjectLink}>{ticket.subject}</span>
              <span>
                <span className={clsx(sharedStyles.statusBadge, getStatusClass(ticket.status))}>{ticket.status}</span>
              </span>
              <span className={sharedStyles.createdDate}>{ticket.created}</span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
};
