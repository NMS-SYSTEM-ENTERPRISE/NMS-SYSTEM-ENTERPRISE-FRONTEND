'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CANCELLABLE,
  VersionRef,
  getDeviceLabel,
  AppliedDiff,
  ChangeSummary,
  ErrorBox,
  StageProgress,
  formatDuration,
} from '@/screens/ncm/shared/job-parts';
import jobStyles from '@/screens/ncm/shared/jobs.module.css';
import {
  AdminOnly,
  DeviceLabel,
  StatusBadge,
} from '@/screens/ncm/shared/components';
import { JOB_TERMINAL, formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';

export const formatSource = (s) => (s || '').toLowerCase().replace(/_/g, ' ');

const VERIFY_PILL = {
  VERIFIED: ['✓ verified', styles.pillOk],
  NOT_VERIFIED: ['⚠ not verified', styles.pillWarn],
  SKIPPED: ['verification skipped', undefined],
};

export const RollbackDetail = ({
  job,
  versionMap,
  deviceNames,
  onCancel,
  undoRequest,
  onUndo,
}) => {
  const router = useRouter();
  const terminal = JOB_TERMINAL.includes(job.status);
  const verify = VERIFY_PILL[job.verification_status];
  const target = versionMap[job.source_config_version_id];
  return (
    <div className={styles.form}>
      <div className={jobStyles.detailHead}>
        <StatusBadge status={job.status} />
        {verify && (
          <span className={clsx(styles.pill, verify[1])}>{verify[0]}</span>
        )}
        <span className={styles.muted}>
          {getDeviceLabel(job.device_id, deviceNames)} →{' '}
          {target ? `v${target.version_number}` : 'target backup'}
        </span>
        <div className={jobStyles.detailHeadEnd}>
          {CANCELLABLE.includes(job.status) && (
            <AdminOnly>
              <Button variant="danger" size="sm" onClick={onCancel}>
                <Icon icon="lucide:square" width={13} /> Cancel job
              </Button>
            </AdminOnly>
          )}
          {undoRequest && (
            <AdminOnly>
              <Button
                variant="secondary"
                size="sm"
                title="Restore the backup taken just before this rollback (you review the diff first)"
                onClick={() => onUndo(undoRequest)}
              >
                <Icon icon="lucide:undo-2" width={13} /> Undo this rollback…
              </Button>
            </AdminOnly>
          )}
        </div>
      </div>

      <StageProgress
        status={job.status}
        errorCode={job.error_code}
        isBackupDone={Boolean(job.pre_rollback_backup_config_version_id)}
      />
      <ErrorBox job={job} />

      <dl className={styles.kv}>
        <dt>Device</dt>
        <dd>
          <DeviceLabel id={job.device_id} names={deviceNames} />
        </dd>
        <dt>Restore point</dt>
        <dd>
          {job.source_type === 'DEPLOYMENT_PRE_BACKUP' ? (
            <>
              Pre-deployment backup of{' '}
              <Link
                href={`/ncm/jobs?tab=deployments&job=${job.deployment_job_id}`}
                className={styles.linkButton}
              >
                deployment #{job.deployment_job_id}
              </Link>{' '}
              (
              <VersionRef
                id={job.source_config_version_id}
                map={versionMap}
                deviceId={job.device_id}
              />
              )
            </>
          ) : (
            <>
              <VersionRef
                id={job.source_config_version_id}
                map={versionMap}
                deviceId={job.device_id}
              />
              {target && (
                <span className={styles.muted}>
                  {' '}
                  · {formatDateTime(target.collected_at)} ·{' '}
                  {formatSource(target.source)}
                </span>
              )}
            </>
          )}
        </dd>
        <dt>Change</dt>
        <dd>
          <ChangeSummary job={job} />
        </dd>
        {job.change_reason && (
          <>
            <dt>Reason / ticket</dt>
            <dd>{job.change_reason}</dd>
          </>
        )}
        <dt>Requested</dt>
        <dd>
          {job.requested_by} · {formatDateTime(job.created_at)}
        </dd>
        <dt>Started → finished</dt>
        <dd>
          {formatDateTime(job.started_at)} → {formatDateTime(job.completed_at)}{' '}
          <span className={styles.muted}>
            ({formatDuration(job.started_at, terminal ? job.completed_at : null)})
          </span>
        </dd>
        <dt title="Taken just before the change — restore it to undo this rollback">
          Pre-rollback backup
        </dt>
        <dd>
          <VersionRef
            id={job.pre_rollback_backup_config_version_id}
            map={versionMap}
            deviceId={job.device_id}
          />
        </dd>
        <dt>Post-rollback backup</dt>
        <dd>
          <VersionRef
            id={job.post_rollback_config_version_id}
            map={versionMap}
            deviceId={job.device_id}
          />
        </dd>
      </dl>

      <AppliedDiff
        deviceId={job.device_id}
        fromId={job.pre_rollback_backup_config_version_id}
        toId={job.post_rollback_config_version_id}
      />

      <div className={styles.formActions}>
        <Button
          variant="secondary"
          onClick={() => router.push(`/ncm/backups?device=${job.device_id}`)}
        >
          <Icon icon="lucide:archive" width={14} /> Device backups
        </Button>
      </div>
    </div>
  );
};
