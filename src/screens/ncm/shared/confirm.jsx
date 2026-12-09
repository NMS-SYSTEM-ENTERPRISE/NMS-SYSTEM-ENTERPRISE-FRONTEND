'use client';

/**
 * Confirmation dialog with tiers (spec §2.14, §4.0).
 *   tier 1 — 440px, question title, one-line consequence, cyan primary (focused).
 *   tier 2 — 560px, What will happen / What will NOT happen, scope line, locked facts,
 *            danger primary with verb+object, Cancel focused; reason via requireNote.
 *   tier 3 — tier 2 + "Type 48 to confirm"; Enter never submits.
 * Without `tier` the legacy behaviour is kept (warning banner when danger/warning).
 */
import { Modal } from '@/components/ui/modal';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './ncm-utils';
import styles from './ncm.module.css';

const BAD_LABELS = /^(ok|yes)$/i;

/**
 * <ConfirmDialog isOpen title="Restore core-sw-12 to v38?" tier={2}
 *   message="…one line…" scope="1 device · Aruba" changes={[…]} willNot={[…]}
 *   lockedFacts={['Running config is backed up before and after — always on']}
 *   requireNote={{ label: 'Reason', placeholder: 'Why…' }} typedConfirm="48"
 *   confirmLabel="Restore 1 device" danger busy onConfirm={({ note }) => …} onClose />
 */
