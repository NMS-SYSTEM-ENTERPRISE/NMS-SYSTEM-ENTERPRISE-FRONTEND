'use client';

/**
 * NCM page frame (spec §2.2, §2.10, §3.1): side nav, header, tabs, toolbar / bulk bar,
 * applied filters, body (only scroll region), footer (status + job tracker).
 */
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NcmLayoutContext,
  bpAtLeast,
  breakpointOf,
  useHotkeys,
  useLocalStorage,
  useNcmLayout,
  useTick,
  useUrlParams,
} from './hooks';
import { NcmJobTracker, useNcmJobs } from './jobs';
import { activeNavPath, NCM_NAV } from './nav';
import { NcmCommandPalette } from './palette';
import { DeviceQuickView, QuickViewContext } from './links';
import { countText, formatClock, timeAgo } from './ncm-utils';
import styles from './ncm.module.css';
import {
  CountBadge,
  GlossaryPopover,
  NcmMenu,
  NcmPopover,
  SearchBox,
} from './primitives';

export { NCM_NAV, NCM_TABS, activeNavPath } from './nav';

// Last measured width, so switching NCM pages doesn't flash the wrong layout first.
let lastWidth = null;

/**
 * NcmPage — the frame every NCM screen uses.
 *
 * <NcmPage
 *   title="Devices" icon="lucide:server" subtitle="One line (full text on hover)"
 *   backLink={{ href: '/ncm/devices', label: 'Devices' }}        // full pages only
 *   actions={<NcmButton variant="primary">Back Up Now</NcmButton>} // ≤1 primary + ≤2 secondary
 *   headerMenu={[{ label, icon, onClick, danger }, 'divider', …]}  // "More ▾"
 *   helpTerms={['Drift','Baseline']}                               // "?" popover (help={false} hides)
 *   tabs={<PageTabs …/>} tabsEnd={…}
 *   toolbar={<NcmToolbar …/>} bulkBar={selected.length ? <NcmBulkBar …/> : null}
 *   appliedFilters={<AppliedFilters …/>}
 *   footer={{ status: <><FooterStat…/></>, updatedAt }}            // no actions in footers
 *   flush                                                          // body without padding
 *   deviceQuickView                                                // ?device=ID opens the 480px quick view;
 *                                                                  // DeviceLink in DataTables opens it (string = param name)
 *   quickViewActions={(device) => <NcmButton…/>}                  // extra quick-view footer verbs
 *   paletteActions={[{ id, label, icon, onSelect }]}               // Ctrl+K "Actions" (must open the normal confirm)
 * >body</NcmPage>
 * Legacy props still work: description (= subtitle), subheader (free row), footer.actions.
 */
