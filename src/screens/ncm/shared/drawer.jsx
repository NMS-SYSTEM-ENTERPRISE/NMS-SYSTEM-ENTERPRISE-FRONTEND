'use client';

/**
 * Non-modal right drawer (spec §2.3).
 * Widths: md 480px · wide 720px (max 60vw), resizable from the left edge (min 400),
 * `expandable` adds an Expand-to-full-viewport button. Esc closes. Scrim only below 1280px
 * (or `modal`). The caller keeps the open state in the URL (?device= / ?job= / ?check= / ?compare=)
 * so browser Back closes it — use useUrlState for that.
 */
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { bpAtLeast, useNcmLayout } from './hooks';
import styles from './ncm.module.css';

/**
 * <NcmDrawer open onClose title="core-sw-12" titleMono subtitle="10.1.1.12" status={<StatusBadge …/>}
 *   size="md|wide" expandable tabs={<PageTabs …/>} footer={<>…</>} headerActions={…}
 *   flush ariaLabel="Device quick view">body</NcmDrawer>
 */
export const NcmDrawer = ({
  open,
  onClose,
  title,
  titleMono,
  subtitle,
  status,
  icon,
  size = 'md',
  expandable,
  resizable = true,
  modal,
  tabs,
  headerActions,
  footer,
  flush,
  ariaLabel,
  children,
}) => {
  const { bp } = useNcmLayout();
  const [width, setWidth] = useState(null);
  const [full, setFull] = useState(false);
  const ref = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    if (!open) {
      setFull(false);
      return undefined;
    }
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // a modal/menu on top handles its own Escape
      // (components/ui Modal locks body scroll while open)
      if (
        document.querySelector(
          '[role="menu"], [role="dialog"][aria-modal="true"]'
        ) ||
        document.body.style.overflow === 'hidden'
      )
        return;
      onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const move = (e) => {
      if (!drag.current) return;
      const w = Math.max(
        400,
        Math.min(window.innerWidth * 0.9, window.innerWidth - e.clientX)
      );
      setWidth(w);
    };
    const up = () => {
      drag.current = null;
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
  }, [open]);

  if (!open) return null;
  const scrim = modal || !bpAtLeast('m', bp);
  return (
    <>
      {scrim && (
        <div className={styles.drawerScrim} onClick={onClose} aria-hidden />
      )}
      <aside
        ref={ref}
        className={clsx(
          styles.drawer,
          size === 'wide' && styles.drawerWide,
          full && styles.drawerFull
        )}
        style={width && !full ? { width, maxWidth: '90vw' } : undefined}
        role="complementary"
        aria-label={
          ariaLabel || (typeof title === 'string' ? title : 'Details')
        }
      >
        {resizable && !full && (
          <div
            className={styles.drawerResize}
            onMouseDown={(e) => {
              drag.current = { x: e.clientX };
              document.body.style.userSelect = 'none';
            }}
            title="Drag to resize"
            aria-hidden
          />
        )}
        <header className={styles.drawerHeader}>
          {icon && <Icon icon={icon} width={18} />}
          <div className={styles.drawerTitle}>
            <div className={styles.drawerTitleMain}>
              <span
                className={clsx(
                  styles.drawerTitleText,
                  titleMono && styles.mono
                )}
                style={titleMono ? { fontSize: 15 } : undefined}
                title={typeof title === 'string' ? title : undefined}
              >
                {title}
              </span>
              {status}
            </div>
            {subtitle && <div className={styles.drawerSub}>{subtitle}</div>}
          </div>
          <div className={styles.drawerHeaderActions}>
            {headerActions}
            {expandable && (
              <button
                type="button"
                className={clsx(styles.iconBtn, styles.iconBtnSm)}
                title={full ? 'Exit full screen' : 'Expand'}
                aria-label={full ? 'Exit full screen' : 'Expand'}
                onClick={() => setFull((f) => !f)}
              >
                <Icon
                  icon={full ? 'lucide:minimize-2' : 'lucide:maximize-2'}
                  width={15}
                />
              </button>
            )}
            <button
              type="button"
              className={clsx(styles.iconBtn, styles.iconBtnSm)}
              title="Close (Esc)"
              aria-label="Close"
              onClick={onClose}
            >
              <Icon icon="lucide:x" width={16} />
            </button>
          </div>
        </header>
        {tabs && <div className={styles.drawerTabs}>{tabs}</div>}
        <div
          className={clsx(styles.drawerBody, flush && styles.drawerBodyFlush)}
        >
          {children}
        </div>
        {footer && <footer className={styles.drawerFooter}>{footer}</footer>}
      </aside>
    </>
  );
};

/** Status strip inside drawers/device header: cells [{ label, value }]. */
export const StatusStrip = ({ cells = [] }) => (
  <div className={styles.statusStrip}>
    {cells.filter(Boolean).map((c) => (
      <div key={c.label} className={styles.statusStripCell}>
        <span className={styles.statusStripLabel}>{c.label}</span>
        <span>{c.value ?? '—'}</span>
      </div>
    ))}
  </div>
);
