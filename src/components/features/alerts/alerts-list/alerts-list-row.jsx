'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { DeviceBadge } from '@/components/features/alerts/shared/device-badge';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';
import { usePermissions } from '@/hooks/usePermissions';
import { getAlertSeverityClassSuffix } from '@/utils/constants/alerts';
import { formatDayTime } from '@/utils/time';

const Detail = ({ label, children }) => (
  <div className={sharedStyles.metaItem}>
    <span className={sharedStyles.metaLabel}>{label}</span>
    <span className={sharedStyles.metaValue}>{children}</span>
  </div>
);

export const AlertsListRow = ({ alert, number, isExpanded, onToggle, onAcknowledge }) => {
  const router = useRouter();
  const canAcknowledge = usePermissions().can('alerts', 'write');
  const severity = getAlertSeverityClassSuffix(alert.severity);

  return (
    <div className={sharedStyles.accordionRow} data-expanded={isExpanded}>
      <div className={sharedStyles.rowMain} onClick={onToggle}>
        <span className={sharedStyles.monitorText}>{number}</span>
        <DeviceBadge name={alert.deviceName} ip={alert.deviceIp} category={alert.category} />
        <div className={sharedStyles.alertIdentity}>
          <div className={`${sharedStyles.severityCircle} ${sharedStyles[`severity${severity}`]}`} />
          <span className={sharedStyles.alertName}>
            {alert.alert}
            {alert.instance && ` · ${alert.instance}`}
          </span>
        </div>
        <span className={sharedStyles.durationText}>{severity}</span>
        <span className={`${sharedStyles.badgeVal} ${sharedStyles[`val${severity}`]}`} title={alert.value}>
          {alert.value}
        </span>
        <span className={sharedStyles.durationText}>{alert.duration}</span>
        <Button
          variant="ghost"
          size="icon"
          className={sharedStyles.linkBtn}
          onClick={(e) => {
            e.stopPropagation();
            router.push(`/alerts/${alert.id}`);
          }}
          title="View details"
        >
          <Icon icon="mdi:open-in-new" width={18} />
        </Button>
        <Icon
          icon="mdi:chevron-down"
          width={20}
          className={clsx(sharedStyles.chevron, isExpanded && sharedStyles.chevronExpanded)}
        />
      </div>

      {isExpanded && (
        <div className={sharedStyles.rowDetails}>
          <div className={sharedStyles.detailsGrid}>
            <div className={sharedStyles.detailSection}>
              <span className={sharedStyles.detailTitle}>What happened</span>
              <div className={sharedStyles.metaGrid}>
                <Detail label="Checked by">{alert.metric}</Detail>
                <Detail label="Limit">{alert.threshold}</Detail>
                <Detail label="Value">{alert.value}</Detail>
                <Detail label="Device category">{alert.category}</Detail>
              </div>
            </div>
            <div className={sharedStyles.detailSection}>
              <span className={sharedStyles.detailTitle}>When</span>
              <div className={sharedStyles.metaGrid}>
                <Detail label="First seen">{formatDayTime(alert.firstSeen, { seconds: true })}</Detail>
                <Detail label={alert.isActive ? 'Last seen' : 'Cleared'}>{formatDayTime(alert.lastSeen, { seconds: true })}</Detail>
              </div>
            </div>
            <div className={sharedStyles.detailSection}>
              <span className={sharedStyles.detailTitle}>Follow-up</span>
              <div className={sharedStyles.metaGrid}>
                <Detail label="Ticket">{alert.incidentDetails || 'No ticket'}</Detail>
                <Detail label="Acknowledged">{alert.acknowledged ? 'Yes' : 'No'}</Detail>
              </div>
              {alert.isActive && canAcknowledge && (
                <Button variant="ghost" className={sharedStyles.ackBtn}
                  onClick={() => onAcknowledge(!alert.acknowledged)}>
                  <Icon icon="mdi:check" width={16} />
                  {alert.acknowledged ? 'Remove acknowledgement' : 'Acknowledge'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
