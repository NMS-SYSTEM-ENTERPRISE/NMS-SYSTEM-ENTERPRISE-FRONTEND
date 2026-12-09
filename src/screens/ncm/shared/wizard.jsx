'use client';

/**
 * Full-page wizard (spec §2.13): 56px stepper (done ✓ cyan, current filled cyan, upcoming muted,
 * error ✕; completed steps clickable), body max 1200 centred (optional 360px summary pane),
 * sticky 56px footer: Back + Cancel left, "Next: <step>" right; last step primary = verb+object+count,
 * enabled only when every gate passes. Step in the URL (?step=N, 1-based); draft in sessionStorage.
 * Put it in <NcmPage flush backLink=…>.
 */
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from './confirm';
import { useUrlParams } from './hooks';
import styles from './ncm.module.css';
import { NcmButton } from './primitives';

/**
 * <NcmWizard
 *   steps={[{ key: 'template', label: 'Template' }, { key: 'devices', label: 'Devices', error: hasErr }, …]}
 *   canNext={gateOk} blockedReason="Pick at least one device"
 *   finalLabel="Deploy to 48 devices" finalDanger onFinish={() => ask({ tier: 3, … })}
 *   dirty={touched} discardText="Discard this deployment draft?" onCancel={() => router.push('/ncm/jobs')}
 *   summary={<RunSummary/>}           // optional 360px left pane (stacks above below 1280px)
 *   renderStep={(key) => …} />        // or children = current step content
 * Controlled: step (index) + onStepChange. Otherwise ?step= (1-based) in the URL.
 */
export const NcmWizard = ({
  steps = [],
  step: stepProp,
  onStepChange,
  canNext = true,
  blockedReason,
  finalLabel = 'Finish',
  finalDanger = true,
  finalIcon,
  onFinish,
  busy,
  dirty,
  discardText = 'Discard this draft?',
  onCancel,
  summary,
  renderStep,
  children,
}) => {
  const [params, setParams] = useUrlParams();
  const urlStep = Math.max(
    0,
    Math.min(steps.length - 1, (parseInt(params.step, 10) || 1) - 1)
  );
  const idx = stepProp ?? urlStep;
  const [visited, setVisited] = useState(() => new Set([0]));
  const [ask, dialog] = useConfirm();
  useEffect(() => {
    setVisited((v) => (v.has(idx) ? v : new Set(v).add(idx)));
  }, [idx]);
  const go = useCallback(
    (i) => {
      if (onStepChange) onStepChange(i);
      else setParams({ step: i === 0 ? null : i + 1 }, { push: true });
    },
    [onStepChange, setParams]
  );
  const last = idx === steps.length - 1;
  const cur = steps[idx] || {};
  const cancel = () => {
    if (dirty && idx > 0)
      ask({
        tier: 1,
        title: discardText,
        message: 'Your choices in this wizard will be lost.',
        confirmLabel: 'Discard',
        danger: true,
        cancelLabel: 'Keep editing',
        onConfirm: () => onCancel?.(),
      });
    else onCancel?.();
  };
  const content = renderStep ? renderStep(cur.key, idx) : children;
  return (
    <div className={styles.wizard}>
      <nav className={styles.stepper} aria-label="Steps">
        {steps.map((s, i) => {
          const done = i < idx && !s.error;
          const clickable = i !== idx && (i < idx || visited.has(i));
          const Tag = clickable ? 'button' : 'span';
          return (
            <span
              key={s.key}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              {i > 0 && <span className={styles.stepSep} />}
              <Tag
                type={clickable ? 'button' : undefined}
                className={clsx(
                  styles.step,
                  clickable && styles.stepClickable,
                  done && styles.stepDone,
                  i === idx && styles.stepCurrent,
                  s.error && styles.stepError
                )}
                aria-current={i === idx ? 'step' : undefined}
                onClick={clickable ? () => go(i) : undefined}
              >
                <span className={styles.stepDot}>
                  {s.error ? (
                    <Icon icon="lucide:x" width={12} />
                  ) : done ? (
                    <Icon icon="lucide:check" width={12} />
                  ) : (
                    i + 1
                  )}
                </span>
                {s.label}
              </Tag>
            </span>
          );
        })}
      </nav>
      <div className={styles.wizardBody}>
        <div className={styles.wizardInner}>
          {summary ? (
            <div className={styles.wizardSplit}>
              <aside>{summary}</aside>
              <div
                style={{
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                }}
              >
                {content}
              </div>
            </div>
          ) : (
            content
          )}
        </div>
      </div>
      <footer className={styles.wizardFooter}>
        <NcmButton
          icon="lucide:arrow-left"
          disabled={idx === 0 || busy}
          onClick={() => go(idx - 1)}
        >
          Back
        </NcmButton>
        <NcmButton onClick={cancel} disabled={busy}>
          Cancel
        </NcmButton>
        <div className={styles.wizardFooterEnd}>
          {!canNext && blockedReason && (
            <span className={styles.gateNote}>{blockedReason}</span>
          )}
          {last ? (
            <NcmButton
              variant={finalDanger ? 'danger' : 'primary'}
              icon={finalIcon}
              busy={busy}
              disabled={!canNext}
              onClick={onFinish}
            >
              {finalLabel}
            </NcmButton>
          ) : (
            <NcmButton
              variant="primary"
              disabled={!canNext || busy}
              onClick={() => go(idx + 1)}
            >
              Next: {steps[idx + 1]?.label}
            </NcmButton>
          )}
        </div>
      </footer>
      {dialog}
    </div>
  );
};

/**
 * Draft kept in sessionStorage (never put secrets in it).
 * const [draft, setDraft, clearDraft] = useWizardDraft('ncm.deploy.draft', { template: null, devices: [] });
 */
export const useWizardDraft = (key, initial) => {
  const [draft, setDraftState] = useState(initial);
  useEffect(() => {
    try {
      const v = window.sessionStorage.getItem(key);
      if (v) setDraftState({ ...initial, ...JSON.parse(v) });
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const setDraft = useCallback(
    (patch) =>
      setDraftState((d) => {
        const next = {
          ...d,
          ...(typeof patch === 'function' ? patch(d) : patch),
        };
        try {
          window.sessionStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      }),
    [key]
  );
  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    setDraftState(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [draft, setDraft, clear];
};
