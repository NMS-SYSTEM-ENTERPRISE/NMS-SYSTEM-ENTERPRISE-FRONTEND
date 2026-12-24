'use client';

import { Modal } from '@/components/ui/modal';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useState } from 'react';
import styles from './ncm.module.css';

/**
 * Asks before anything is changed: what will happen, and a warning when it is dangerous.
 * <ConfirmDialog isOpen title message changes={['…']} warning danger confirmLabel busy onConfirm onClose />
 */
export const ConfirmDialog = ({
  isOpen,
  title,
  message,
  changes = [],
  warning,
  danger,
  confirmLabel = 'Confirm',
  busy,
  onConfirm,
  onClose,
  children,
}) => {
  if (!isOpen) return null;
  const steps = changes.filter(Boolean);
  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title={title}>
      <div className={styles.form} style={{ maxWidth: 560 }}>
        {(danger || warning) && (
          <div className={styles.warningBanner}>
            <Icon icon="lucide:triangle-alert" width={18} />
            <span>
              {warning ||
                'This action changes data. Review what will happen before you continue.'}
            </span>
          </div>
        )}
        {message && <div className={styles.confirmMessage}>{message}</div>}
        {steps.length > 0 && (
          <div>
            <div className={styles.confirmChangesTitle}>What will happen</div>
            <ul className={styles.confirmChanges}>
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>
        )}
        {children}
        <div className={styles.formActions}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className={clsx(
              styles.toolBtn,
              danger ? styles.toolBtnDangerFull : styles.toolBtnPrimary
            )}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && (
              <Icon icon="lucide:loader-2" width={14} className="spin" />
            )}
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};

/**
 * One dialog per screen: const [ask, dialog] = useConfirm(); render {dialog};
 * ask({ title, message, changes, warning, danger, confirmLabel, onConfirm: async () => … }).
 * It stays open while onConfirm runs.
 */
export const useConfirm = () => {
  const [options, setOptions] = useState(null);
  const [busy, setBusy] = useState(false);
  const dialog = (
    <ConfirmDialog
      {...options}
      isOpen={Boolean(options)}
      busy={busy}
      onClose={() => setOptions(null)}
      onConfirm={async () => {
        setBusy(true);
        try {
          await options.onConfirm();
        } finally {
          setBusy(false);
          setOptions(null);
        }
      }}
    />
  );
  return [setOptions, dialog];
};
