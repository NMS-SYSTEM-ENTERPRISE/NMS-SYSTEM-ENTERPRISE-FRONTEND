'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AdminOnly,
  DeviceLabel,
  StatusBadge,
} from '@/screens/ncm/shared/components';
import { JOB_TERMINAL, formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import jobStyles from '@/screens/ncm/shared/jobs.module.css';
import {
  AppliedDiff,
  CANCELLABLE,
  ChangeSummary,
  ErrorBox,
  StageProgress,
  VersionRef,
  formatDuration,
  getDeviceLabel,
  getVerifyText,
} from '@/screens/ncm/shared/job-parts';

/** "v3" of the template a job deployed */
export const formatTemplateVersion = (job) =>
  job.template_version_number ? `v${job.template_version_number}` : '';

export const DeploymentDetail = ({
  job,
  templateName,
  configVersions,
  deviceNames,
  onCancel,
  onDelete,
  rollbackHref,
  onRetry,
}) => {
  const router = useRouter();
  const terminal = JOB_TERMINAL.includes(job.status);
  const vars = Object.entries(job.variables || {});
  const verify = getVerifyText(job);
  return (
    <div className={styles.form}>
      <div className={jobStyles.detailHead}>
        <StatusBadge status={job.status} />
        {verify && (
          <span
            className={clsx(
              styles.pill,
              verify[1] === 'ok' && styles.pillOk,
              verify[1] === 'warn' && styles.pillWarn
            )}
          >
            {verify[0]}
          </span>
        )}
        <span className={styles.muted}>
          {templateName(job.template_id)} {formatTemplateVersion(job)} →{' '}
          {getDeviceLabel(job.device_id, deviceNames)}
        </span>
        <div className={jobStyles.detailHeadEnd}>
          {CANCELLABLE.includes(job.status) && (
            <AdminOnly>
              <Button variant="danger" size="sm" onClick={onCancel}>
                <Icon icon="lucide:square" width={13} /> Cancel job
              </Button>
            </AdminOnly>
          )}
          {rollbackHref && (
            <AdminOnly>
              <Button
                variant="secondary"
                size="sm"
                title="Opens Rollbacks with this pre-deployment backup: review the diff, then confirm"
                onClick={() => router.push(rollbackHref)}
              >
                <Icon icon="lucide:undo-2" width={13} /> Roll back…
              </Button>
            </AdminOnly>
          )}
          {terminal && (
            <AdminOnly>
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <Icon icon="lucide:repeat" width={13} /> Deploy again…
              </Button>
            </AdminOnly>
          )}
        </div>
      </div>

      <StageProgress status={job.status} errorCode={job.error_code} isDeployment />
      <ErrorBox job={job} />

      <dl className={styles.kv}>
        <dt>Device</dt>
        <dd>
          <DeviceLabel id={job.device_id} names={deviceNames} />
        </dd>
        <dt>Template</dt>
        <dd>
          {templateName(job.template_id)}{' '}
          <span className={styles.muted}>{formatTemplateVersion(job)}</span>
        </dd>
        <dt>Change</dt>
        <dd>
          <ChangeSummary job={job} />
        </dd>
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
        {job.description && (
          <>
            <dt>Description</dt>
            <dd>{job.description}</dd>
          </>
        )}
        {job.change_reason && (
          <>
            <dt>Reason / ticket</dt>
            <dd>{job.change_reason}</dd>
          </>
        )}
        <dt title="Taken just before the change — this is the rollback point">
          Pre-deployment backup
        </dt>
        <dd>
          <VersionRef
            id={job.pre_backup_config_version_id}
            map={configVersions}
            deviceId={job.device_id}
          />
          {rollbackHref && (
            <AdminOnly>
              {' · '}
              <Link href={rollbackHref} className={styles.linkButton}>
                roll back to it…
              </Link>
            </AdminOnly>
          )}
        </dd>
        <dt>Post-deployment backup</dt>
        <dd>
          <VersionRef
            id={job.post_deployment_config_version_id}
            map={configVersions}
            deviceId={job.device_id}
          />
        </dd>
        <dt title="The rendered configuration is not stored with the job, only its SHA-256 hash">
          Rendered config
        </dt>
        <dd
          className={styles.mono}
          title={job.rendered_config_hash || undefined}
        >
          {job.rendered_config_hash
            ? `sha256 ${job.rendered_config_hash.slice(0, 16)}…`
            : '—'}
        </dd>
        <dt>Variables</dt>
        <dd>
          {vars.length ? (
            <div className={jobStyles.varTable}>
              {vars.flatMap(([k, v]) => [
                <span key={`k-${k}`}>{k}</span>,
                <span key={`v-${k}`}>{String(v)}</span>,
              ])}
            </div>
          ) : (
            <span className={styles.muted}>none</span>
          )}
        </dd>
      </dl>

      <AppliedDiff
        deviceId={job.device_id}
        fromId={job.pre_backup_config_version_id}
        toId={job.post_deployment_config_version_id}
      />

      <div className={styles.formActions}>
        <Button
          variant="secondary"
          onClick={() => router.push(`/ncm/backups?device=${job.device_id}`)}
        >
          <Icon icon="lucide:archive" width={14} /> Device backups
        </Button>
        {terminal && (
          <AdminOnly>
            <Button variant="secondary" onClick={onDelete}>
              <Icon icon="lucide:trash-2" width={14} /> Delete record
            </Button>
          </AdminOnly>
        )}
      </div>
    </div>
  );
};
