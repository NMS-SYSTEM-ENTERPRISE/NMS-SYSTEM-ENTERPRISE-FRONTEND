'use client';

import { Badge } from '@/components/ui/badge';
import sharedStyles from '@/components/features/slo-detail/shared/styles.module.css';
import { STATUS_LABEL, STATUS_VARIANT, formatPercent } from '@/utils/constants/service-level';
import { Icon } from '@iconify/react';

export const SloMonitorsSection = ({ monitors, label }) => (
  <div className={sharedStyles.timelineStrip}>
    {monitors.map((mon) => (
      <div key={mon.ip} className={sharedStyles.historyRow}>
        <div className={`${sharedStyles.iconWrapper} ${sharedStyles.monitorIconWrapper}`}>
          <Icon icon="ph:monitor-bold" width={18} />
        </div>
        <div className={sharedStyles.historyInfo}>
          <span className={sharedStyles.historyTitle}>{mon.name}</span>
          <span className={sharedStyles.historySub}>
            {[mon.ip, mon.deviceType].filter(Boolean).join(' • ')}
          </span>
        </div>
        <div className={sharedStyles.monitorStatusContainer}>
          <div className={sharedStyles.monitorAvailability}>
            <div className={sharedStyles.monitorAvailabilityValue}>{formatPercent(mon.achieved)}</div>
            <div className={sharedStyles.monitorAvailabilityLabel}>{label.toUpperCase()}</div>
          </div>
          <Badge variant={STATUS_VARIANT[mon.status]}>
            {STATUS_LABEL[mon.status]}
          </Badge>
        </div>
      </div>
    ))}
  </div>
);
