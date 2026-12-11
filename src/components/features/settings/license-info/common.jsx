'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { FormField } from '@/components/ui/form-field';
import styles from './styles.module.css';
import { statusTone, titleCase } from './utils';

export const StatusBadge = ({ status, label }) => (
  <span className={clsx(styles.badge, styles[`tone_${statusTone(status)}`])}>
    {label || titleCase(status) || '—'}
  </span>
);

/** "used / max" with a thin bar; amber when full, red when over. */
export const UsageMeter = ({ used = 0, max }) => {
  if (!max) return <span className={styles.usageText}>{used} / ∞</span>;
  const pct = Math.min(100, Math.round((used / max) * 100));
  return (
    <div className={styles.usage} title={`${used} of ${max} used`}>
      <span className={styles.usageText}>
        {used} / {max}
      </span>
      <div className={styles.usageTrack}>
        <div
          className={clsx(styles.usageFill, used > max ? styles.usageOver : used === max && styles.usageFull)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

/**
 * Confirmation dialog. With `reasonLabel` it also asks for a reason (required)
 * and passes it to onConfirm(reason).
 */
export const ConfirmDialog = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'primary',
  reasonLabel,
  reasonPlaceholder,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setBusy(false);
    }
  }, [isOpen]);

  const needsReason = Boolean(reasonLabel);
  const canConfirm = !busy && (!needsReason || reason.trim().length > 0);

  const handleConfirm = async () => {
    if (!canConfirm) return;
    setBusy(true);
    try {
      await onConfirm(needsReason ? reason.trim() : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={busy ? undefined : onClose} title={title}>
      <div className={styles.form}>
        {message && <div className={styles.subtitle}>{message}</div>}
        {needsReason && (
          <FormField label={reasonLabel} required>
            <textarea
              className={styles.textarea}
              value={reason}
              placeholder={reasonPlaceholder}
              maxLength={500}
              autoFocus
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
        )}
        <div className={styles.formFooter}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={variant} onClick={handleConfirm} disabled={!canConfirm}>
            {busy ? 'Please wait…' : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
