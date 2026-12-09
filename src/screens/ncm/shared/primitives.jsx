'use client';

/**
 * Small NCM building blocks: pills, tags, terms, popovers, menus, KPI tiles, empty/error.
 * Spec §2.5–§2.8, §2.16.
 */
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  NCM_GLOSSARY,
  NCM_STATUS,
  TONE_ICON,
  countText,
  formatDateTimeFull,
  staleness,
  statusInfo,
  timeAgo,
} from './ncm-utils';
import styles from './ncm.module.css';

/* ── Status pill (§2.6) ────────────────────────────────────────────────────── */

/**
 * <StatusBadge status="BACKUP_FAILED" kind="ncm" onClick={openEvidence} />
 * - status: backend value (see NCM_STATUS). kind: 'ncm'|'compliance'|'drift'|'job'|'template'|'schedule'|'profile'
 *   resolves values whose meaning differs by domain (ERROR = "Login failed" for kind="ncm").
 * - tone/label/icon override the table; `suffix` appends text ("Drift +3/−1").
 * - dot={false} hides the icon (legacy prop). onClick → renders a button (evidence).
 */
export const StatusBadge = ({
  status,
  kind,
  tone,
  label,
  icon,
  hint,
  suffix,
  dot = true,
  onClick,
  className,
  ariaLabel,
}) => {
  const info = statusInfo(status, kind);
  if (!info && !label) return <span className={styles.muted}>—</span>;
  const t = tone || info?.tone || 'neutral';
  const text = label || info?.label;
  const ic = icon || info?.icon || TONE_ICON[t];
  const title = hint ?? info?.hint;
  const content = (
    <>
      {dot && <Icon icon={ic} width={12} className={styles.stIcon} />}
      <span className={styles.stLabel}>
        {text}
        {suffix ? ` ${suffix}` : ''}
      </span>
    </>
  );
  const cls = clsx(styles.stPill, styles[`tone_${t}`], className);
  if (onClick)
    return (
      <button
        type="button"
        className={cls}
        title={title}
        aria-label={
          ariaLabel || `${text}${suffix ? ` ${suffix}` : ''}, open details`
        }
        onClick={(e) => {
          e.stopPropagation();
          onClick(e);
        }}
      >
        {content}
      </button>
    );
  return (
    <span className={cls} title={title} aria-label={ariaLabel}>
      {content}
    </span>
  );
};

/** <SeverityPill severity="CRITICAL" /> — Critical is the only solid pill. */
export const SeverityPill = ({ severity, onClick, className }) =>
  severity ? (
    <StatusBadge
      status={String(severity).toUpperCase()}
      onClick={onClick}
      className={clsx(styles.sevSolid, className)}
    />
  ) : (
    <span className={styles.muted}>—</span>
  );

/** Icon + word in a tone, no pill: <ToneText tone="critical" icon="lucide:circle-x">Failed</ToneText> */
export const ToneText = ({
  tone = 'neutral',
  icon,
  children,
  title,
  className,
}) => (
  <span
    className={clsx(styles.toneText, styles[`tone_${tone}`], className)}
    title={title}
  >
    {icon !== false && <Icon icon={icon || TONE_ICON[tone]} width={13} />}
    {children}
  </span>
);

/** "+12 −3" in success/danger text colours (counts only). */
export const DiffCount = ({ added = 0, removed = 0, title }) => (
  <span title={title} className={styles.num}>
    <span className={styles.plus}>+{added}</span>{' '}
    <span className={styles.minus}>−{removed}</span>
  </span>
);

/* ── Version tag (§2.6) ────────────────────────────────────────────────────── */

/**
 * <VersionTag n={41} baseline latest href="/ncm/devices/12?tab=versions&v=395" />
 * baseline → "★ v38 Baseline" (showWord=false → "★ v38"); latest → "v41 Latest".
 */
export const VersionTag = ({
  n,
  baseline,
  latest,
  showWord = true,
  href,
  onClick,
  title,
  className,
}) => {
  if (n == null) return <span className={styles.muted}>—</span>;
  const inner = (
    <>
      {baseline && <span className={styles.versionStar}>★</span>}
      <span>v{n}</span>
      {showWord && baseline && (
        <span className={styles.versionExtra}>Baseline</span>
      )}
      {showWord && latest && !baseline && (
        <span className={styles.versionExtra}>Latest</span>
      )}
    </>
  );
  const cls = clsx(styles.versionTag, className);
  const t =
    title ||
    `Version ${n}${baseline ? ' (Baseline)' : ''}${latest ? ' (Latest)' : ''}`;
  if (href)
    return (
      <Link
        href={href}
        className={cls}
        title={t}
        onClick={(e) => e.stopPropagation()}
      >
        {inner}
      </Link>
    );
  if (onClick)
    return (
      <button
        type="button"
        className={cls}
        title={t}
        style={{ cursor: 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onClick(e);
        }}
      >
        {inner}
      </button>
    );
  return (
    <span className={cls} title={t}>
      {inner}
    </span>
  );
};