export const ConfirmDialog = ({
  isOpen,
  title,
  message,
  consequence,
  changes,
  willNot,
  lockedFacts,
  scope,
  warning,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger,
  tier,
  typedConfirm,
  requireNote,
  noteLabel,
  busy,
  error,
  onConfirm,
  onClose,
  children,
}) => {
  const [note, setNote] = useState('');
  const [typed, setTyped] = useState('');
  const [touched, setTouched] = useState(false);
  const cancelRef = useRef(null);
  const primaryRef = useRef(null);
  const legacy = tier == null;
  const t = legacy ? null : Number(tier);
  const typedTarget =
    typedConfirm != null && typedConfirm !== false
      ? String(typedConfirm)
      : t === 3
        ? 'CONFIRM'
        : null;
  const noteCfg = requireNote
    ? typeof requireNote === 'object'
      ? requireNote
      : { label: noteLabel || 'Reason' }
    : null;
  const minNote = noteCfg?.minLength ?? 3;

  useEffect(() => {
    if (isOpen) {
      setNote('');
      setTyped('');
      setTouched(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || legacy) return undefined;
    const id = setTimeout(() => {
      if (typedTarget) return; // focus goes to the typed field via autoFocus
      if (t >= 2) cancelRef.current?.focus();
      else primaryRef.current?.focus();
    }, 0);
    return () => clearTimeout(id);
  }, [isOpen, legacy, t, typedTarget]);

  if (
    process.env.NODE_ENV !== 'production' &&
    BAD_LABELS.test(String(confirmLabel))
  )
    // eslint-disable-next-line no-console
    console.warn(
      '[ncm] ConfirmDialog: never use "OK"/"Yes" — use verb + object.'
    );

  const noteOk = !noteCfg || note.trim().length >= minNote;
  const typedOk = !typedTarget || typed.trim() === typedTarget;
  const canConfirm = noteOk && typedOk && !busy;
  const isDanger = danger ?? (t != null && t >= 2);
  const lead = consequence ?? message;

  const submit = () => {
    setTouched(true);
    if (!canConfirm) return;
    onConfirm?.({ note: note.trim() });
  };

  if (!isOpen) return null;
  return (
    <Modal isOpen={isOpen} onClose={busy ? undefined : onClose} title={title}>
      <div
        className={clsx(
          legacy ? styles.form : styles.confirm,
          !legacy && t >= 2 && styles.confirmT2
        )}
        style={legacy ? { maxWidth: 560 } : undefined}
        onKeyDown={(e) => {
          // tier >= 2: Enter never confirms (S10); tier 1 Enter on the primary only (native)
          if (
            e.key === 'Enter' &&
            !legacy &&
            t >= 2 &&
            e.target.tagName !== 'TEXTAREA'
          )
            e.preventDefault();
        }}
      >
        {legacy && (danger || warning) && (
          <div className={styles.warningBanner}>
            <Icon icon="lucide:triangle-alert" width={18} />
            <span>
              {warning ||
                'This action changes data. Review what will happen before you continue.'}
            </span>
          </div>
        )}
        {!legacy && warning && (
          <div className={styles.warningBanner}>
            <Icon icon="lucide:triangle-alert" width={18} />
            <span>{warning}</span>
          </div>
        )}
        {lead && (
          <div
            className={
              legacy ? styles.confirmMessage : styles.confirmConsequence
            }
          >
            {lead}
          </div>
        )}
        {scope && (
          <div className={styles.scopeLine}>
            <Icon icon="lucide:target" width={14} />
            <span>{scope}</span>
          </div>
        )}
        {changes?.filter(Boolean).length > 0 && (
          <div>
            <div
              className={
                legacy ? styles.confirmChangesTitle : styles.sectionLabel
              }
            >
              What will happen
            </div>
            <ul className={legacy ? styles.confirmChanges : styles.checkList}>
              {changes.filter(Boolean).map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        {willNot?.filter(Boolean).length > 0 && (
          <div>
            <div className={styles.sectionLabel}>What will NOT happen</div>
            <ul className={styles.willNotList}>
              {willNot.filter(Boolean).map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        {lockedFacts?.filter(Boolean).length > 0 && (
          <div>
            {lockedFacts.filter(Boolean).map((f, i) => (
              <div key={i} className={styles.lockedFact}>
                <Icon icon="lucide:lock" width={13} />
                <span>{f}</span>
              </div>
            ))}
          </div>
        )}
        {children}
        {noteCfg && (
          <div className={styles.formRow}>
            <label
              className={clsx(styles.label, styles.required)}
              htmlFor="ncm-confirm-note"
            >
              {noteCfg.label || 'Reason'}
            </label>
            <textarea
              id="ncm-confirm-note"
              className={clsx(
                styles.input,
                touched && !noteOk && styles.inputError
              )}
              style={{
                minHeight: 64,
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
              placeholder={
                noteCfg.placeholder ||
                'Why are you doing this? Saved with the job.'
              }
              value={note}
              maxLength={noteCfg.maxLength || 500}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => setTouched(true)}
            />
            {touched && !noteOk && (
              <span className={styles.fieldError}>
                <Icon icon="lucide:circle-x" width={12} />
                {`${noteCfg.label || 'Reason'} is required (at least ${minNote} characters).`}
              </span>
            )}
            {noteCfg.hint && (
              <span className={styles.hint}>{noteCfg.hint}</span>
            )}
          </div>
        )}
        {typedTarget && (
          <div className={clsx(styles.formRow, styles.typedConfirm)}>
            <label className={styles.label} htmlFor="ncm-confirm-typed">
              Type <strong>{typedTarget}</strong> to confirm
            </label>
            <input
              id="ncm-confirm-typed"
              className={styles.input}
              value={typed}
              autoComplete="off"
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            />
          </div>
        )}
        {error && (
          <div className={styles.errorBanner} role="alert">
            <Icon icon="lucide:circle-x" width={16} />
            <div className={styles.errorBannerMain}>{errorMessage(error)}</div>
          </div>
        )}
        <div className={legacy ? styles.formActions : styles.modalFooter}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.toolBtn}
            onClick={onClose}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <div className={legacy ? undefined : styles.modalFooterEnd}>
            <button
              ref={primaryRef}
              type="button"
              className={clsx(
                styles.toolBtn,
                isDanger ? styles.toolBtnDanger : styles.toolBtnPrimary
              )}
              style={
                isDanger
                  ? {
                      background: 'var(--color-danger)',
                      color: '#fff',
                      borderColor: 'var(--color-danger)',
                    }
                  : undefined
              }
              onClick={submit}
              disabled={
                busy ||
                (!legacy && touched && !canConfirm) ||
                (typedTarget && !typedOk)
              }
              aria-disabled={!canConfirm}
            >
              {busy && (
                <Icon icon="lucide:loader-2" width={14} className="spin" />
              )}
              {busy ? 'Working…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

/**
 * One ConfirmDialog per screen. const [ask, dialog] = useConfirm(); render {dialog}.
 * ask({ title, message|consequence, tier, scope, changes, willNot, lockedFacts, requireNote,
 *       typedConfirm, warning, danger, confirmLabel, body, keepOpenOnError,
 *       onConfirm: async ({ note }) => … })
 * The dialog stays open (busy) while onConfirm runs and closes when it settles. With
 * keepOpenOnError the dialog stays open and shows the error instead of closing.
 */
export const useConfirm = () => {
  const [opts, setOpts] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ask = useCallback((o) => {
    setError(null);
    setOpts(o);
  }, []);
  const { body, onConfirm, keepOpenOnError, ...rest } = opts || {};
  const dialog = (
    <ConfirmDialog
      {...rest}
      isOpen={!!opts}
      busy={busy}
      error={error}
      onClose={() => !busy && setOpts(null)}
      onConfirm={async (ctx) => {
        setBusy(true);
        setError(null);
        let failed = null;
        try {
          await onConfirm?.(ctx);
        } catch (e) {
          failed = e;
        } finally {
          setBusy(false);
          if (failed && keepOpenOnError) setError(failed);
          else setOpts(null);
        }
      }}
    >
      {body}
    </ConfirmDialog>
  );
  return [ask, dialog];
};
