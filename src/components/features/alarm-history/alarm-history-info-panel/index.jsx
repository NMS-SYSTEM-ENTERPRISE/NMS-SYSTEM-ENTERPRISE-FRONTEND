'use client';

import { Badge } from '@/components/ui/badge';
import sharedStyles from '@/components/features/alarm-history/shared/styles.module.css';
import { useAlarmHistory } from '@/hooks/alarm-history';
import { formatDayTime } from '@/utils/time';

export const AlarmHistoryInfoPanel = () => {
  const { alert, history } = useAlarmHistory();

  const rows = [
    { label: 'Device', value: alert.deviceName || alert.deviceIp },
    { label: 'IP', value: alert.deviceIp },
    { label: 'Alert ID', value: alert.id },
    { label: 'Alert', value: alert.alert },
    { label: 'Checked by', value: alert.metric },
    { label: `Times opened in ${history.days} days`, value: history.occurrences },
    { label: 'First seen', value: formatDayTime(alert.firstSeen, { seconds: true }) },
  ];

  return (
    <div className={sharedStyles.leftPanel}>
      <div className={sharedStyles.infoCard}>
        {rows.map((row) => (
          <div key={row.label} className={sharedStyles.infoRow}>
            <span className={sharedStyles.infoLabel}>{row.label}</span>
            <span className={sharedStyles.infoValue}>{row.value}</span>
          </div>
        ))}
        <div className={sharedStyles.infoRow}>
          <span className={sharedStyles.infoLabel}>Severity</span>
          {alert.isActive ? (
            <Badge variant="danger" className={sharedStyles.severityBadge}>
              {alert.severity}
            </Badge>
          ) : (
            <Badge variant="success">cleared</Badge>
          )}
        </div>
      </div>
    </div>
  );
};
