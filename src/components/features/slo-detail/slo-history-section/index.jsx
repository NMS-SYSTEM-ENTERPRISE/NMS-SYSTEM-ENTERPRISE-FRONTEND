'use client';

import { Badge } from '@/components/ui/badge';
import sharedStyles from '@/components/features/slo-detail/shared/styles.module.css';
import { STATUS_LABEL, STATUS_VARIANT, formatPercent } from '@/utils/constants/service-level';
import clsx from 'clsx';

const dayColor = (value, target) => {
  if (value === null) return sharedStyles.sparklineNone;
  return value >= target ? sharedStyles.sparklineSuccess : sharedStyles.sparklineDanger;
};

/** One block per day of the week: target met, missed, or not measured. */
export const SloHistorySection = ({ history }) => (
  <div className={sharedStyles.timelineStrip}>
    {history.map((week) => (
      <div key={week.name} className={sharedStyles.historyRow}>
        <div className={sharedStyles.historyInfo}>
          <span className={sharedStyles.historyTitle}>{week.name}</span>
          <span className={sharedStyles.historySub}>
            Target: {week.target}% • Result: {week.achieved}%
          </span>
        </div>
        <div className={sharedStyles.historyViz}>
          {week.days.map((day) => (
            <div
              key={day.label}
              title={`${day.label}: ${day.value === null ? 'not measured' : formatPercent(day.value)}`}
              className={clsx(sharedStyles.historyBlock, dayColor(day.value, week.target))}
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
