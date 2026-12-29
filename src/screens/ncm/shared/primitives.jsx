'use client';

import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  NCM_GLOSSARY,
  NCM_STATUS,
  TONE_ICON,
  formatCount,
  getStatusInfo,
} from './ncm-utils';
import styles from './ncm.module.css';

/* ── Status pill ────────────────────────────────────────────────────── */

/**
 * <StatusBadge status="BACKUP_FAILED" /> — look and text come from the status; tone, label,
 * icon and hint override them. dot={false} hides the icon.
 */
export const StatusBadge = ({ status, tone, label, icon, hint, dot = true }) => {
  const info = getStatusInfo(status);
  if (!info && !label) return <span className={styles.muted}>—</span>;
  const t = tone || info?.tone || 'neutral';
  return (
    <span
      className={clsx(styles.stPill, styles[`tone_${t}`])}
      title={hint ?? info?.hint}
    >
      {dot && (
        <Icon
          icon={icon || info?.icon || TONE_ICON[t]}
          width={12}
          className={styles.stIcon}
        />
      )}
      <span className={styles.stLabel}>{label || info?.label}</span>
    </span>
  );
};

/** Count badge for tabs/nav: <CountBadge n={12} tone="critical" /> (max "99+"). */
export const CountBadge = ({ n, tone }) =>
  n == null ? null : (
    <span
      className={clsx(
        styles.countBadge,
        tone && n > 0 && styles[`tone_${tone}`]
      )}
    >
      {formatCount(n)}
    </span>
  );

/* ── Popover + menu ────────────────────────────────────────────────────────── */

const useCloseOnOutsideClick = (open, onClose) => {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return ref;
};

/** Icon button that opens a panel under it. */
const Popover = ({ icon, title, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useCloseOnOutsideClick(open, () => setOpen(false));
  return (
    <span ref={ref} className={styles.popAnchor}>
      <button
        type="button"
        className={clsx(
          styles.toolBtn,
          styles.toolBtnIcon,
          open && styles.toolBtnActive
        )}
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon icon={icon} width={15} />
      </button>
      {open && (
        <div className={clsx(styles.popover, styles.popoverWide)} role="dialog">
          {children}
        </div>
      )}
    </span>
  );
};

/* ── Glossary ───────────────────────────────────────────────────────── */

const LEGEND = [
  [
    'Critical / failed',
    'critical',
    'Backup failed · Login failed · Failed · Critical',
  ],
  ['Drift / high', 'high', 'Drift · High severity · Unplanned change'],
  ['Warning', 'medium', 'Stale backup · Medium severity · Not verified'],
  ['OK', 'ok', 'Managed · Pass · In sync · Completed'],
  ['In progress', 'active', 'Running · Applying'],
  ['Info', 'info', 'Low severity · Planned change · Scheduled'],
  [
    'Neutral',
    'neutral',
    'Not managed · Never backed up · No baseline · No change',
  ],
  ['Unknown', 'unknown', 'Not evaluated · Interrupted'],
];

/** Status legend — rows of tone pill + meaning. */
const StatusLegend = () => (
  <div>
    {LEGEND.map(([label, tone, meaning]) => (
      <div key={tone} className={styles.legendRow}>
        <StatusBadge label={label} tone={tone} hint={meaning} />
        <span className={styles.muted}>{meaning}</span>
      </div>
    ))}
  </div>
);

/** Header "?" button: what the words and colours mean. */
export const GlossaryPopover = () => (
    <Popover icon="lucide:circle-help" title="Glossary and status legend">
      <div className={styles.popSection}>
        <div className={styles.popTitle}>Glossary</div>
        <dl className={styles.glossList}>
          {Object.entries(NCM_GLOSSARY).map(([word, { definition }]) => (
            <div key={word} style={{ display: 'contents' }}>
              <dt>{word}</dt>
              <dd>{definition}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.popSection}>
        <div className={styles.popTitle}>Status colours</div>
        <StatusLegend />
      </div>
    </Popover>
);

/**
 * Footer status item: "<value> <label>", 12px. `tone` only for problem counts
 * ('critical'|'high'|'medium' or legacy 'bad'|'warn'|'ok'). onClick → dotted underline (filter).
 */
export const FooterStat = ({ label, value, tone, hint, onClick }) => {
  const toneClass = tone ? styles[`tone_${tone}`] || styles[tone] : undefined;
  const inner = (
    <>
      <strong className={toneClass}>{value ?? '—'}</strong> {label}
    </>
  );
  return (
    <span
      className={clsx(
        styles.footerStat,
        onClick && styles.footerStatClickable,
        onClick && styles.footerStatFilter
      )}
      title={hint}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick(e) : undefined}
    >
      {inner}
    </span>
  );
};

/** Inline ⚠ marker for state that changed / needs attention; `title` says exactly what happened. */
export const ChangeWarn = ({ title, children }) => (
  <span className={styles.changeWarn} title={title}>
    <Icon icon="lucide:triangle-alert" width={13} />
    {children}
  </span>
);

/* ── Form controls ───────────────────────────────────────── */

/** Search box; onChange is called when the typing pauses. */
export const SearchBox = ({
  value,
  onChange,
  placeholder = 'Search…',
}) => {
  const [text, setText] = useState(value || '');
  const first = useRef(true);
  useEffect(() => {
    // The value comes back trimmed: keep the space the user has just typed
    setText((t) => (t.trim() === (value || '') ? t : value || ''));
  }, [value]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const t = setTimeout(() => onChange(text.trim()), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className={styles.searchBox}>
      <Icon icon="lucide:search" width={15} className={styles.searchIcon} />
      <input
        className={styles.input}
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.stopPropagation();
            setText('');
          }
        }}
      />
    </div>
  );
};

/** Compact select used in filter bars. options: [{value,label}] */
export const FilterSelect = ({
  value,
  onChange,
  options,
  placeholder,
}) => (
  <div className={styles.filterItem}>
    <SelectComponent
      compact
      options={options}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
    />
  </div>
);

/** Form row: label above, help text under. */
export const FormRow = ({ label, required, hint, full, children }) => (
  <div className={clsx(styles.formRow, full && styles.formRowFull)}>
    {label && (
      <label className={clsx(styles.label, required && styles.required)}>
        {label}
      </label>
    )}
    {children}
    {hint && <span className={styles.hint}>{hint}</span>}
  </div>
);

/** Refresh button in the bottom-right corner of every screen. */
export const RefreshButton = ({ loading, onClick }) => (
  <button
    type="button"
    className={styles.toolBtn}
    onClick={onClick}
    disabled={loading}
  >
    <Icon
      icon="lucide:refresh-cw"
      width={14}
      className={loading ? 'spin' : undefined}
    />
    Refresh
  </button>
);

/** Icon-only button. small → 24px row action. danger → red hover. */
export const IconButton = ({
  icon,
  title,
  onClick,
  danger,
  disabled,
  spinning,
  small,
  href,
}) => {
  const cls = clsx(
    styles.iconBtn,
    small && styles.iconBtnSm,
    danger && styles.iconBtnDanger
  );
  const iconElement = (
    <Icon
      icon={spinning ? 'lucide:loader-2' : icon}
      width={15}
      className={spinning ? 'spin' : undefined}
    />
  );
  if (href && !disabled)
    return (
      <Link
        href={href}
        className={cls}
        title={title}
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        {iconElement}
      </Link>
    );
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={cls}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      disabled={disabled}
    >
      {iconElement}
    </button>
  );
};

export { NCM_STATUS };
