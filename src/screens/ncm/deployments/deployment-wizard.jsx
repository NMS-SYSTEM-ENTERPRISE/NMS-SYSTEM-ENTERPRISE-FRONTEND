'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SelectComponent } from '@/components/ui/select';
import {
  createDeploymentApi,
  listTemplateVariablesApi,
  listTemplateVersionsApi,
  previewTemplateApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  CodeView,
  ConfirmDialog,
  DevicePicker,
  DiffView,
  FormRow,
  useLoader,
} from '@/screens/ncm/shared/components';
import { errorMessage, formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import {
  VariableInputs,
  removeEmptyValues,
} from '@/screens/ncm/shared/variable-inputs';
import jobStyles from '@/screens/ncm/shared/jobs.module.css';
import { WizardSteps, getDeviceLabel } from '@/screens/ncm/shared/job-parts';

/* ════════════════════════════════════════════════════════════════════════════
 * Deployments screen
 * ════════════════════════════════════════════════════════════════════════════ */

const MAX_DEVICES = 25;

/** The devices of a deployment whose job could not be created, with the reason. */
export const NotStartedDevices = ({ devices, onClose }) => (
  <div className={jobStyles.errorBox}>
    <strong>
      Not started on {devices.length} device{devices.length === 1 ? '' : 's'}
    </strong>
    {devices.map((d) => (
      <div key={d.id}>
        {d.label}: {d.error}
      </div>
    ))}
    {onClose && (
      <button type="button" className={styles.linkButton} onClick={onClose}>
        Dismiss
      </button>
    )}
  </div>
);

/* ── New deployment: template → devices → values → preview → confirm ────────── */

const WIZARD_STEPS = ['Template', 'Devices', 'Values', 'Preview & deploy'];

export const DeploymentWizard = ({
  initial,
  templates,
  templatesError,
  deviceNames,
  onClose,
  onDone,
}) => {
  const [step, setStep] = useState(initial.template_id ? 1 : 0);
  const [templateId, setTemplateId] = useState(initial.template_id || '');
  const [deviceIds, setDeviceIds] = useState(initial.device_ids || []);
  const [values, setValues] = useState(initial.values || {});
  const [meta, setMeta] = useState({
    description: initial.description || '',
    change_reason: initial.change_reason || '',
  });
  const [previews, setPreviews] = useState(null); // { [deviceId]: {state, data, error} }
  const [focus, setFocus] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notStarted, setNotStarted] = useState([]);
  const previewSeq = useRef(0);

  const template = templates.find((t) => String(t.id) === String(templateId));
  const activeTemplates = templates.filter((t) => t.active);

  // forId: version and variables of the template chosen before are not used for this one
  const activeState = useLoader(
    () =>
      templateId
        ? listTemplateVersionsApi(templateId, {
            status: 'ACTIVE',
            page_size: 1,
          }).then((res) => ({ ...res, forId: templateId }))
        : Promise.resolve(null),
    [templateId]
  );
  const activeReady = activeState.data?.forId === templateId;
  const activeVersion = (activeReady && activeState.data.items?.[0]) || null;

  const variablesState = useLoader(
    () =>
      templateId
        ? listTemplateVariablesApi(templateId, { page_size: 500 }).then(
            (res) => ({ ...res, forId: templateId })
          )
        : Promise.resolve(null),
    [templateId]
  );
  const variablesReady = variablesState.data?.forId === templateId;
  const variables = variablesReady ? variablesState.data.items || [] : [];
  const loadFailed =
    (!activeReady && !activeState.loading && activeState.error) ||
    (!variablesReady && !variablesState.loading && variablesState.error);
  const templateLoading =
    Boolean(templateId) && !loadFailed && (!activeReady || !variablesReady);
  const missingVars = variables
    .filter(
      (v) =>
        v.required &&
        (v.default_value === null || v.default_value === '') &&
        !String(values[v.name] ?? '').trim()
    )
    .map((v) => v.name);
  // "Deploy again": secret values are not stored with a job, so they must be typed again
  const missingSecrets =
    String(templateId) === String(initial.template_id)
      ? (initial.secrets || []).filter(
          (name) => !String(values[name] ?? '').trim()
        )
      : [];

  // Any change to the inputs invalidates the preview
  const invalidate = () => {
    previewSeq.current += 1;
    setPreviews(null);
  };

  const templateProblem = !templateId
    ? 'Choose a template'
    : template && !template.active
      ? 'This template is disabled'
      : loadFailed
        ? 'The template could not be loaded'
        : templateLoading
          ? 'Loading the template…'
          : !activeVersion
            ? 'This template has no ACTIVE version — promote one in Templates first'
            : null;
  const deviceProblem = !deviceIds.length
    ? 'Choose at least one device'
    : deviceIds.length > MAX_DEVICES
      ? `At most ${MAX_DEVICES} devices per deployment`
      : null;
  const valuesProblem = missingVars.length
    ? `Required: ${missingVars.join(', ')}`
    : null;

  const results = previews ? deviceIds.map((id) => previews[id]) : [];
  const previewing = results.some((r) => r?.state === 'loading');
  const failedPreviews = deviceIds.filter(
    (id) => previews?.[id]?.state === 'error'
  );
  const allPreviewsReady =
    previews &&
    deviceIds.length > 0 &&
    deviceIds.every((id) => previews[id]?.state === 'ok');

  const runPreviews = async () => {
    if (!activeVersion) return;
    const seq = ++previewSeq.current;
    const vars = removeEmptyValues(values);
    setPreviews(
      Object.fromEntries(deviceIds.map((id) => [id, { state: 'loading' }]))
    );
    setFocus(deviceIds[0]);
    await Promise.all(
      deviceIds.map(async (id) => {
        let entry;
        try {
          const data = await previewTemplateApi({
            template_id: Number(templateId),
            device_id: id,
            variables: vars,
            version_id: activeVersion.id,
          });
          entry =
            data.template_version_id === activeVersion.id
              ? { state: 'ok', data }
              : {
                  state: 'error',
                  error: `Rendered version #${data.template_version_id}, expected the ACTIVE version v${activeVersion.version_number}`,
                };
        } catch (e) {
          entry = { state: 'error', error: errorMessage(e, 'Preview failed') };
        }
        if (seq === previewSeq.current)
          setPreviews((p) => (p ? { ...p, [id]: entry } : p));
      })
    );
  };

  const goto = (i) => {
    setStep(i);
    if (i === 3 && !previews) runPreviews();
  };

  const deploy = async () => {
    setBusy(true);
    setNotStarted([]);
    const vars = removeEmptyValues(values);
    const created = [];
    const failed = [];
    // One job per device, one after the other (each device is locked by its own job)
    for (const id of deviceIds) {
      try {
        const job = await createDeploymentApi({
          template_id: Number(templateId),
          template_version_id: activeVersion.id, // exactly the version that was previewed
          device_id: id,
          variables: vars,
          description: meta.description || null,
          change_reason: meta.change_reason || null,
          async_execution: true,
        });
        created.push(job);
      } catch (e) {
        failed.push({
          id,
          label: getDeviceLabel(id, deviceNames),
          error: errorMessage(e),
        });
      }
    }
    setBusy(false);
    setConfirming(false);
    if (created.length)
      toast.success(
        created.length === 1
          ? `Deployment #${created[0].job_id} started`
          : `${created.length} deployments started`
      );
    if (failed.length)
      toast.error(
        `Not started on ${failed.length} device${failed.length === 1 ? '' : 's'}`
      );
    if (created.length) onDone(created, failed);
    else setNotStarted(failed);
  };

  const steps = [
    { label: WIZARD_STEPS[0], done: !templateProblem, reachable: true },
    {
      label: `${WIZARD_STEPS[1]}${deviceIds.length ? ` (${deviceIds.length})` : ''}`,
      done: !templateProblem && !deviceProblem,
      reachable: !templateProblem,
    },
    {
      label: WIZARD_STEPS[2],
      done: !templateProblem && !deviceProblem && !valuesProblem && step > 2,
      reachable: !templateProblem && !deviceProblem,
    },
    {
      label: WIZARD_STEPS[3],
      done: Boolean(allPreviewsReady),
      reachable: !templateProblem && !deviceProblem && !valuesProblem,
    },
  ];
  // First unmet requirement up to the current step
  const stepProblem = [templateProblem, deviceProblem, valuesProblem]
    .slice(0, step + 1)
    .find(Boolean);

  const getChangeText = (id) => {
    const d = previews?.[id]?.data?.diff;
    if (!d) return 'rendered (no device diff)';
    if (d.template_type === 'PARTIAL')
      return 'partial template: lines are appended';
    if (d.unified_diff !== undefined)
      return `+${d.lines_added} lines vs latest backup; ${d.lines_removed} lines only on the device are not removed`;
    return d.info || '—';
  };

  const focused = focus != null ? previews?.[focus] : null;
  const focusedDiff = focused?.data?.diff;

  return (
    <Modal
      isOpen
      onClose={busy ? undefined : onClose}
      title="New deployment"
      className={styles.wideModal}
    >
      <div className={styles.form}>
        <WizardSteps steps={steps} active={step} onPick={goto} />

        <div className={jobStyles.wizardBody}>
          {notStarted.length > 0 && <NotStartedDevices devices={notStarted} />}
          {loadFailed && (
            <div className={jobStyles.errorBox}>
              <strong>Could not load the template</strong>
              {errorMessage(loadFailed)}{' '}
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  activeState.reload();
                  variablesState.reload();
                }}
              >
                Try again
              </button>
            </div>
          )}
          {missingSecrets.length > 0 && (
            <div className={styles.notice}>
              Secret values are not kept with a job. Enter them again in the
              Values step: {missingSecrets.join(', ')}. Without a value the default
              of the template is used.
            </div>
          )}
          {step === 0 && (
            <>
              <FormRow
                label="Template"
                required
                hint="Only the template's ACTIVE version is deployed"
              >
                <SelectComponent
                  options={activeTemplates.map((t) => ({
                    value: t.id,
                    label: `${t.name}${t.vendor ? ` · ${t.vendor}` : ''}${t.platform ? ` / ${t.platform}` : ''}`,
                  }))}
                  value={templateId}
                  placeholder={templatesError ? 'Could not load the templates' : 'Select template…'}
                  onChange={(e) => {
                    setTemplateId(e.target.value);
                    setValues({});
                    invalidate();
                  }}
                  menuPortalTarget={
                    typeof document !== 'undefined' ? document.body : null
                  }
                />
              </FormRow>
              {template && (
                <div className={jobStyles.factRow}>
                  {activeVersion ? (
                    <span
                      className={clsx(styles.pill, styles.pillOk)}
                      title={`Created by ${activeVersion.created_by || '—'} · ${formatDateTime(activeVersion.created_at)}`}
                    >
                      ✓ ACTIVE v{activeVersion.version_number}
                    </span>
                  ) : (
                    activeReady && (
                      <span className={clsx(styles.pill, styles.pillBad)}>
                        ✕ no ACTIVE version
                      </span>
                    )
                  )}
                  <span
                    className={styles.pill}
                    title={
                      template.template_type !== 'FULL'
                        ? 'Lines are appended to the running configuration'
                        : 'All lines of the template are sent; other lines on the device stay'
                    }
                  >
                    {template.template_type !== 'FULL'
                      ? 'Partial (append)'
                      : 'Full config'}
                  </span>
                  {template.vendor && (
                    <span className={styles.pill}>{template.vendor}</span>
                  )}
                  {template.platform && (
                    <span className={styles.pill}>{template.platform}</span>
                  )}
                  {template.model_pattern && (
                    <span
                      className={styles.pill}
                      title="Device model must match"
                    >
                      model ~ {template.model_pattern}
                    </span>
                  )}
                  <Link
                    href="/ncm/templates"
                    className={styles.linkButton}
                    target="_blank"
                  >
                    open in Templates ↗
                  </Link>
                </div>
              )}
              {templateId && templates.length > 0 && !template && (
                <div className={styles.notice}>
                  Template #{String(templateId)} was not found.
                </div>
              )}
              {template?.description && (
                <span className={styles.muted}>{template.description}</span>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <FormRow
                label="Target devices"
                required
                hint={`Enrolled (ACTIVE) devices only · up to ${MAX_DEVICES}. ${template?.vendor ? `Template is for ${template.vendor}${template.platform ? ` / ${template.platform}` : ''}; ` : ''}incompatible devices are flagged in the preview.`}
              >
                <DevicePicker
                  value={deviceIds}
                  isMulti
                  activeOnly
                  placeholder="Search and add devices…"
                  onChange={(v) => {
                    setDeviceIds((v || []).map(Number));
                    invalidate();
                  }}
                />
              </FormRow>
            </>
          )}

          {step === 2 && (
            <>
              {variables.length ? (
                <VariableInputs
                  variables={variables}
                  values={values}
                  onChange={(v) => {
                    setValues(v);
                    invalidate();
                  }}
                />
              ) : (
                variablesReady && (
                  <span className={styles.muted}>
                    This template has no variables.
                  </span>
                )
              )}
              <div className={styles.formGrid}>
                <FormRow label="Description">
                  <input
                    className={styles.input}
                    value={meta.description}
                    placeholder="e.g. Add guest VLAN 30"
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, description: e.target.value }))
                    }
                  />
                </FormRow>
                <FormRow label="Change reason / ticket">
                  <input
                    className={styles.input}
                    value={meta.change_reason}
                    placeholder="e.g. CHG-1234"
                    onChange={(e) =>
                      setMeta((m) => ({ ...m, change_reason: e.target.value }))
                    }
                  />
                </FormRow>
              </div>
            </>
          )}

          {step === 3 && (
            <div className={jobStyles.previewSplit}>
              <div className={jobStyles.previewList}>
                {deviceIds.map((id) => {
                  const r = previews?.[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={clsx(
                        styles.listItem,
                        jobStyles.pickItem,
                        focus === id && styles.listItemActive
                      )}
                      onClick={() => setFocus(id)}
                    >
                      <div className={styles.listItemMain}>
                        <div className={clsx(styles.cellMain, styles.ellipsis)}>
                          {deviceNames[id]?.name || `Device #${id}`}
                        </div>
                        <div
                          className={clsx(styles.cellSub, styles.ellipsis)}
                          title={r?.error || undefined}
                        >
                          {!r || r.state === 'loading'
                            ? 'rendering…'
                            : r.state === 'error'
                              ? r.error
                              : getChangeText(id)}
                        </div>
                      </div>
                      <span
                        className={clsx(
                          styles.pill,
                          r?.state === 'ok' && styles.pillOk,
                          r?.state === 'error' && styles.pillBad
                        )}
                      >
                        {!r || r.state === 'loading' ? (
                          <Icon
                            icon="lucide:loader-2"
                            className="spin"
                            width={12}
                          />
                        ) : r.state === 'ok' ? (
                          '✓'
                        ) : (
                          '✕'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className={jobStyles.previewDetail}>
                {!focused || focused.state === 'loading' ? (
                  <span className={styles.muted}>Rendering preview…</span>
                ) : focused.state === 'error' ? (
                  <div className={jobStyles.errorBox}>
                    <strong>Cannot deploy to this device</strong>
                    {focused.error}
                  </div>
                ) : (
                  <>
                    {focusedDiff?.unified_diff !== undefined && (
                      <>
                        <div className={jobStyles.sectionTitle}>
                          Change vs latest backup
                          <span className={styles.inlineStats}>
                            <span className={styles.ok}>
                              +{focusedDiff.lines_added}
                            </span>
                            <span className={styles.bad}>
                              −{focusedDiff.lines_removed}
                            </span>
                          </span>
                        </div>
                        {focusedDiff.lines_removed > 0 && (
                          <div className={clsx(styles.notice, styles.noticeInfo)}>
                            Lines marked − are only on the device. They are not
                            removed: only the lines of the template are sent.
                          </div>
                        )}
                        <DiffView
                          diff={focusedDiff.unified_diff}
                          emptyText="Identical to the latest backup — the job will end as “No change”."
                        />
                      </>
                    )}
                    {focusedDiff?.info && (
                      <div className={clsx(styles.notice, styles.noticeInfo)}>
                        {focusedDiff.info}
                      </div>
                    )}
                    <div className={jobStyles.sectionTitle}>
                      Rendered configuration
                      <span className={styles.muted}>
                        {
                          (focused.data.rendered_configuration || '').split(
                            '\n'
                          ).length
                        }{' '}
                        lines · v{activeVersion?.version_number}
                      </span>
                    </div>
                    <CodeView text={focused.data.rendered_configuration} />
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={jobStyles.wizardFoot}>
          <span className={clsx(jobStyles.wizardFootNote, stepProblem && styles.warn)}>
            {step < 3
              ? stepProblem ||
                (step === 2
                  ? 'Next: render and compare with each device’s latest backup (read-only).'
                  : '')
              : previewing
                ? 'Rendering previews (read-only, the devices are not contacted)…'
                : failedPreviews.length
                  ? `${failedPreviews.length} device(s) cannot be deployed — go back and remove them or fix the values.`
                  : allPreviewsReady
                    ? `Ready: ${deviceIds.length} device(s) · a backup is taken on each before the change.`
                    : ''}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {step > 0 && (
            <Button
              variant="secondary"
              onClick={() => setStep(step - 1)}
              disabled={busy}
            >
              Back
            </Button>
          )}
          {step < 3 && (
            <Button
              variant="primary"
              onClick={() => goto(step + 1)}
              disabled={Boolean(stepProblem)}
            >
              {step === 2 ? (
                <>
                  <Icon icon="lucide:eye" width={14} /> Preview
                </>
              ) : (
                'Next'
              )}
            </Button>
          )}
          {step === 3 && (
            <>
              <Button
                variant="secondary"
                onClick={runPreviews}
                disabled={busy || previewing}
                title="Render again (e.g. after a new backup)"
              >
                <Icon icon="lucide:refresh-cw" width={14} />
              </Button>
              <Button
                variant="primary"
                onClick={() => setConfirming(true)}
                disabled={busy || !allPreviewsReady}
              >
                <Icon icon="lucide:rocket" width={14} /> Deploy to{' '}
                {deviceIds.length} device{deviceIds.length === 1 ? '' : 's'}…
              </Button>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirming}
        title={`Deploy ${template?.name || ''} v${activeVersion?.version_number ?? '?'}`}
        message={`Push this configuration to ${deviceIds.length} device${deviceIds.length === 1 ? '' : 's'}.`}
        warning={`This changes the running and saved configuration of ${deviceIds.length} device${deviceIds.length === 1 ? '' : 's'}.`}
        changes={[
          `Template: ${template?.name} v${activeVersion?.version_number} (ACTIVE · ${template?.template_type !== 'FULL' ? 'partial, lines appended' : 'full, other lines on the device stay'}) — exactly the version you previewed`,
          'On each device: validate → pre-deployment backup (rollback point) → lock → apply & save → read the configuration back and store it',
          meta.change_reason && `Reason / ticket: ${meta.change_reason}`,
        ]}
        danger
        busy={busy}
        confirmLabel={`Deploy to ${deviceIds.length} device${deviceIds.length === 1 ? '' : 's'}`}
        onConfirm={deploy}
        onClose={() => setConfirming(false)}
      >
        <ul className={jobStyles.reviewList}>
          {deviceIds.map((id) => (
            <li key={id}>
              {getDeviceLabel(id, deviceNames)} <span>— {getChangeText(id)}</span>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </Modal>
  );
};
