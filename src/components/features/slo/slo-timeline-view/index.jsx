'use client';

import { useSlo } from '@/hooks/slo';
import { groupLabel } from '@/utils/constants/service-level';
import styles from './styles.module.css';
import { formatDay } from '@/utils/time';

/** The days of the last two weeks on which a target was missed. */
export const SloTimelineView = () => {
  const { timeline, isFirstLoad, errorMessage } = useSlo();
  const emptyText = isFirstLoad ? 'Loading…' : errorMessage || 'No target was missed.';

  return (
    <div className={styles.timelineView}>
      <h3 className={styles.sectionTitle}>Missed targets, last 14 days</h3>

      {timeline.length === 0 && <div className={styles.timelineItem}>{emptyText}</div>}
      {timeline.map((day) => (
        <div key={day.date} className={styles.timelineDay}>
          <div className={styles.timelineDayHeader}>
            <span>{formatDay(day.date)}</span>
          </div>
          <div className={styles.timelineItems}>
            {day.events.map((item) => (
              <div key={item.sloId} className={styles.timelineItem}>
                <div className={styles.timelineDot} aria-hidden />
                <div className={styles.timelineSlo}>{groupLabel(item.slo)}</div>
                <div className={styles.timelineEvent}>{item.event}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
