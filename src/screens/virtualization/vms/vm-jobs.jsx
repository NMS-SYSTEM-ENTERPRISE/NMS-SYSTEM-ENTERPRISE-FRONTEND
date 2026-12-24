'use client';

import { getVmJobs } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import { useEffect, useRef } from 'react';
import { JOB_STATE } from '../shared/format';
import { Badge, List, Panel } from '../shared/parts';
import styles from '../shared/virtualization.module.css';

const LOOK_EVERY = 4000;

const COLUMNS = [
  { key: 'vm_name', label: 'Name', render: (job) => <span className={styles.name}>{job.vm_name}</span> },
  { key: 'state', label: 'State', render: (job) => (
    <>
      <Badge of={JOB_STATE} value={job.state} />
      {job.state === 'running' && job.progress != null && <span className={styles.sub}>{job.progress}%</span>}
      {job.state === 'unknown' && <span className={styles.sub}>Look for the machine in the list</span>}
      {job.error && <span className={styles.sub}>{job.error}</span>}
    </>
  ) },
  { key: 'template_name', label: 'Template' },
  { key: 'username', label: 'Created by' },
  { key: 'time', label: 'Started', render: (job) => formatDateTime(job.time) },
];

/** The machines created here in the last day. Hidden when there are none. */
export const VmJobs = ({ created, onFinished }) => {
  const { data: jobs, reload } = useLoader(getVmJobs, [created]);
  const running = jobs?.filter((job) => job.state === 'running').length || 0;
  usePolling(() => reload(true), LOOK_EVERY, running > 0);

  const before = useRef(0);
  useEffect(() => {
    if (running < before.current) onFinished();
    before.current = running;
  }, [running, onFinished]);

  if (!jobs?.length) return null;
  return (
    <Panel title="Created in the last 24 hours" icon="lucide:plus">
      <List columns={COLUMNS} rows={jobs} />
    </Panel>
  );
};