export const NcmPage = ({
  title,
  icon,
  description,
  subtitle,
  backLink,
  actions,
  headerMenu,
  help = true,
  helpTerms,
  tabs,
  tabsEnd,
  subheader,
  toolbar,
  bulkBar,
  appliedFilters,
  footer,
  flush,
  bodyClassName,
  bodyRef,
  onRetryBulkBackup,
  deviceQuickView,
  quickViewActions,
  paletteActions,
  children,
}) => {
  const pathname = usePathname();
  const shellRef = useRef(null);
  const [width, setWidth] = useState(lastWidth ?? 1600);
  const [density, setDensity] = useLocalStorage('ncm.density', 'compact');
  const [navPref, setNavPref] = useLocalStorage('ncm.nav', null);
  const feJobs = useNcmJobs();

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
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      if (!w) return;
      lastWidth = w;
      setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bp = breakpointOf(width);
  const navCollapsed =
    navPref === 'collapsed' || (navPref !== 'expanded' && !bpAtLeast('m', bp));
  const ctx = useMemo(
    () => ({ bp, width, density: density || 'compact', setDensity }),
    [bp, width, density, setDensity]
  );
  const active = activeNavPath(pathname);
  const sub = subtitle ?? description;
  const showFooter = !!footer || feJobs.length > 0;
  const qvParam = deviceQuickView
    ? typeof deviceQuickView === 'string'
      ? deviceQuickView
      : 'device'
    : null;
  const qvCtx = useMemo(() => (qvParam ? { param: qvParam } : null), [qvParam]);

  return (
    <NcmLayoutContext.Provider value={ctx}>
      <QuickViewContext.Provider value={qvCtx}>
        <div
          ref={shellRef}
          className={clsx(styles.shell, navCollapsed && styles.shellCompact)}
          data-density={density || 'compact'}
          data-bp={bp}
        >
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
          <div className={styles.page}>
            <header className={styles.pageHeader}>
              <div
                className={styles.pageHeading}
                style={{ alignItems: 'center' }}
              >
                {backLink && (
                  <Link href={backLink.href} className={styles.backLink}>
                    <Icon icon="lucide:arrow-left" width={14} />
                    {backLink.label}
                  </Link>
                )}
                <h2 className={styles.pageTitle}>
                  {icon && <Icon icon={icon} width={20} />}
                  <span className={styles.pageTitleText}>{title}</span>
                </h2>
                {sub && (
                  <span
                    className={styles.pageSubtitle}
                    title={typeof sub === 'string' ? sub : undefined}
                  >
                    {sub}
                  </span>
                )}
              </div>
              <div className={styles.headerRight}>
                {help && <GlossaryPopover terms={helpTerms} />}
                {actions && (
                  <div className={styles.headerActions}>{actions}</div>
                )}
                {headerMenu?.length > 0 && (
                  <NcmMenu items={headerMenu} label="More" small={false} />
                )}
              </div>
            </header>
            {tabs && (
              <div className={styles.tabsRow}>
                {tabs}
                {tabsEnd && <div className={styles.tabsRowEnd}>{tabsEnd}</div>}
              </div>
            )}
            {subheader && (
              <div className={styles.pageSubheader}>{subheader}</div>
            )}
            {bulkBar || toolbar || null}
            {appliedFilters}
            <div
              ref={bodyRef}
              className={clsx(
                styles.pageBody,
                flush && styles.pageBodyFlush,
                bodyClassName
              )}
            >
              {children}
            </div>
            {showFooter && (
              <footer className={styles.pageFooter}>
                <div className={styles.pageFooterStatus}>{footer?.status}</div>
                <div className={styles.pageFooterRight}>
                  <NcmJobTracker onRetryBulkBackup={onRetryBulkBackup} />
                  {footer?.note && (
                    <span className={styles.footerNote}>{footer.note}</span>
                  )}
                  {bp === 'xs' && (
                    <span className={styles.footerNote}>Best on 1280 px+</span>
                  )}
                  {footer?.updatedAt && (
                    <span
                      className={styles.updatedAge}
                      title={new Date(footer.updatedAt).toString()}
                    >
                      Updated {formatClock(footer.updatedAt)}
                    </span>
                  )}
                </div>
                {/* Refresh / run buttons sit in the bottom-right corner */}
                {footer?.actions && (
                  <div className={styles.pageFooterActions}>
                    {footer.actions}
                  </div>
                )}
              </footer>
            )}
          </div>
          {qvParam && (
            <DeviceQuickView param={qvParam} actions={quickViewActions} />
          )}
          <NcmCommandPalette actions={paletteActions} />
        </div>
      </QuickViewContext.Provider>
    </NcmLayoutContext.Provider>
  );
};

/* ── Tabs (§2.2: 40px, counts, URL-driven) ─────────────────────────────────── */

/**
 * <PageTabs tabs={[{ key, label, icon?, hint?, count?, tone?, href? }]} value onChange />
 * URL mode: <PageTabs tabs param="tab" defaultKey="overview" /> reads/writes ?tab= itself.
 * Tabs with `href` render as links (e.g. a tab that is its own route).
 */
