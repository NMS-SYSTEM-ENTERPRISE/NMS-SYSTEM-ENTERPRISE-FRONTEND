'use client';

/** Settings > NCM Settings: which backup of a device its later backups are compared with. */
import { getBaselinePolicyApi, setBaselinePolicyApi } from '@/networking/ncm/ncm-apis';
import {
  ConfirmDialog,
  NcmPage,
  RefreshButton,
  useLoader,
  useNcmAdmin,
} from '@/screens/ncm/shared/components';
import { errorMessage, formatDateTime } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import clsx from 'clsx';
import { useState } from 'react';
import { toast } from 'sonner';
import policyStyles from './baseline-policy.module.css';

export const POLICY_TEXT = {
  KEEP_FIRST: {
    short: 'Keep first',
    title: 'Keep the first backup',
    text: 'Every later change is shown on the Changes screen until someone accepts it.',
    question: 'New backups no longer become the baseline.',
    changes: [
      'The baselines the devices have now stay as they are',
      'Every later change is shown until you accept it',
      'A device without a baseline still gets its first backup as baseline',
    ],
  },
  LATEST: {
    short: 'Always latest',
    title: 'Always use the latest backup',
    text: 'Every new backup becomes the baseline, so changes are not reported.',
    question: 'Every new backup becomes the baseline of its device.',
    changes: [
      'A changed configuration is accepted as soon as it is backed up',
      'You can still choose any version as baseline by hand',
    ],
    warning: 'The Changes screen will no longer report new changes.',
  },
};

const BaselinePolicy = () => {
  const { data: info, loading, error, reload } = useLoader(() => getBaselinePolicyApi(), []);
  const [target, setTarget] = useState(null); // the policy waiting for a yes
  const [applyExisting, setApplyExisting] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const isAdmin = useNcmAdmin();

  const save = async () => {
    setIsSaving(true);
    try {
      const { applied } = await setBaselinePolicyApi({
        policy: target,
        apply_to_existing: target === 'LATEST' && applyExisting,
      });
      toast.success(
        applied
          ? `Baseline policy saved. ${applied.baselines_set ?? 0} device(s) now use their latest backup.`
          : 'Baseline policy saved'
      );
      reload(true);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change the baseline policy'));
    } finally {
      setIsSaving(false);
      setTarget(null);
    }
  };

  return (
    <NcmPage
      title="Baseline Policy"
      icon="lucide:flag"
      description="The backup each device is compared with to find changes. Applies to all devices."
      footer={{
        status: info?.updated_at && (
          <span>
            Last changed {formatDateTime(info.updated_at)}
            {info.updated_by ? ` by ${info.updated_by}` : ''}
          </span>
        ),
        actions: <RefreshButton loading={loading} onClick={() => reload()} />,
      }}
    >
      {error && (
        <div className={styles.notice}>Could not load the baseline policy: {errorMessage(error)}</div>
      )}
      {info && !info.storage_available && <div className={styles.notice}>{info.note}</div>}
      {!info && loading && <span className={styles.muted}>Loading…</span>}
      {info && (
        <div className={policyStyles.options} role="radiogroup" aria-label="Baseline policy">
          {info.options.map(({ value, label }) => {
            const isCurrent = value === info.policy;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={isCurrent}
                className={clsx(policyStyles.option, isCurrent && policyStyles.optionActive)}
                disabled={!isAdmin || isCurrent || !info.storage_available || isSaving}
                onClick={() => setTarget(value)}
              >
                <span className={policyStyles.radio} aria-hidden>
                  {isCurrent && <span />}
                </span>
                <span className={policyStyles.optionBody}>
                  <strong>{POLICY_TEXT[value]?.title || label}</strong>
                  <span className={styles.muted}>{POLICY_TEXT[value]?.text}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(target)}
        title="Change the baseline policy"
        busy={isSaving}
        message={`${POLICY_TEXT[target]?.question} This applies to all devices.`}
        changes={POLICY_TEXT[target]?.changes || []}
        warning={POLICY_TEXT[target]?.warning}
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
            Also use the latest backup of every device as its baseline now
          </label>
        )}
      </ConfirmDialog>
    </NcmPage>
  );
};

export default BaselinePolicy;
