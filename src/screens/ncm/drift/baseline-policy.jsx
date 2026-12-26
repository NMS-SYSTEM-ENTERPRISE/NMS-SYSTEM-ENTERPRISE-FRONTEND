'use client';

/**
 * Baseline policy (the only NCM-wide setting): which backup counts as a device's
 * known-good configuration. GET / PUT /backups/baseline-policy.
 * Shown on the Changes screen, where configurations are compared against the baseline.
 */
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { setBaselinePolicyApi } from '@/networking/ncm/ncm-apis';
import clsx from 'clsx';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog, useNcmAdmin } from '../shared/components';
import { errorMessage, formatDateTime } from '../shared/ncm-utils';
import styles from '../shared/ncm.module.css';
import policyStyles from './baseline-policy.module.css';

export const POLICY_TEXT = {
  KEEP_FIRST: {
    short: 'Keep first',
    title: 'Keep the first backup as baseline',
    text: 'The baseline stays fixed. Every later change is flagged ⚠ “changed from baseline” until someone accepts it. Recommended for audits.',
  },
  LATEST: {
    short: 'Always latest',
    title: 'Always use the latest backup as baseline',
    text: 'Every new backup becomes the baseline automatically. Changes are not flagged against a known-good configuration.',
  },
};

/** info: GET /backups/baseline-policy result; onChanged: reload it after a change. */
export const BaselinePolicyDialog = ({ isOpen, onClose, info, onChanged }) => {
  const [target, setTarget] = useState(null); // policy awaiting confirmation
  const [applyExisting, setApplyExisting] = useState(true);
  const [busy, setBusy] = useState(false);
  const isAdmin = useNcmAdmin();
  const current = info?.policy;

  const save = async () => {
    setBusy(true);
    try {
      const res = await setBaselinePolicyApi({
        policy: target,
        apply_to_existing: target === 'LATEST' && applyExisting,
      });
      const a = res.applied;
      toast.success(
        `Baseline policy: ${res.label}.` +
          (a
            ? ` ${a.baselines_set ?? 0} device(s) moved to their latest version, ${a.already_baseline ?? 0} already were.`
            : '')
      );
      onChanged?.();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change the baseline policy'));
    } finally {
      setBusy(false);
      setTarget(null);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen && !target}
        onClose={onClose}
        title="Baseline policy"
        className={policyStyles.modal}
      >
        <div className={policyStyles.body}>
          <p className={styles.muted}>
            Which backup counts as a device&apos;s known-good configuration.
            Changes on this page are compared against it. Applies to all devices.
          </p>
          {info && !info.storage_available && (
            <div className={styles.notice}>{info.note}</div>
          )}
          {!info ? (
            <span className={styles.muted}>Loading…</span>
          ) : (
            <div className={policyStyles.options}>
              {(info.options || []).map((o) => {
                const t = POLICY_TEXT[o.value] || { title: o.label };
                const isCurrent = o.value === current;
                return (
                  <button
                    key={o.value}
                    type="button"
                    className={clsx(policyStyles.option, isCurrent && policyStyles.optionActive)}
                    disabled={
                      !isAdmin || isCurrent || !info.storage_available || busy
                    }
                    onClick={() => setTarget(o.value)}
                  >
                    <span className={policyStyles.radio} aria-hidden>
                      {isCurrent && <span />}
                    </span>
                    <span className={policyStyles.optionBody}>
                      <strong>
                        {t.title}
                        {isCurrent && (
                          <span className={clsx(styles.pill, styles.pillOk)}>
                            current
                          </span>
                        )}
                        {o.value === 'KEEP_FIRST' && (
                          <span className={styles.pill}>default</span>
                        )}
                      </strong>
                      {t.text && <span className={styles.muted}>{t.text}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className={policyStyles.foot}>
            <span className={styles.muted}>
              {info?.updated_at
                ? `Last changed ${formatDateTime(info.updated_at)}${info.updated_by ? ` by ${info.updated_by}` : ''}`
                : ''}
            </span>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(target)}
        title="Change the baseline policy"
        busy={busy}
        message={
          target === 'LATEST'
            ? 'Every new backup becomes the baseline of its device automatically. Applies to all devices.'
            : 'The baseline stays fixed: new backups no longer become the baseline. Applies to all devices.'
        }
        changes={
          target === 'LATEST'
            ? [
                'A changed configuration is accepted as the new baseline as soon as it is backed up',
                'No ⚠ "changed from baseline" warning for new changes (each version still shows +/- vs the previous one)',
                'You can still set any version as baseline by hand',
              ]
            : [
                'Current baselines stay as they are',
                'Every later change shows ⚠ until you accept it',
                'A device without a baseline still gets its first backup as baseline',
              ]
        }
        warning={
          target === 'LATEST'
            ? 'Changes will no longer be flagged against a known-good configuration.'
            : undefined
        }
        confirmLabel="Change policy"
        onConfirm={save}
        onClose={() => setTarget(null)}
      >
        {target === 'LATEST' && (
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={applyExisting}
              onChange={(e) => setApplyExisting(e.target.checked)}
            />
            Also make the latest backup of every device its baseline now
          </label>
        )}
      </ConfirmDialog>
    </>
  );
};
