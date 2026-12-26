'use client';

import { Badge } from '@/components/ui/badge';
import sharedStyles from '@/components/features/slo-detail/shared/styles.module.css';
import { STATUS_LABEL, STATUS_VARIANT, formatPercent } from '@/utils/constants/service-level';
import clsx from 'clsx';
import { formatDay, formatShortDay } from '@/utils/time';

const getDayColor = (value, target) => {
  if (value === null) return sharedStyles.sparklineNone;
  return value >= target ? sharedStyles.sparklineSuccess : sharedStyles.sparklineDanger;
};

/** One block per day of the week: target met, missed, or not measured. */
export const SloHistorySection = ({ history }) => (
  <div className={sharedStyles.timelineStrip}>
    {history.map((week) => (
      <div key={week.first_day} className={sharedStyles.historyRow}>
        <div className={sharedStyles.historyInfo}>
          <span className={sharedStyles.historyTitle}>{formatShortDay(week.first_day)} - {formatDay(week.last_day)}</span>
          <span className={sharedStyles.historySub}>
            Target: {week.target}% • Result: {week.achieved}%
          </span>
        </div>
        <div className={sharedStyles.historyViz}>
          {week.days.map((day) => (
            <div
              key={day.day}
              title={`${formatDay(day.day)}: ${day.value === null ? 'not measured' : formatPercent(day.value)}`}
              className={clsx(sharedStyles.historyBlock, getDayColor(day.value, week.target))}
            />
          ))}
        </div>
        <div className={sharedStyles.historyStatusWrapper}>
          <Badge variant={STATUS_VARIANT[week.status]}>{STATUS_LABEL[week.status]}</Badge>
        </div>
      </div>
    ))}
  </div>
);
