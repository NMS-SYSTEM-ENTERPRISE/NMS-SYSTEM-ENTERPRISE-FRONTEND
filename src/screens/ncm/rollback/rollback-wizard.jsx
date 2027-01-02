'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  createRollbackApi,
  listConfigVersionsApi,
  listDeploymentsApi,
  listTemplatesApi,
  previewRollbackApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getDeviceLabel, WizardSteps } from '@/screens/ncm/shared/job-parts';
import jobStyles from '@/screens/ncm/shared/jobs.module.css';
import {
  ConfirmDialog,
  DevicePicker,
  DiffView,
  FormRow,
  StatusBadge,
  useLoader,
} from '@/screens/ncm/shared/components';
import {
  JOB_TERMINAL,
  errorMessage,
  formatDateTime,
  timeAgo,
} from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import { formatSource } from './rollback-detail';

/* ── New rollback: device → restore point → diff vs current → confirm ──────── */

export const RollbackWizard = ({ initial, deviceNames, onClose, onDone }) => {
  const [deviceId, setDeviceId] = useState(initial.device_id || null);
  const [mode, setMode] = useState(
    initial.deployment_job_id ? 'DEPLOYMENT' : 'VERSION'
  );
  const [versionId, setVersionId] = useState(
    initial.deployment_job_id ? null : initial.version_id || null
  );
  const [deploymentJobId, setDeploymentJobId] = useState(initial.deployment_job_id || null);
  const [preview, setPreview] = useState(null);
  const [previewErr, setPreviewErr] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const requestNumber = useRef(0);

  // forId: backups and deployments of the device chosen before are not offered for this one
  const versionsState = useLoader(
    () =>
      deviceId
        ? listConfigVersionsApi(deviceId).then((items) => ({ items, forId: deviceId }))
        : Promise.resolve(null),
    [deviceId]
  );
  const versionsReady = versionsState.data?.forId === deviceId;
  const versions = versionsReady ? versionsState.data.items || [] : [];
  // Same rule as the backend preview / pipeline: "current" = newest successful backup
  const current = versions.find((v) => v.status === 'SUCCESS') || null;

  const deploymentsState = useLoader(
    () =>
      deviceId
        ? listDeploymentsApi({ device_id: deviceId, page_size: 200 }).then(
            (res) => ({ ...res, forId: deviceId })
          )
        : Promise.resolve(null),
    [deviceId]
  );
  const deploymentsReady = deploymentsState.data?.forId === deviceId;
  const deployments = (
    (deploymentsReady && deploymentsState.data.items) ||
    []
  ).filter(
    (d) => d.pre_backup_config_version_id && JOB_TERMINAL.includes(d.status)
  );
  const { data: templatesData } = useLoader(
    () =>
      mode === 'DEPLOYMENT'
        ? listTemplatesApi({ page_size: 500 })
        : Promise.resolve(null),
    [mode]
  );
  const getTemplateName = (id) =>
    (templatesData?.items || []).find((t) => t.id === id)?.name || `Template #${id}`;

  const selectedDeployment = deployments.find((d) => d.job_id === deploymentJobId) || null;
  const targetId =
    mode === 'VERSION' ? versionId : selectedDeployment?.pre_backup_config_version_id;
  const targetVersion = versions.find((v) => v.id === targetId) || null;
  // A deployment can be picked before its device's deployment list arrives (URL prefill)
  const isDeploymentMissing =
    mode === 'DEPLOYMENT' && deploymentJobId && deploymentsReady && !selectedDeployment;

  // Read-only diff vs the current backup, re-run whenever the selection changes
  useEffect(() => {
    const id = ++requestNumber.current;
    setPreview(null);
    setPreviewErr(null);
    if (!deviceId || !targetId) return;
    setPreviewing(true);
    previewRollbackApi({
      device_id: deviceId,
      target_config_version_id: targetId,
    })
      .then((res) => id === requestNumber.current && setPreview(res))
      .catch(
        (e) =>
          id === requestNumber.current && setPreviewErr(errorMessage(e, 'Preview failed'))
      )
      .finally(() => id === requestNumber.current && setPreviewing(false));
  }, [deviceId, targetId]);

  const previewValid =
    preview &&
    preview.device_id === deviceId &&
    preview.target_config_version_id === targetId;
  // Devices without a "no" command keep the lines that were added later
  const linesStay = Boolean(previewValid && preview.removes_added_lines === false);
  // Also without a difference: the job reads the device itself, which may have been changed by hand
  const canRestore = Boolean(previewValid && !busy);

  const restore = async () => {
    setBusy(true);
    try {
      const res = await createRollbackApi(
        mode === 'DEPLOYMENT'
          ? {
              device_id: deviceId,
              source_type: 'DEPLOYMENT_PRE_BACKUP',
              deployment_job_id: deploymentJobId,
              change_reason: changeReason.trim() || null,
              async_execution: true,
            }
          : {
              device_id: deviceId,
              source_type: 'VERSION',
              target_config_version_id: versionId,
              change_reason: changeReason.trim() || null,
              async_execution: true,
            }
      );
      toast.success(res.message || `Rollback job #${res.job_id} started`);
      setConfirming(false);
      onDone(res);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not start the rollback'));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const deviceLabel = getDeviceLabel(deviceId, deviceNames);
  const targetLabel = targetVersion ? `v${targetVersion.version_number}` : 'target';
  const currentLabel = current ? `v${current.version_number}` : 'current';

  const steps = [
    { label: 'Device', done: Boolean(deviceId) },
    { label: 'Restore point', done: Boolean(targetId) },
    { label: 'Review & restore', done: canRestore },
  ];
  const active = !deviceId ? 0 : !targetId ? 1 : 2;

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      title="New rollback"
      className={styles.wideModal}
    >
      <div className={styles.form}>
        <WizardSteps steps={steps} active={active} />

        <div className={jobStyles.wizardBody}>
          <div className={styles.formGrid}>
            <FormRow label="Device" required hint="Enrolled (ACTIVE) devices">
              <DevicePicker
                value={deviceId}
                activeOnly
                onChange={(v) => {
                  setDeviceId(v == null ? null : Number(v));
                  setVersionId(null);
                  setDeploymentJobId(null);
                }}
              />
            </FormRow>
            <FormRow label="Restore to">
              <div className={styles.segmented}>
                {[
                  ['VERSION', 'A backup version'],
                  ['DEPLOYMENT', 'Before a deployment'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={clsx(
                      styles.segment,
                      mode === k && styles.segmentActive
                    )}
                    onClick={() => setMode(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </FormRow>
          </div>

          {deviceId && mode === 'VERSION' && (
            <div className={jobStyles.pickList}>
              {!versionsReady && versionsState.loading && (
                <span className={styles.muted}>Loading backups…</span>
              )}
              {!versionsReady && !versionsState.loading && versionsState.error && (
                <span className={styles.bad}>
                  Could not load the backups: {errorMessage(versionsState.error)}{' '}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => versionsState.reload()}
                  >
                    Try again
                  </button>
                </span>
              )}
              {versionsReady && !versions.length && (
                <span className={styles.muted}>
                  No backups for this device yet — take one in{' '}
                  <Link
                    href={`/ncm/backups?device=${deviceId}`}
                    className={styles.linkButton}
                  >
                    Backups
                  </Link>
                  .
                </span>
              )}
              {versions.map((v) => {
                const ok = v.status === 'SUCCESS';
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!ok}
                    title={
                      ok
                        ? undefined
                        : `Backup status ${v.status} — cannot be restored`
                    }
                    className={clsx(
                      styles.listItem,
                      jobStyles.pickItem,
                      versionId === v.id && styles.listItemActive
                    )}
                    onClick={() => setVersionId(v.id)}
                  >
                    <div className={styles.listItemMain}>
                      <div className={styles.cellMain}>
                        v{v.version_number}{' '}
                        {current?.id === v.id && (
                          <span className={clsx(styles.pill, styles.pillOk)}>
                            current
                          </span>
                        )}{' '}
                        {v.is_baseline && (
                          <span className={styles.pill}>baseline</span>
                        )}{' '}
                        {!ok && (
                          <span className={clsx(styles.pill, styles.pillBad)}>
                            {v.status.toLowerCase()}
                          </span>
                        )}
                      </div>
                      <div className={clsx(styles.cellSub, styles.ellipsis)}>
                        {formatSource(v.source)}
                        {v.created_by ? ` · ${v.created_by}` : ''}
                        {v.change_summary ? ` · ${v.change_summary}` : ''}
                      </div>
                    </div>
                    <div className={styles.listItemMeta}>
                      <span>{timeAgo(v.collected_at)}</span>
                      <span className={styles.cellSub}>
                        {formatDateTime(v.collected_at)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {deviceId && mode === 'DEPLOYMENT' && (
            <div className={jobStyles.pickList}>
              {!deploymentsReady && deploymentsState.loading && (
                <span className={styles.muted}>Loading deployments…</span>
              )}
              {!deploymentsReady && !deploymentsState.loading && deploymentsState.error && (
                <span className={styles.bad}>
                  Could not load the deployments: {errorMessage(deploymentsState.error)}{' '}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => deploymentsState.reload()}
                  >
                    Try again
                  </button>
                </span>
              )}
              {deploymentsReady && !deployments.length && (
                <span className={styles.muted}>
                  No finished deployment with a pre-deployment backup on this
                  device.
                </span>
              )}
              {isDeploymentMissing && (
                <span className={styles.warn}>
                  Deployment #{deploymentJobId} has no pre-deployment backup on this
                  device.
                </span>
              )}
              {deployments.map((d) => (
                <button
                  key={d.job_id}
                  type="button"
                  className={clsx(
                    styles.listItem,
                    jobStyles.pickItem,
                    deploymentJobId === d.job_id && styles.listItemActive
                  )}
                  onClick={() => setDeploymentJobId(d.job_id)}
                >
                  <div className={styles.listItemMain}>
                    <div className={clsx(styles.cellMain, styles.ellipsis)}>
                      #{d.job_id} · {getTemplateName(d.template_id)}{' '}
                      <StatusBadge status={d.status} />
                    </div>
                    <div className={clsx(styles.cellSub, styles.ellipsis)}>
                      by {d.requested_by}
                      {d.change_summary ? ` · ${d.change_summary}` : ''}
                      {d.description ? ` · ${d.description}` : ''}
                    </div>
                  </div>
                  <div className={styles.listItemMeta}>
                    <span>{timeAgo(d.created_at)}</span>
                    <span className={styles.cellSub}>
                      restores{' '}
                      {versions.find(
                        (v) => v.id === d.pre_backup_config_version_id
                      )
                        ? `v${versions.find((v) => v.id === d.pre_backup_config_version_id).version_number}`
                        : `#${d.pre_backup_config_version_id}`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {targetId && (
            <div className={styles.form}>
              <div className={jobStyles.sectionTitle}>
                Change on the device
                <span>
                  {previewing && (
                    <span className={styles.muted}>Comparing…</span>
                  )}
                  {previewValid && preview.will_change && (
                    <span className={styles.inlineStats}>
                      <span>
                        {currentLabel} → {targetLabel}
                      </span>
                      <span className={styles.ok}>+{preview.lines_added}</span>
                      <span className={styles.bad}>
                        −{preview.lines_removed}
                      </span>
                    </span>
                  )}
                </span>
              </div>
              {previewErr && (
                <div className={jobStyles.errorBox}>
                  <strong>Cannot restore</strong>
                  {previewErr}
                </div>
              )}
              {previewValid && !preview.will_change && (
                <div className={clsx(styles.notice, styles.noticeInfo)}>
                  The newest backup already matches {targetLabel}. If the device was
                  changed by hand since then, you can still restore: the device is read
                  first, and nothing is sent when it has no difference.
                </div>
              )}
              {previewValid && (
                <>
                  {preview.will_change && <DiffView diff={preview.diff} />}
                  <FormRow
                    label="Change reason / ticket"
                    hint="Saved on the rollback job"
                  >
                    <input
                      className={styles.input}
                      value={changeReason}
                      placeholder="e.g. CHG-1234 — revert failed VLAN change"
                      onChange={(e) => setChangeReason(e.target.value)}
                    />
                  </FormRow>
                  {linesStay ? (
                    <div className={styles.notice}>
                      {targetLabel} is re-applied, but lines added after {targetLabel} stay:
                      the NMS cannot remove lines on this type of device. When such
                      lines are left, the job ends as failed (not verified) and you
                      remove them on the device by hand. Removal works on Aruba, HP,
                      Cisco, Arista and Dell OS10.
                    </div>
                  ) : (
                    <div className={styles.notice}>
                      Lines added after {targetLabel} are removed and {targetLabel} is re-applied,
                      then a new backup verifies the result. Login / SSH / management lines
                      are never removed (their old values are re-applied instead).
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className={jobStyles.wizardFoot}>
          <span className={jobStyles.wizardFootNote}>
            {!deviceId
              ? 'Choose the device to restore.'
              : !targetId
                ? 'Pick the backup to restore.'
                : previewing
                  ? 'Comparing with the latest backup (read-only)…'
                  : canRestore
                    ? `Compared with ${currentLabel}, the newest backup — a fresh backup is taken before the change.`
                    : ''}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => setConfirming(true)}
            disabled={!canRestore}
          >
            <Icon icon="lucide:history" width={14} /> Restore {targetLabel}…
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={`Restore ${targetLabel} on ${deviceNames[deviceId]?.name || `device #${deviceId}`}`}
        message={`Roll the configuration of ${deviceLabel} back to ${targetLabel}${targetVersion ? ` (${formatDateTime(targetVersion.collected_at)})` : ''}.`}
        warning={`This changes the configuration of ${deviceLabel} and saves it: ${
          linesStay
            ? `${targetLabel} is re-applied, but lines added after ${targetLabel} stay on this type of device`
            : `lines added after ${targetLabel} are removed and ${targetLabel} is re-applied`
        }.`}
        changes={[
          mode === 'DEPLOYMENT'
            ? `Restore point: pre-deployment backup of deployment #${deploymentJobId} (${targetLabel})`
            : `Restore point: backup ${targetLabel}${targetVersion ? ` · ${formatSource(targetVersion.source)}` : ''}`,
          previewValid &&
            preview.will_change &&
            `Change vs ${currentLabel} (newest backup): +${preview.lines_added} / −${preview.lines_removed} lines — the diff you reviewed`,
          changeReason.trim() && `Reason / ticket: ${changeReason.trim()}`,
          'A backup of the current configuration is taken first, so this rollback can be undone',
          'The device is locked, the configuration is applied and saved, then verified with a new backup',
        ]}
        danger
        busy={busy}
        confirmLabel="Restore device"
        onConfirm={restore}
        onClose={() => setConfirming(false)}
      />
    </Modal>
  );
};