export const PageTabs = ({ tabs, value, onChange, param, defaultKey }) => {
  const [params, setParams] = useUrlParams();
  const current = param ? params[param] || defaultKey || tabs[0]?.key : value;
  const select = (k) => {
    if (onChange) onChange(k);
    else if (param)
      setParams(
        { [param]: k === (defaultKey || tabs[0]?.key) ? null : k },
        { push: true }
      );
  };
  return (
    <div className={styles.subTabs} role="tablist">
      {tabs.map((t) => {
        const on = current === t.key;
        const inner = (
          <>
            {t.icon && <Icon icon={t.icon} width={14} />}
            {t.label}
            {t.count != null &&
              (t.tone ? (
                <CountBadge n={t.count} tone={t.tone} />
              ) : (
                <span className={styles.subTabCount}>{countText(t.count)}</span>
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
            onClick={() => select(t.key)}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
};

/* ── Quick-filter chips (§2.6) ─────────────────────────────────────────────── */

/**
 * <FilterChips chips={[{ key, label, count, tone, active, hint }]} onToggle={(key) => …} />
 * Selected: cyan border + ✓. Zero counts muted but clickable. Count in tone only when a problem.
 */
export const FilterChips = ({ chips = [], onToggle }) => (
  <div className={styles.chipRow} role="group">
    {chips.filter(Boolean).map((c) => (
      <button
        key={c.key}
        type="button"
        aria-pressed={!!c.active}
        title={c.hint}
        className={clsx(
          styles.chip,
          styles.chipV2,
          c.active && styles.chipActive,
          c.count === 0 && styles.chipZero
        )}
        onClick={() => (c.onClick ? c.onClick() : onToggle?.(c.key))}
      >
        {c.label}
        {c.count != null && (
          <>
            {' · '}
            <span
              className={clsx(
                styles.chipCount,
                c.count > 0 && c.tone && styles[`tone_${c.tone}`]
              )}
            >
              {countText(c.count)}
            </span>
          </>
        )}
      </button>
    ))}
  </div>
);

/* ── Column chooser (shared state with DataTable via localStorage) ─────────── */

/** Is a column visible? P1 always; P2 hidden below L (1440); P3 opt-in. `prefs[key]` overrides P2/P3. */
export const columnVisible = (col, bp, prefs = {}) => {
  const p = col.priority || 1;
  if (p === 1 || col.sticky) return true;
  if (prefs && prefs[col.key] != null) return !!prefs[col.key];
  if (p === 2) return bpAtLeast('l', bp);
  return false;
};

/** Eye button listing P2/P3 columns of table `tableId`. */
export const ColumnChooser = ({ tableId, columns = [] }) => {
  const { bp } = useNcmLayout();
  const [prefs, setPrefs] = useLocalStorage(`ncm.cols.${tableId}`, {});
  const optional = columns.filter((c) => (c.priority || 1) > 1 && !c.sticky);
  if (!optional.length) return null;
  return (
    <NcmPopover icon="lucide:eye" title="Columns">
      <div className={styles.popTitle}>Columns</div>
      <div className={styles.colChooser}>
        {optional.map((c) => (
          <label key={c.key}>
            <input
              type="checkbox"
              className={styles.tblCheckbox}
              checked={columnVisible(c, bp, prefs || {})}
              onChange={(e) =>
                setPrefs((p) => ({ ...(p || {}), [c.key]: e.target.checked }))
              }
            />
            {c.title ?? c.label ?? c.key}
          </label>
        ))}
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => setPrefs({})}
        >
          Reset to default
        </button>
      </div>
    </NcmPopover>
  );
};

/** Density toggle (compact 32px ↔ comfortable 40px rows), per user, all NCM. */
export const DensityToggle = () => {
  const { density, setDensity } = useNcmLayout();
  const comfy = density === 'comfortable';
  return (
    <button
      type="button"
      className={clsx(styles.toolBtn, styles.toolBtnIcon)}
      title={comfy ? 'Compact rows' : 'Comfortable rows'}
      aria-label={comfy ? 'Compact rows' : 'Comfortable rows'}
      onClick={() => setDensity(comfy ? 'compact' : 'comfortable')}
    >
      <Icon icon={comfy ? 'lucide:rows-4' : 'lucide:rows-3'} width={15} />
    </button>
  );
};

/** "↻ Updated 12 s ago" (re-renders every 15 s). */
export const RefreshButton = ({ onRefresh, updatedAt, refreshing }) => {
  useTick(15000);
  return (
    <span className={styles.toolbarGroup}>
      <button
        type="button"
        className={clsx(styles.toolBtn, styles.toolBtnIcon)}
        title="Refresh"
        aria-label="Refresh"
        onClick={() => onRefresh?.(true)}
        disabled={refreshing}
      >
        <Icon
          icon="lucide:rotate-cw"
          width={15}
          className={refreshing ? 'spin' : undefined}
        />
      </button>
      {updatedAt && (
        <span
          className={styles.updatedAge}
          title={new Date(updatedAt).toString()}
        >
          Updated {timeAgo(updatedAt)}
        </span>
      )}
    </span>
  );
};

/**
 * Toolbar (§2.2, 48px, fixed order):
 * <NcmToolbar
 *   search={{ value, onChange, placeholder }}            // "/" focuses it
 *   chips={<FilterChips …/>} filters={<button>+ Filter</button>} timeScope={…}
 *   tableId="ncm-devices" columns={columns}               // column chooser (eye)
 *   density                                               // density toggle (default true)
 *   exportItems={[{ label: 'CSV (filtered)', onClick }]}  // Export ▾
 *   onRefresh={reload} updatedAt={updatedAt} refreshing={refreshing}
 *   end={…extra right-side nodes} />
 * Below 1280px density/export collapse into "⋯".
 */
export const NcmToolbar = ({
  search,
  chips,
  filters,
  timeScope,
  tableId,
  columns,
  density = true,
  exportItems,
  onRefresh,
  updatedAt,
  refreshing,
  end,
  children,
}) => {
  const { bp, density: d, setDensity } = useNcmLayout();
  const searchRef = useRef(null);
  useHotkeys(
    {
      '/': (e) => {
        if (!searchRef.current) return;
        e.preventDefault();
        searchRef.current.focus();
      },
    },
    []
  );
  const narrow = !bpAtLeast('m', bp);
  const overflow = narrow
    ? [
        density && {
          label: d === 'comfortable' ? 'Compact rows' : 'Comfortable rows',
          icon: 'lucide:rows-3',
          onClick: () =>
            setDensity(d === 'comfortable' ? 'compact' : 'comfortable'),
        },
        ...(exportItems || []).map((x) => ({
          ...x,
          label: `Export ${x.label}`,
          icon: 'lucide:download',
        })),
      ].filter(Boolean)
    : [];
  return (
    <div className={styles.toolbar} role="toolbar">
      {search && (
        <div className={styles.toolbarSearch}>
          <SearchBox
            value={search.value}
            onChange={search.onChange}
            placeholder={search.placeholder || 'Search…  ( / )'}
            inputRef={searchRef}
            delay={search.delay ?? 300}
          />
        </div>
      )}
      {chips}
      {filters}
      {timeScope}
      {children}
      <span className={styles.toolbarSpacer} />
      {end}
      {tableId && columns && (
        <ColumnChooser tableId={tableId} columns={columns} />
      )}
      {!narrow && density && <DensityToggle />}
      {!narrow && exportItems?.length > 0 && (
        <NcmMenu
          label={
            <>
              <Icon icon="lucide:download" width={14} /> Export
            </>
          }
          title="Export"
          small={false}
          items={exportItems.map((x) => ({ icon: 'lucide:file-down', ...x }))}
        />
      )}
      {narrow && overflow.length > 0 && (
        <NcmMenu
          items={overflow}
          icon="lucide:more-horizontal"
          title="More"
          small={false}
        />
      )}
      {onRefresh && (
        <RefreshButton
          onRefresh={onRefresh}
          updatedAt={updatedAt}
          refreshing={refreshing}
        />
      )}
    </div>
  );
};

/**
 * Applied filters row (only when non-chip filters are applied):
 * <AppliedFilters tokens={[{ key, label: 'Vendor: Aruba', onRemove }]} onClearAll={…} />
 */
export const AppliedFilters = ({ tokens = [], onClearAll }) => {
  const list = tokens.filter(Boolean);
  if (!list.length) return null;
  return (
    <div className={styles.appliedRow} aria-label="Applied filters">
      {list.map((t) => (
        <span key={t.key} className={styles.filterToken}>
          {t.label}
          <button
            type="button"
            aria-label={`Remove ${t.label}`}
            onClick={t.onRemove}
          >
            <Icon icon="lucide:x" width={12} />
          </button>
        </span>
      ))}
      {onClearAll && (
        <button
          type="button"
          className={styles.linkButton}
          onClick={onClearAll}
        >
          Clear all
        </button>
      )}
    </div>
  );
};

/**
 * Bulk bar (§2.2) — replaces the toolbar while rows are selected.
 * <NcmBulkBar count={12} totalMatching={248} allMatching={false}
 *   onSelectAllMatching={…} onClear={…}
 *   actions={[{ label: 'Back Up Now', icon, onClick, hint, disabled }, 'divider',
 *             { label: 'Remove from NCM', danger: true, onClick }]} />
 * Verbs in canonical order (§2.9); destructive last after a divider.
 */
export const NcmBulkBar = ({
  count,
  totalMatching,
  allMatching,
  onSelectAllMatching,
  onClear,
  actions = [],
  children,
}) => (
  <div className={styles.bulkBar} role="toolbar" aria-label="Bulk actions">
    <span className={styles.bulkCount}>
      <Icon icon="lucide:square-check" width={15} />
      {allMatching ? `All ${totalMatching} selected` : `${count} selected`}
    </span>
    {!allMatching && onSelectAllMatching && totalMatching > count && (
      <button
        type="button"
        className={styles.linkButton}
        onClick={onSelectAllMatching}
      >
        Select all {totalMatching} matching
      </button>
    )}
    {onClear && (
      <button type="button" className={styles.linkButton} onClick={onClear}>
        Clear
      </button>
    )}
    <div className={styles.bulkActions}>
      {actions.filter(Boolean).map((a, i) =>
        a === 'divider' ? (
          <span key={`d${i}`} className={styles.bulkDivider} />
        ) : (
          <button
            key={a.label}
            type="button"
            className={clsx(styles.toolBtn, a.danger && styles.toolBtnDanger)}
            disabled={a.disabled}
            title={a.hint}
            onClick={a.onClick}
          >
            {a.icon && <Icon icon={a.icon} width={14} />}
            {a.label}
          </button>
        )
      )}
      {children}
    </div>
  </div>
);

/* ── Facet rail (§2.3) ─────────────────────────────────────────────────────── */

/**
 * <NcmFacetRail groups={[{ key: 'vendor', label: 'Vendor', values: [{ value, label, count, tone }] }]}
 *               value={{ vendor: ['Aruba'] }} onChange={(key, values) => …} />
 * Omit value/onChange to sync with the URL directly (?vendor=Aruba,Tejas).
 */
export const NcmFacetRail = ({
  groups = [],
  value,
  onChange,
  collapsed: initialCollapsed = [],
}) => {
  const [params, setParams] = useUrlParams();
  const [closed, setClosed] = useState(() => new Set(initialCollapsed));
  const sel = (key) =>
    value ? value[key] || [] : (params[key] || '').split(',').filter(Boolean);
  const set = (key, vals) => {
    if (onChange) onChange(key, vals);
    else setParams({ [key]: vals.length ? vals.join(',') : null });
  };
  return (
    <aside className={styles.rail} aria-label="Filters">
      {groups.filter(Boolean).map((g) => {
        const s = sel(g.key);
        const isClosed = closed.has(g.key);
        return (
          <div key={g.key} className={styles.railGroup}>
            <button
              type="button"
              className={styles.railGroupHead}
              aria-expanded={!isClosed}
              onClick={() =>
                setClosed((c) => {
                  const n = new Set(c);
                  if (n.has(g.key)) n.delete(g.key);
                  else n.add(g.key);
                  return n;
                })
              }
            >
              <span>
                {g.label}
                {s.length ? ` (${s.length})` : ''}
              </span>
              <Icon
                icon={isClosed ? 'lucide:chevron-right' : 'lucide:chevron-down'}
                width={14}
              />
            </button>
            {!isClosed &&
              (g.values || []).map((v) => {
                const on = s.includes(String(v.value));
                return (
                  <label
                    key={v.value}
                    className={styles.railValue}
                    title={v.hint}
                  >
                    <input
                      type="checkbox"
                      className={styles.tblCheckbox}
                      checked={on}
                      onChange={() =>
                        set(
                          g.key,
                          on
                            ? s.filter((x) => x !== String(v.value))
                            : [...s, String(v.value)]
                        )
                      }
                    />
                    <span
                      className={clsx(
                        styles.railValueLabel,
                        v.tone && v.count > 0 && styles[`tone_${v.tone}`]
                      )}
                    >
                      {v.label ?? v.value}
                    </span>
                    {v.count != null && (
                      <span className={styles.railCount}>{v.count}</span>
                    )}
                  </label>
                );
              })}
          </div>
        );
      })}
    </aside>
  );
};

/**
 * Rail + content layout. Open by default ≥1440px, behind a "Filters (n)" button below.
 * const [railOpen, setRailOpen] = useRailOpen();
 * <NcmWithRail open={railOpen} rail={<NcmFacetRail …/>}>{table}</NcmWithRail>
 * toolbar: <RailToggle open={railOpen} onToggle={() => setRailOpen(!railOpen)} count={n} />
 */
export const useRailOpen = () => {
  const { bp } = useNcmLayout();
  const [pref, setPref] = useState(null);
  return [pref ?? bpAtLeast('l', bp), setPref];
};
export const NcmWithRail = ({ open = true, rail, children }) => (
  <div className={clsx(styles.withRail, !open && styles.withRailClosed)}>
    {open && rail}
    <div className={styles.fill}>{children}</div>
  </div>
);
export const RailToggle = ({ open, onToggle, count = 0 }) => (
  <button
    type="button"
    className={clsx(styles.toolBtn, open && styles.toolBtnActive)}
    onClick={onToggle}
    aria-pressed={open}
  >
    <Icon icon="lucide:sliders-horizontal" width={14} />
    Filters{count ? ` (${count})` : ''}
  </button>
);