/** Neutral meta pill (vendor, group, template type) — never coloured. */
export const NcmPill = ({ children, title, icon, className }) => (
  <span className={clsx(styles.pill, styles.metaPill, className)} title={title}>
    {icon && <Icon icon={icon} width={12} />}
    {children}
  </span>
);

/** Count badge for tabs/nav: <CountBadge n={12} tone="critical" /> (max "99+"). */
export const CountBadge = ({ n, tone, title }) =>
  n == null ? null : (
    <span
      className={clsx(
        styles.countBadge,
        tone && n > 0 && styles[`tone_${tone}`]
      )}
      title={title}
    >
      {countText(n)}
    </span>
  );

/* ── Time ──────────────────────────────────────────────────────────────────── */

/**
 * Relative time with absolute on hover; `stale` adds the Stale pill past the threshold.
 * <TimeAgo ts={row.last_backup_at} stale />  → "3 h ago" | ⚠ "Stale 3 d" | "Never"
 */
export const TimeAgo = ({
  ts,
  stale = false,
  hours,
  never = 'Never',
  className,
}) => {
  if (!ts)
    return <span className={clsx(styles.muted, className)}>{never}</span>;
  const s = staleness(ts, hours);
  if (stale && s.stale)
    return (
      <StatusBadge
        status="STALE"
        label={s.label}
        hint={`${formatDateTimeFull(ts)} — older than the stale threshold`}
        className={className}
      />
    );
  return (
    <span title={formatDateTimeFull(ts)} className={className}>
      {timeAgo(ts)}
    </span>
  );
};

/* ── Popover + menu ────────────────────────────────────────────────────────── */

