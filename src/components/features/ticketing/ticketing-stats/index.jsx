'use client';

import { TicketingChart } from '@/components/features/ticketing/ticketing-chart';
import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import { buildSparklineOption } from '@/hooks/ticketing/ticketing-chart-options';
import { TICKET_STATUSES } from '@/utils/constants/ticketing';
import { useTicketing } from '@/hooks/ticketing';
import { useMemo } from 'react';

export const TicketingStats = () => {
  const { statusCounts, summary, setActiveCategory, hasDateRange } = useTicketing();

  // Small line under each number, last 14 days or the date range: open and acknowledged at the end of each
  // day (or hour), closed per day
  const sparklines = useMemo(() => {
    const perDay = (field) => (summary?.timeline || []).map((day) => day[field]);
    return {
      open: perDay('open'),
      acknowledged: perDay('acknowledged'),
      closed: perDay('finished'),
    };
  }, [summary]);

  const options = useMemo(
    () => TICKET_STATUSES.map(({ id, color }) => buildSparklineOption(sparklines[id], color)),
    [sparklines]
  );

  return (
    <div className={sharedStyles.realtimeGrid}>
      {TICKET_STATUSES.map(({ id, label, color }, index) => (
        <button
          key={id}
          type="button"
          className={sharedStyles.metricWidget}
          onClick={() => setActiveCategory(id)}
          title={`Show the ${label.toLowerCase()} tickets${hasDateRange ? ' that were created in the selected period' : ''}`}
        >
          <span className={sharedStyles.statValue} style={{ color }}>{statusCounts[id]}</span>
          <span className={sharedStyles.statLabel}>{label} Tickets</span>
          <span className={sharedStyles.sparklineWrap}>
            <TicketingChart option={options[index]} size="sm" />
          </span>
        </button>
      ))}
    </div>
  );
};
