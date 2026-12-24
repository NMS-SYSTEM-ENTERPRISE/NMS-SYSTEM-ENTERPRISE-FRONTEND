'use client';

import sharedStyles from '@/components/features/log-management/live-trail/shared/styles.module.css';
import { useLogManagementLiveTrail } from '@/hooks/log-management-live-trail';

export const LiveTrailFooter = () => {
  const { isStreaming, isPaused, hasFailed, logs, visibleLogs } = useLogManagementLiveTrail();
  if (!isStreaming && !logs.length) return null;

  let status = ['Streaming', sharedStyles.statusStreaming];
  if (!isStreaming) status = ['Stopped', ''];
  else if (isPaused) status = ['Paused', sharedStyles.statusPaused];
  else if (hasFailed) status = ['No answer from the server, trying again', sharedStyles.statusFailed];

  return (
    <footer className={sharedStyles.footer}>
      <div className={sharedStyles.footerStat}>
        <span className={sharedStyles.footerLabel}>Lines:</span>
        <span className={sharedStyles.footerValue}>
          {visibleLogs.length === logs.length ? logs.length : `${visibleLogs.length} of ${logs.length}`}
        </span>
      </div>
      <div className={sharedStyles.footerStat}>
        <span className={sharedStyles.footerLabel}>Status:</span>
        <span className={`${sharedStyles.footerValue} ${status[1]}`}>{status[0]}</span>
      </div>
    </footer>
  );
};