const useOutside = (open, onClose) => {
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

/**
 * Anchored popover (280px). <NcmPopover trigger={(open, toggle) => <button onClick={toggle}/>}>…</NcmPopover>
 * or with `label`/`icon` for a default tool button. align: 'right' (default) | 'left'. wide: 420px.
 */
export const NcmPopover = ({
  trigger,
  label,
  icon,
  title,
  align = 'right',
  wide,
  children,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useOutside(open, close);
  const toggle = (e) => {
    e?.stopPropagation?.();
    setOpen((o) => !o);
  };
  return (
    <span ref={ref} className={styles.popAnchor}>
      {trigger ? (
        trigger(open, toggle)
      ) : (
        <button
          type="button"
          className={clsx(
            styles.toolBtn,
            !label && styles.toolBtnIcon,
            open && styles.toolBtnActive
          )}
          title={title}
          aria-label={title || label}
          aria-expanded={open}
          onClick={toggle}
        >
          {icon && <Icon icon={icon} width={15} />}
          {label}
        </button>
      )}
      {open && (
        <div
          className={clsx(
            styles.popover,
            align === 'left' && styles.popoverLeft,
            wide && styles.popoverWide,
            className
          )}
          role="dialog"
          onClick={(e) => e.stopPropagation()}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </span>
  );
};

/**
 * Dropdown menu (kebab ⋮ by default). items: [{ label, icon, onClick, href, danger, disabled, hint }
 *   | 'divider' | null]. Falsy items are skipped; dividers at edges are trimmed.
 */
export const NcmMenu = ({
  items = [],
  icon = 'lucide:more-vertical',
  label,
  title = 'More actions',
  align = 'right',
  small = true,
}) => {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useOutside(open, close);
  const list = items.filter(Boolean).filter((it, i, arr) => {
    if (it !== 'divider') return true;
    return i > 0 && i < arr.length - 1 && arr[i - 1] !== 'divider';
  });
  if (!list.length) return null;
  return (
    <span ref={ref} className={styles.popAnchor}>
      <button
        type="button"
        className={clsx(
          label ? styles.toolBtn : styles.iconBtn,
          !label && small && styles.iconBtnSm,
          open && label && styles.toolBtnActive
        )}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        {label}
        <Icon icon={label ? 'lucide:chevron-down' : icon} width={15} />
      </button>
      {open && (
        <div
          className={clsx(styles.menu)}
          style={align === 'left' ? { left: 0, right: 'auto' } : undefined}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {list.map((it, i) =>
            it === 'divider' ? (
              <div key={`d${i}`} className={styles.menuDivider} />
            ) : it.href && !it.disabled ? (
              <Link
                key={it.label}
                href={it.href}
                role="menuitem"
                className={clsx(
                  styles.menuItem,
                  it.danger && styles.menuDanger
                )}
                title={it.hint}
                onClick={close}
              >
                {it.icon && <Icon icon={it.icon} width={14} />}
                {it.label}
              </Link>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                title={it.hint}
                className={clsx(
                  styles.menuItem,
                  it.danger && styles.menuDanger
                )}
                onClick={() => {
                  close();
                  it.onClick?.();
                }}
              >
                {it.icon && <Icon icon={it.icon} width={14} />}
                {it.label}
              </button>
            )
          )}
        </div>
      )}
    </span>
  );
};

/* ── Glossary (§2.8) ───────────────────────────────────────────────────────── */

/**
 * <Term name="Drift" /> or <Term name="Drift">drift</Term> — dotted underline, definition on hover.
 * Use on the first occurrence per screen only.
 */
export const Term = ({ name, children }) => {
  const def = NCM_GLOSSARY[name]?.definition;
  if (!def) return <>{children ?? name}</>;
  return (
    <span
      className={styles.term}
      title={def}
      tabIndex={0}
      aria-label={`${name}: ${def}`}
    >
      {children ?? name}
    </span>
  );
};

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

/** Status legend (§2.5) — rows of tone pill + meaning. */
export const StatusLegend = () => (
  <div>
    {LEGEND.map(([label, tone, meaning]) => (
      <div key={tone} className={styles.legendRow}>
        <StatusBadge label={label} tone={tone} hint={meaning} />
        <span className={styles.muted}>{meaning}</span>
      </div>
    ))}
  </div>
);

/**
 * Header "?" button: Glossary + Status legend popover (§0.31).
 * terms: optional list of glossary keys to show first (screen-relevant); default all.
 */
export const GlossaryPopover = ({ terms }) => {
  const keys = terms?.length ? terms : Object.keys(NCM_GLOSSARY);
  return (
    <NcmPopover
      icon="lucide:circle-help"
      title="Glossary and status legend"
      wide
    >
      <div className={styles.popSection}>
        <div className={styles.popTitle}>Glossary</div>
        <dl className={styles.glossList}>
          {keys
            .filter((k) => NCM_GLOSSARY[k])
            .map((k) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>{k}</dt>
                <dd>{NCM_GLOSSARY[k].definition}</dd>
              </div>
            ))}
        </dl>
      </div>
      <div className={styles.popSection}>
        <div className={styles.popTitle}>Status colours</div>
        <StatusLegend />
      </div>
    </NcmPopover>
  );
};

/* ── KPI tile (§2.7) ───────────────────────────────────────────────────────── */

/**
 * <NcmKpi label="Backup failed" value={4} tone="critical" href="/ncm/devices?ncm_status=BACKUP_FAILED"
 *         sub="since 02:00 run" zeroText="All 287 backed up in last 26 h" icon="lucide:archive-x" />
 * Non-zero problem value → 3px tone bar + value in tone. Zero → muted value + zeroText.
 * `href` required (every number is a door); `onClick` alternative renders a button. loading → skeleton.
 */
export const NcmKpi = ({
  label,
  value,
  tone,
  href,
  onClick,
  sub,
  zeroText,
  icon,
  hint,
  loading,
}) => {
  const zero = value === 0 || value === '0';
  const problem = tone && !zero && value != null;
  const body = (
    <>
      {problem && (
        <span className={clsx(styles.kpiBar, styles[`tone_${tone}`])} />
      )}
      <span className={styles.kpiLabel}>{label}</span>
      {icon && <Icon icon={icon} width={16} className={styles.kpiIcon} />}
      {loading ? (
        <span
          className={styles.skeleton}
          style={{ width: '60%', height: 28 }}
        />
      ) : (
        <span
          className={clsx(
            styles.kpiValue,
            zero && styles.kpiValueMuted,
            problem && styles[`tone_${tone}`]
          )}
        >
          {value ?? '—'}
        </span>
      )}
      <span
        className={styles.kpiSub}
        title={
          typeof (zero ? zeroText : sub) === 'string'
            ? zero
              ? zeroText
              : sub
            : undefined
        }
      >
        {loading ? ' ' : zero && zeroText ? zeroText : sub || ' '}
      </span>
      {(href || onClick) && (
        <Icon
          icon="lucide:arrow-right"
          width={14}
          className={styles.kpiArrow}
        />
      )}
    </>
  );
  if (href)
    return (
      <Link href={href} className={styles.kpi} title={hint}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button
        type="button"
        className={styles.kpi}
        title={hint}
        onClick={onClick}
      >
        {body}
      </button>
    );
  return (
    <div className={styles.kpi} title={hint}>
      {body}
    </div>
  );
};

/** Legacy counter card (kept for old screens; new code uses NcmKpi). */
export const SummaryCard = ({ label, value, icon, tone, onClick, hint }) => (
  <div
    className={clsx(styles.card, onClick && styles.cardClickable)}
    onClick={onClick}
    title={hint}
  >
    <span className={styles.cardLabel}>
      {icon && <Icon icon={icon} width={14} />}
      {label}
    </span>
    <span className={clsx(styles.cardValue, tone && styles[tone])}>
      {value ?? '—'}
    </span>
  </div>
);

/**
 * Footer status item (§2.7): "<value> <label>", 12px. `tone` only for problem counts
 * ('critical'|'high'|'medium' or legacy 'bad'|'warn'|'ok'). onClick/href → dotted underline (filter).
 */
export const FooterStat = ({ label, value, tone, hint, onClick, href }) => {
  const toneCls = tone ? styles[`tone_${tone}`] || styles[tone] : undefined;
  const inner = (
    <>
      <strong className={toneCls}>{value ?? '—'}</strong> {label}
    </>
  );
  if (href)
    return (
      <Link
        href={href}
        className={clsx(
          styles.footerStat,
          styles.footerStatClickable,
          styles.footerStatFilter
        )}
        title={hint}
        style={{ color: 'inherit' }}
      >
        {inner}
      </Link>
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

/* ── Empty / error (§2.16) ─────────────────────────────────────────────────── */

const EMPTY_DEFAULTS = {
  'first-use': { icon: 'lucide:sparkles', title: 'Nothing here yet' },
  'no-results': { icon: 'lucide:search-x', title: 'No matches' },
  'all-clear': { icon: 'lucide:circle-check', title: 'All clear' },
  blocked: { icon: 'lucide:lock', title: 'Not available' },
  'no-permission': {
    icon: 'lucide:shield-off',
    title: 'Requires NCM operator role',
  },
  error: { icon: 'lucide:circle-x', title: "Couldn't load" },
};

/**
 * <NcmEmpty kind="no-results" title="No devices match 3 filters" text="…"
 *           action={{ label: 'Clear filters', onClick }} compact />
 * kinds: first-use | no-results | all-clear | blocked | no-permission. action: { label, onClick | href, icon }
 */
export const NcmEmpty = ({
  kind = 'first-use',
  icon,
  title,
  text,
  action,
  compact,
  children,
}) => {
  const d = EMPTY_DEFAULTS[kind] || EMPTY_DEFAULTS['first-use'];
  return (
    <div
      className={clsx(styles.empty, compact && styles.emptyCompact)}
      role="status"
    >
      <Icon
        icon={icon || d.icon}
        width={compact ? 28 : 40}
        className={styles.emptyIcon}
      />
      <h3 className={styles.emptyTitle}>{title || d.title}</h3>
      {text && <p className={styles.emptyText}>{text}</p>}
      {children}
      {action &&
        (action.href ? (
          <Link
            href={action.href}
            className={clsx(styles.toolBtn, styles.toolBtnPrimary)}
          >
            {action.icon && <Icon icon={action.icon} width={14} />}
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnPrimary)}
            onClick={action.onClick}
          >
            {action.icon && <Icon icon={action.icon} width={14} />}
            {action.label}
          </button>
        ))}
    </div>
  );
};

/**
 * Persistent error banner: <NcmErrorBanner title="Couldn't load compliance summary" error={err} onRetry={reload} />
 * `error`: any API error (raw shown under "View details"); `fix`: one-line next step.
 */
export const NcmErrorBanner = ({
  title,
  error,
  fix,
  onRetry,
  onDismiss,
  children,
}) => {
  const [open, setOpen] = useState(false);
  let raw = null;
  if (error) {
    if (typeof error === 'string') raw = error;
    else {
      try {
        raw = JSON.stringify(
          error.detail ?? error.response?.data ?? error.message ?? error,
          null,
          2
        );
      } catch {
        raw = String(error);
      }
    }
  }
  return (
    <div className={styles.errorBanner} role="alert">
      <Icon icon="lucide:circle-x" width={16} />
      <div className={styles.errorBannerMain}>
        <div className={styles.errorBannerText}>
          <strong>{title || 'Something went wrong'}</strong>
          {error &&
          typeof error !== 'string' &&
          (error.detail || error.message) &&
          typeof (error.detail || error.message) === 'string'
            ? ` · ${error.detail || error.message}`
            : typeof error === 'string'
              ? ` · ${error}`
              : ''}
        </div>
        {fix && <div className={styles.errorBannerFix}>{fix}</div>}
        {children}
        {open && raw && <pre className={styles.errorRaw}>{raw}</pre>}
      </div>
      <div className={styles.errorBannerActions}>
        {raw && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? 'Hide details' : 'View details'}
          </button>
        )}
        {onRetry && (
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnSm)}
            onClick={() => onRetry()}
          >
            <Icon icon="lucide:rotate-cw" width={13} /> Retry
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className={clsx(styles.iconBtn, styles.iconBtnSm)}
            aria-label="Dismiss"
            onClick={onDismiss}
          >
            <Icon icon="lucide:x" width={14} />
          </button>
        )}
      </div>
    </div>
  );
};

