'use client';

import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NotAdmin } from './admin';
import {
  NcmLayoutContext,
  bpAtLeast,
  breakpointOf,
  useLocalStorage,
} from './hooks';
import { RunningBackup } from './jobs';
import { getActiveNavPath, NCM_NAV } from './nav';
import { NcmCommandPalette } from './palette';
import { formatCount } from './ncm-utils';
import styles from './ncm.module.css';
import { CountBadge, GlossaryPopover } from './primitives';

// Last measured width, so switching NCM pages doesn't flash the wrong layout first.
let lastWidth = null;

/**
 * The frame of every NCM screen, also of the pages in Settings > NCM Settings (they have the
 * settings menu and its line for users who are not administrators): side menu, header, tabs, filters, body (the only part that
 * scrolls) and footer.
 *   adminNote: line shown to users who are not administrators ("Only administrators can …")
 *   footer: { status, actions } — actions (Refresh, …) sit in the bottom-right corner
 */
export const NcmPage = ({
  title,
  icon,
  description,
  actions,
  adminNote,
  tabs,
  subheader,
  footer,
  children,
}) => {
  const pathname = usePathname();
  const shellRef = useRef(null);
  const [width, setWidth] = useState(lastWidth ?? 1600);
  const [navPref, setNavPref] = useLocalStorage('ncm.nav', null);

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return undefined;
    if (el.getBoundingClientRect) {
      const w = el.getBoundingClientRect().width;
      if (w) {
        lastWidth = w;
        setWidth(w);
      }
    }
    if (typeof ResizeObserver === 'undefined') return undefined;
    const resizeObserver = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      if (!w) return;
      lastWidth = w;
      setWidth(w);
    });
    resizeObserver.observe(el);
    return () => resizeObserver.disconnect();
  }, []);

  const bp = breakpointOf(width);
  const navCollapsed =
    navPref === 'collapsed' || (navPref !== 'expanded' && !bpAtLeast('m', bp));
  const layoutContext = useMemo(() => ({ bp }), [bp]);
  const active = getActiveNavPath(pathname);
  const isInSettings = pathname.startsWith('/settings/');

  return (
    <NcmLayoutContext.Provider value={layoutContext}>
      <div
        ref={shellRef}
        className={clsx(styles.shell, navCollapsed && styles.shellCompact, isInSettings && styles.shellInSettings)}
        data-density="compact"
        data-bp={bp}
      >
        {!isInSettings && (
          <nav className={styles.sideNav} aria-label="Network Config (NCM)">
            <div className={styles.sideNavTitle} title="Network Config (NCM)">
              <Icon icon="lucide:file-cog" width={16} />
              <span>Network Config (NCM)</span>
            </div>
            {NCM_NAV.map((section, i) => (
              <div key={section.group || i} className={styles.sideNavGroup}>
                {section.group && (
                  <div className={styles.sideNavGroupLabel}>
                    {section.group}
                  </div>
                )}
                {section.items.map((tab) => {
                  const isActive = active === tab.path;
                  return (
                    <Link
                      key={tab.path}
                      href={tab.path}
                      title={tab.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={clsx(
                        styles.sideNavItem,
                        isActive && styles.sideNavItemActive
                      )}
                    >
                      <Icon icon={tab.icon} width={16} />
                      <span>{tab.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
            <div className={styles.sideNavFooter}>
              <button
                type="button"
                className={styles.navToggle}
                title={navCollapsed ? 'Expand menu' : 'Collapse menu'}
                aria-label={navCollapsed ? 'Expand menu' : 'Collapse menu'}
                onClick={() =>
                  setNavPref(navCollapsed ? 'expanded' : 'collapsed')
                }
              >
                <Icon
                  icon={
                    navCollapsed
                      ? 'lucide:panel-left-open'
                      : 'lucide:panel-left-close'
                  }
                  width={16}
                />
              </button>
            </div>
          </nav>
        )}
        <div className={styles.page}>
          <header className={styles.pageHeader}>
            <div
              className={styles.pageHeading}
              style={{ alignItems: 'center' }}
            >
              <h2 className={styles.pageTitle}>
                {icon && <Icon icon={icon} width={20} />}
                <span className={styles.pageTitleText}>{title}</span>
              </h2>
              {description && (
                <span className={styles.pageSubtitle} title={description}>
                  {description}
                </span>
              )}
            </div>
            <div className={styles.headerRight}>
              <GlossaryPopover />
              {actions && (
                <div className={styles.headerActions}>{actions}</div>
              )}
            </div>
          </header>
          {adminNote && !isInSettings && (
            <NotAdmin>
              <p className={styles.adminNote}>{adminNote}</p>
            </NotAdmin>
          )}
          {tabs && <div className={styles.tabsRow}>{tabs}</div>}
          {subheader && (
            <div className={styles.pageSubheader}>{subheader}</div>
          )}
          <div className={styles.pageBody}>{children}</div>
          {footer && (
            <footer className={styles.pageFooter}>
              <div className={styles.pageFooterStatus}>{footer.status}</div>
              <div className={styles.pageFooterRight}>
                {active !== '/ncm/backups' && <RunningBackup />}
              </div>
              {/* Refresh / run buttons sit in the bottom-right corner */}
              {footer.actions && (
                <div className={styles.pageFooterActions}>
                  {footer.actions}
                </div>
              )}
            </footer>
          )}
        </div>
        {!isInSettings && <NcmCommandPalette />}
      </div>
    </NcmLayoutContext.Provider>
  );
};

/* ── Tabs ─────────────────────────────────── */

/**
 * <PageTabs tabs={[{ key, label, icon?, hint?, count?, tone?, href? }]} value onChange />
 * Tabs with `href` render as links (e.g. a tab that is its own route).
 */
export const PageTabs = ({ tabs, value, onChange }) => {
  return (
    <div className={styles.subTabs} role="tablist">
      {tabs.map((t) => {
        const on = value === t.key;
        const inner = (
          <>
            {t.icon && <Icon icon={t.icon} width={14} />}
            {t.label}
            {t.count != null &&
              (t.tone ? (
                <CountBadge n={t.count} tone={t.tone} />
              ) : (
                <span className={styles.subTabCount}>{formatCount(t.count)}</span>
              ))}
          </>
        );
        if (t.href)
          return (
            <Link
              key={t.key}
              href={t.href}
              role="tab"
              aria-selected={on}
              title={t.hint}
              className={clsx(styles.subTab, on && styles.subTabActive)}
            >
              {inner}
            </Link>
          );
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={on}
            title={t.hint}
            className={clsx(styles.subTab, on && styles.subTabActive)}
            onClick={() => onChange(t.key)}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
};

/* ── Quick-filter chips ─────────────────────────────────────────────── */

/* ── Column chooser (shared state with DataTable via localStorage) ─────────── */

/* ── Facet rail ─────────────────────────────────────────────────────── */
