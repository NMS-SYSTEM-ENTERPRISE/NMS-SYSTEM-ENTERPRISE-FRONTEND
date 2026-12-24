'use client';

import sharedStyles from '@/components/features/alerts/shared/styles.module.css';
import { AlertsTable } from '@/components/features/alerts/shared/alerts-table';
import { useAlerts } from '@/hooks/alerts';
import { AlertsListRow } from './alerts-list-row';

export const AlertsList = () => {
  const { list, currentPage, itemsPerPage, expandedRows, toggleRow, handleAcknowledge } = useAlerts();

  return (
    <AlertsTable
      total={list?.total_alerts}
      header={
        <div className={sharedStyles.tableHeaderRow}>
          <span>#</span>
          <span>Device</span>
          <span>Alert</span>
          <span>Severity</span>
          <span>Value</span>
          <span>Duration</span>
          <span />
          <span />
        </div>
      }
    >
      {list?.items.map((alert, i) => (
        <AlertsListRow
          key={alert.id}
          alert={alert}
          number={(currentPage - 1) * itemsPerPage + i + 1}
          isExpanded={expandedRows.has(alert.id)}
          onToggle={() => toggleRow(alert.id)}
          onAcknowledge={(acknowledged) => handleAcknowledge(alert.id, acknowledged)}
        />
      ))}
    </AlertsTable>
  );
};
