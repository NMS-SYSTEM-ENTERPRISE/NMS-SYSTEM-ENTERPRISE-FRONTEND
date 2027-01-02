'use client';

import { Input } from '@/components/ui/input';
import sharedStyles from '@/components/features/alarm-history/shared/styles.module.css';
import { useAlarmHistory } from '@/hooks/alarm-history';
import { formatDayTime } from '@/utils/time';

export const AlarmHistoryPolicyTable = () => {
  const { searchQuery, setSearchQuery, alertRows } = useAlarmHistory();

  return (
    <>
      <div className={sharedStyles.rightPanel}>
        <div className={sharedStyles.searchBox}>
          <Input
            type="text"
            placeholder="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon="mdi:magnify"
            className={sharedStyles.searchField}
          />
        </div>
      </div>

      <div className={sharedStyles.tableSection}>
        <table className={sharedStyles.table}>
          <thead>
            <tr>
              <th>Alert</th>
              <th>Alert ID</th>
              <th>Type</th>
              <th>Device</th>
              <th>First Seen</th>
            </tr>
          </thead>
          <tbody>
            {alertRows.map((item) => (
              <tr key={item.id}>
                <td>
                  <span className={sharedStyles.policyName}>{item.alert}</span>
                </td>
                <td>{item.id}</td>
                <td>
                  <span className={sharedStyles.typeTag}>{item.type}</span>
                </td>
                <td>{item.deviceName || item.deviceIp}</td>
                <td>{formatDayTime(item.firstSeen, { seconds: true })}</td>
              </tr>
            ))}
            {alertRows.length === 0 && (
              <tr>
                <td colSpan={5}>No alert found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};