/** Inline ⚠ marker for state that changed / needs attention; `title` says exactly what happened. */
export const ChangeWarn = ({ title, children }) => (
  <span className={styles.changeWarn} title={title}>
    <Icon icon="lucide:triangle-alert" width={13} />
    {children}
  </span>
);

/* ── Form controls (legacy API kept) ───────────────────────────────────────── */

/** Debounced search box. `inputRef` lets the toolbar focus it on "/". */
export const SearchBox = ({
  value,
  onChange,
  placeholder = 'Search…',
  delay = 350,
  inputRef,
  ariaLabel,
}) => {
  const [text, setText] = useState(value || '');
  const first = useRef(true);
  useEffect(() => {
    setText(value || '');
  }, [value]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const t = setTimeout(() => onChange(text.trim()), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className={styles.searchBox}>
      <Icon icon="lucide:search" width={15} className={styles.searchIcon} />
      <input
        ref={inputRef}
        className={styles.input}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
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
  isMulti = false,
}) => (
  <div className={styles.filterItem}>
    <SelectComponent
      compact
      options={options}
      value={value}
      isMulti={isMulti}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      menuPortalTarget={typeof document !== 'undefined' ? document.body : null}
    />
  </div>
);

/** Form row: label above, help text under (never hover-only), `error` message (§2.13). */
export const FormRow = ({ label, required, hint, error, full, children }) => (
  <div className={clsx(styles.formRow, full && styles.formRowFull)}>
    {label && (
      <label className={clsx(styles.label, required && styles.required)}>
        {label}
      </label>
    )}
    {children}
    {error && (
      <span className={styles.fieldError}>
        <Icon icon="lucide:circle-x" width={12} />
        {error}
      </span>
    )}
    {hint && <span className={styles.hint}>{hint}</span>}
  </div>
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
  const ic = (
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
        {ic}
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
      {ic}
    </button>
  );
};

/**
 * Toolbar/footer button in NCM geometry (32px). variant: 'default'|'primary'|'danger'; small → 24px.
 * <NcmButton icon="lucide:archive" variant="primary" onClick={…}>Back Up Now</NcmButton>
 */
export const NcmButton = ({
  icon,
  children,
  variant = 'default',
  small,
  active,
  disabled,
  busy,
  title,
  href,
  onClick,
  type = 'button',
  autoFocus,
}) => {
  const cls = clsx(
    styles.toolBtn,
    !children && styles.toolBtnIcon,
    variant === 'primary' && styles.toolBtnPrimary,
    variant === 'danger' && styles.toolBtnDanger,
    small && styles.toolBtnSm,
    active && styles.toolBtnActive
  );
  const inner = (
    <>
      {(busy || icon) && (
        <Icon
          icon={busy ? 'lucide:loader-2' : icon}
          width={14}
          className={busy ? 'spin' : undefined}
        />
      )}
      {children}
    </>
  );
  if (href && !disabled)
    return (
      <Link href={href} className={cls} title={title}>
        {inner}
      </Link>
    );
  return (
    <button
      type={type}
      className={cls}
      title={title}
      aria-label={!children ? title : undefined}
      disabled={disabled || busy}
      onClick={onClick}
      // eslint-disable-next-line jsx-a11y/no-autofocus
      autoFocus={autoFocus}
    >
      {inner}
    </button>
  );
};

export { NCM_STATUS };
