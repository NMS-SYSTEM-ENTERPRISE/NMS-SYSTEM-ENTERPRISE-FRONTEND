'use client';

import { listBulkBackupJobsApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useLoader, usePolling } from './hooks';
import styles from './ncm.module.css';

/** Page footer: "Backing up 37/120 · 2 failed" while a bulk backup runs; opens Backups. */
export const RunningBackup = () => {
  const { data, reload } = useLoader(() => listBulkBackupJobsApi(), []);
  const job = data?.find((j) => j.status === 'running');
  usePolling(() => reload(true), 4000, Boolean(job));
  if (!job) return null;
  const done = job.processed || 0;
  return (
    <Link href="/ncm/backups" className={styles.jobChip}>
      <Icon icon="lucide:loader-circle" width={13} className="spin" />
      <span>
        Backing up {done}/{job.attempted}
        {job.failed ? ` · ${job.failed} failed` : ''}
      </span>
      <span
        className={clsx(styles.jobChipBar, job.failed > 0 && styles.jobChipBarBad)}
        style={{ width: `${job.attempted ? (100 * done) / job.attempted : 0}%` }}
      />
    </Link>
  );
};
