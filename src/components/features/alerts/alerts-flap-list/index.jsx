'use client';

import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { AlertsTable } from '@/components/features/alerts/shared/alerts-table';
import { DeviceBadge } from '@/components/features/alerts/shared/device-badge';
import sharedStyles from '@/components/features/alerts/shared/styles.module.css';
import { useAlerts } from '@/hooks/alerts';
import { formatDayTime } from '@/utils/time';

export const AlertsFlapList = () => {
  const router = useRouter();
  const { list, currentPage, itemsPerPage, hasDateRange } = useAlerts();

  return (
    <AlertsTable
      total={list?.total}
      header={
        <>
          <p className={sharedStyles.listNote}>
            Problems that keep coming back: the same alert on the same device, {list?.minFlaps} times or more
            {hasDateRange ? ' in the selected period' : ` in the last ${list?.days} days`}.
            Cleared alerts are counted too.
          </p>
          <div className={clsx(sharedStyles.tableHeaderRow, sharedStyles.flapGrid)}>
            <span>#</span>
            <span>Device</span>
            <span>Alert</span>
            <span>Times happened</span>
            <span>Total time open</span>
            <span>Last change</span>
            <span>Now</span>
            <span />
          </div>
        </>
      }
    >
      {list?.items.map((flap, i) => (
        <div key={`${flap.deviceIp}|${flap.alert}|${flap.instance}`} className={sharedStyles.accordionRow}>
          <div className={clsx(sharedStyles.rowMain, sharedStyles.flapGrid)}
            onClick={() => router.push(`/alerts/${flap.alertId}`)}>
            <span className={sharedStyles.monitorText}>{(currentPage - 1) * itemsPerPage + i + 1}</span>
            <DeviceBadge name={flap.deviceName} ip={flap.deviceIp} category={flap.category} />
            <span className={sharedStyles.alertName}>
              {flap.alert}
              {flap.instance && ` · ${flap.instance}`}
            </span>
            <span className={sharedStyles.flapCount}>{flap.count}</span>
            <span className={sharedStyles.durationText}>{flap.totalDuration}</span>
            <span className={sharedStyles.durationText}>{formatDayTime(flap.lastChange, { seconds: true })}</span>
            <span className={`${sharedStyles.badgeVal} ${flap.isActive ? sharedStyles.valDown : sharedStyles.valCleared}`}>
              {flap.isActive ? 'Open' : 'Cleared'}
            </span>
            <Icon icon="mdi:open-in-new" width={18} className={sharedStyles.monitorText} />
          </div>
        </div>
      ))}
    </AlertsTable>
  );
};
