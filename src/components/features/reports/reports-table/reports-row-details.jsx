'use client';

import { Icon } from '@iconify/react';
import sharedStyles from '@/components/features/reports/shared/styles.module.css';

const SHOWN_NAMES = 3;

const shorten = (names) =>
  names.length > SHOWN_NAMES
    ? `${names.slice(0, SHOWN_NAMES).join(', ')} and ${names.length - SHOWN_NAMES} more`
    : names.join(', ');

const InfoRow = ({ icon, color, label, value, title }) => (
  <div className={sharedStyles.infoRow}>
    <span className={sharedStyles.infoLabel}>
      <Icon icon={icon} width={14} className={`${sharedStyles.labelIcon} ${sharedStyles[color]}`} />
      {label}
    </span>
    <span className={sharedStyles.infoCapsule} title={title}>
      {value}
    </span>
  </div>
);

export const ReportsRowDetails = ({ report }) => {
  const { devices, groups, metrics } = report;
  const created = report.created_at
    ? new Date(report.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Part of the NMS';

  return (
    <div className={sharedStyles.rowDetails}>
      <div className={sharedStyles.detailsContainer}>
        <div className={sharedStyles.infoSection}>
          <InfoRow icon="mdi:file-document" color="labelIconCyan" label="Shows" value={report.type} />
          <InfoRow icon="mdi:clock-outline" color="labelIconAmber" label="Time Period" value={report.period} />
          <InfoRow icon="mdi:calendar-plus" color="labelIconViolet" label="Created" value={created} />
        </div>
        <div className={sharedStyles.infoSection}>
          {(devices.length > 0 || groups.length === 0) && (
            <InfoRow
              icon="mdi:server-network"
              color="labelIconCyan"
              label="Devices"
              value={shorten(devices) || 'All Devices'}
              title={devices.join(', ')}
            />
          )}
          {groups.length > 0 && (
            <InfoRow
              icon="mdi:folder"
              color="labelIconAmber"
              label="Groups"
              value={shorten(groups)}
              title={groups.join(', ')}
            />
          )}
          {metrics.length > 0 && (
            <InfoRow icon="mdi:speedometer" color="labelIconGreen" label="Metrics" value={metrics.join(', ')} />
          )}
        </div>
      </div>
    </div>
  );
};
