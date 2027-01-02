'use client';

import { useDateRange } from '@/contexts/date-range';
import { getVmJobs } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import { useEffect, useRef } from 'react';
import { JOB_STATE } from '../shared/format';
import { Badge, DateRangeNote, List, LoadError, Panel } from '../shared/parts';
import styles from '../shared/virtualization.module.css';

const POLL_INTERVAL_MS = 4000;

const COLUMNS = [
  { key: 'vm_name', label: 'Name', render: (job) => <span className={styles.name}>{job.vm_name}</span> },
  { key: 'state', label: 'State', render: (job) => (
    <>
      <Badge states={JOB_STATE} value={job.state} />
      {job.state === 'running' && job.progress != null && <span className={styles.sub}>{job.progress}%</span>}
      {job.state === 'unknown' && <span className={styles.sub}>Look for the machine in the list</span>}
      {job.error && <span className={styles.sub}>{job.error}</span>}
    </>
  ) },
  { key: 'template_name', label: 'Template' },
  { key: 'username', label: 'Created by' },
  { key: 'time', label: 'Started', render: (job) => formatDateTime(job.time) },
];

/** The machines created here in the period of the top bar, or in the last day. */
export const VmJobs = ({ createdCount, onFinished }) => {
  const { hasDateRange, timeParams } = useDateRange();
  const { data, error, reload } = useLoader(
    () => getVmJobs(timeParams).then((jobs) => ({ jobs, timeParams })),
    [createdCount, timeParams]
  );
  const jobs = data?.jobs;
  const runningCount = jobs?.filter((job) => job.state === 'running').length || 0;
  usePolling(() => reload(true), POLL_INTERVAL_MS, runningCount > 0);

  const previousCount = useRef(0);
  useEffect(() => {
    if (runningCount < previousCount.current) onFinished();
    previousCount.current = runningCount;
  }, [runningCount, onFinished]);

  // While a machine is being created the last list of the same period stays
  if (error && (!runningCount || data.timeParams !== timeParams))
    return (
      <LoadError
        message={(
          <>
            The list of created machines could not be loaded.{' '}
            <button type="button" className={ncm.linkButton} onClick={() => reload()}>Try again</button>
          </>
        )}
      />
    );
  if (!jobs) return null;
  return (
    <>
      <DateRangeNote>
        {jobs.length
          ? 'The first list shows the machines created from the NMS in the selected period.'
          : 'No machine was created from the NMS in the selected period.'}
      </DateRangeNote>
      {jobs.length > 0 && (
        <Panel title={hasDateRange ? 'Created in the selected period' : 'Created in the last 24 hours'} icon="lucide:plus">
          <List columns={COLUMNS} rows={jobs} />
        </Panel>
      )}
    </>
  );
};
