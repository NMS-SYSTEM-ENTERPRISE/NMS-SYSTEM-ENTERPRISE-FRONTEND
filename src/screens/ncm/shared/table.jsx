'use client';

/**
 * DataTable (spec §2.4).
 * v2 mode is enabled by passing `id` (used for column prefs); without `id` the legacy
 * wrapper around components/ui/table is used unchanged (old screens keep working).
 */
import { Table } from '@/components/ui/table';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { columnVisible } from './frame';
import { GridContext } from './links';
import { useHotkeys, useLocalStorage, useNcmLayout } from './hooks';
import { formatDateTimeFull } from './ncm-utils';
import styles from './ncm.module.css';
import { IconButton, NcmEmpty, NcmErrorBanner, NcmMenu } from './primitives';

const CHECK_W = 36;
const EXPAND_W = 32;

const LegacyTable = ({ height = 'md', className, ...props }) => (
  <Table
    {...props}
    className={clsx(
      styles.scrollTable,
      styles[`scrollTable_${height}`],
      className
    )}
  />
);

const cmp = (a, b) => {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
};

/**
 * <DataTable id="ncm-devices"
 *   columns={[{ key, title, priority: 1|2|3, align, mono, num, time, wrap, width, sticky: 'left'|'right',
 *               sortable, sortValue: (row) => any, render: (row) => node, csv: (row) => value }]}
 *   data={rows} rowKey={(r) => r.id}
 *   onRowClick={(row) => openDrawer(row)} activeKey={openId}
 *   rowActions={(row) => ({ quick: [{ icon, label, onClick, href, disabled, hint }], menu: [NcmMenu items] })}
 *   expandable={(row) => <RowExpand/> | null}
 *   selectable selection={keys} onSelectionChange={setKeys}
 *   totalMatching={248} allMatching onSelectAllMatching={…}
 *   sort={{ key, dir }} onSort={setSort}              // server sort; or defaultSort for client sort
 *   loading stale error onRetry emptyState={<NcmEmpty kind="no-results" …/>}
 *   footerNote="Showing 300 of 300" truncated keyboard fill bare />
 */
export const DataTable = (props) => {
  if (!props.id) return <LegacyTable {...props} />;
  return <DataTableV2 {...props} />;
};

const DataTableV2 = ({
  id,
  columns = [],
  data = [],
  rowKey,
  keyExtractor,
  renderCell,
  onRowClick,
  activeKey,
  rowActions,
  expandable,
  selectable,
  selection,
  onSelectionChange,
  totalMatching,
  allMatching,
  onSelectAllMatching,
  sort: sortProp,
  onSort,
  defaultSort,
  loading,
  isLoading,
  stale,
  error,
  onRetry,
  emptyState,
  emptyMessage,
  emptyTitle,
  footerNote,
  truncated,
  keyboard = true,
  fill = true,
  bare,
  maxHeight,
  className,
  skeletonRows = 8,
}) => {
  const { bp } = useNcmLayout();
  const [prefs] = useLocalStorage(`ncm.cols.${id}`, {});
  const [clientSort, setClientSort] = useState(defaultSort || null);
  const [expanded, setExpanded] = useState(null);
  const [focus, setFocus] = useState(-1);
  const [scrolledX, setScrolledX] = useState(false);
  const wrapRef = useRef(null);
  const keyOf = rowKey || keyExtractor || ((r) => r.id);
  const isLoadingAll = (loading || isLoading) && !data.length;

  const cols = useMemo(
    () =>
      columns.filter(Boolean).filter((c) => columnVisible(c, bp, prefs || {})),
    [columns, bp, prefs]
  );
  const sort = onSort ? sortProp : clientSort;
  const rows = useMemo(() => {
    if (onSort || !clientSort?.key) return data;
    const col = columns.find((c) => c && c.key === clientSort.key);
    const val = col?.sortValue || ((r) => r[clientSort.key]);
    const out = [...data].sort((a, b) => cmp(val(a), val(b)));
    return clientSort.dir === 'desc' ? out.reverse() : out;
  }, [data, clientSort, onSort, columns]);

  const selected = useMemo(
    () => new Set((selection || []).map(String)),
    [selection]
  );
  const pageKeys = rows.map((r) => String(keyOf(r)));
  const allOnPage =
    selectable && pageKeys.length > 0 && pageKeys.every((k) => selected.has(k));
  const someOnPage = selectable && pageKeys.some((k) => selected.has(k));
  const setSel = (keys) => onSelectionChange?.(keys);
  const toggleRow = (k) => {
    const next = new Set(selected);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    // keep the caller's key type (number ids stay numbers)
    const orig = new Map(rows.map((r) => [String(keyOf(r)), keyOf(r)]));
    (selection || []).forEach((s) => orig.set(String(s), s));
    setSel([...next].map((x) => orig.get(x) ?? x));
  };
  const togglePage = () => {
    if (allOnPage)
      setSel((selection || []).filter((s) => !pageKeys.includes(String(s))));
    else {
      const have = new Set((selection || []).map(String));
      setSel([
        ...(selection || []),
        ...rows.map(keyOf).filter((k) => !have.has(String(k))),
      ]);
    }
  };

  const toggleSort = (col) => {
    if (!col.sortable && !col.sortValue) return;
    const next =
      sort?.key === col.key
        ? { key: col.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' }
        : { key: col.key, dir: 'asc' };
    if (onSort) onSort(next);
    else setClientSort(next);
  };

  useHotkeys(
    keyboard
      ? {
          j: () => setFocus((f) => Math.min(rows.length - 1, f + 1)),
          k: () => setFocus((f) => Math.max(0, f - 1)),
          Enter: () => focus >= 0 && rows[focus] && onRowClick?.(rows[focus]),
          x: () =>
            selectable &&
            focus >= 0 &&
            rows[focus] &&
            toggleRow(String(keyOf(rows[focus]))),
          Escape: () => {
            if (expanded != null) setExpanded(null);
            else if (selected.size) setSel([]);
          },
        }
      : {},
    [keyboard, rows, focus, selectable, selected, expanded, onRowClick]
  );
  useEffect(() => {
    if (focus < 0 || !wrapRef.current) return;
    const tr = wrapRef.current.querySelector(`tbody tr[data-idx="${focus}"]`);
    tr?.scrollIntoView?.({ block: 'nearest' });
  }, [focus]);

  const hasActions = !!rowActions;
  const firstLeft = (selectable ? CHECK_W : 0) + (expandable ? EXPAND_W : 0);
  const colCount =
    cols.length +
    (selectable ? 1 : 0) +
    (expandable ? 1 : 0) +
    (hasActions ? 1 : 0);

  const cellCls = (c, i) =>
    clsx(
      i === 0 && styles.firstData,
      (c.align === 'right' || c.num || c.time) && styles.alignRight,
      c.align === 'center' && styles.alignCenter,
      c.mono && styles.tdMono,
      c.num && styles.tdNum,
      c.time && styles.tdTime,
      c.wrap && styles.tdWrap,
      (i === 0 || c.sticky === 'left') && styles.stickyL,
      i === 0 && styles.stickyLEdge,
      c.sticky === 'right' && styles.stickyR,
      c.className
    );
  const cellStyle = (c, i) => ({
    ...(c.width ? { width: c.width, minWidth: c.width } : {}),
    ...(i === 0 || c.sticky === 'left' ? { left: firstLeft } : {}),
  });

  const renderValue = (row, c) => {
    if (c.render) return c.render(row);
    if (renderCell) return renderCell(row, c);
    const v = row[c.key];
    if (c.time && v)
      return <span title={formatDateTimeFull(v)}>{String(v)}</span>;
    return v ?? <span className={styles.muted}>—</span>;
  };

  const showBanner =
    selectable &&
    allOnPage &&
    onSelectAllMatching &&
    totalMatching > rows.length &&
    !allMatching;

  return (
    <div
      className={clsx(styles.fill, fill && styles.tblFill)}
      style={{ minHeight: 0 }}
    >
      {error && (
        <div style={{ marginBottom: 8 }}>
          <NcmErrorBanner
            title="Couldn't load this list"
            error={error}
            onRetry={onRetry}
          />
        </div>
      )}
      <div
        ref={wrapRef}
        className={clsx(
          styles.tblWrap,
          fill && styles.tblFill,
          bare && styles.tblBare,
          stale && styles.tblStale,
          scrolledX && styles.scrolledX,
          className
        )}
        style={maxHeight ? { maxHeight } : undefined}
        onScroll={(e) => {
          const x = e.currentTarget.scrollLeft > 0;
          if (x !== scrolledX) setScrolledX(x);
        }}
        data-table-id={id}
      >
        {(stale || ((loading || isLoading) && data.length > 0)) && (
          <div className={styles.tblProgress} aria-hidden />
        )}
        {showBanner && (
          <div className={styles.selectAllBanner}>
            All {rows.length} on this page are selected.
            <button
              type="button"
              className={styles.linkButton}
              onClick={onSelectAllMatching}
            >
              Select all {totalMatching} matching filters
            </button>
          </div>
        )}
        {selectable && allMatching && (
          <div className={styles.selectAllBanner}>
            All {totalMatching} matching rows are selected.
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => setSel([])}
            >
              Clear selection
            </button>
          </div>
        )}
        <table className={styles.tbl}>
          <thead>
            <tr>
              {selectable && (
                <th
                  className={clsx(styles.colCheck, styles.stickyL)}
                  style={{ left: 0 }}
                >
                  <input
                    type="checkbox"
                    className={styles.tblCheckbox}
                    aria-label="Select all rows on this page"
                    checked={!!allOnPage}
                    ref={(el) => {
                      if (el) el.indeterminate = !allOnPage && someOnPage;
                    }}
                    onChange={togglePage}
                  />
                </th>
              )}
              {expandable && (
                <th
                  className={clsx(styles.colExpand, styles.stickyL)}
                  style={{ left: selectable ? CHECK_W : 0 }}
                  aria-label="Expand"
                />
              )}
              {cols.map((c, i) => {
                const sortable = c.sortable || c.sortValue;
                const sorted = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    className={clsx(
                      cellCls(c, i),
                      sortable && styles.thSortable,
                      sorted && styles.thSorted
                    )}
                    style={cellStyle(c, i)}
                    aria-sort={
                      sorted
                        ? sort.dir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                    onClick={() => sortable && toggleSort(c)}
                    title={c.hint}
                  >
                    <span className={styles.thInner}>
                      {c.title ?? c.label}
                      {sorted && (
                        <Icon
                          icon={
                            sort.dir === 'asc'
                              ? 'lucide:arrow-up'
                              : 'lucide:arrow-down'
                          }
                          width={12}
                        />
                      )}
                    </span>
                  </th>
                );
              })}
              {hasActions && (
                <th
                  className={clsx(styles.colActions, styles.stickyR)}
                  aria-label="Actions"
                />
              )}
            </tr>
          </thead>
          <GridContext.Provider value>
            <tbody>
              {isLoadingAll &&
                Array.from({ length: skeletonRows }).map((_, i) => (
                  <tr key={`sk${i}`} className={styles.skelRow}>
                    {Array.from({ length: colCount }).map((__, j) => (
                      <td key={j}>
                        <span
                          className={clsx(styles.skeleton, styles.skelBar)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              {!isLoadingAll && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={colCount}
                    style={{
                      height: 'auto',
                      whiteSpace: 'normal',
                      maxWidth: 'none',
                    }}
                  >
                    {emptyState || (
                      <NcmEmpty
                        kind="no-results"
                        title={emptyTitle || 'Nothing to show'}
                        text={emptyMessage}
                        compact
                      />
                    )}
                  </td>
                </tr>
              )}
              {!isLoadingAll &&
                rows.map((row, idx) => {
                  const k = String(keyOf(row));
                  const isSel = selected.has(k) || (selectable && allMatching);
                  const exp =
                    expandable && expanded === k ? expandable(row) : null;
                  const canExpand = expandable
                    ? expandable(row) != null
                    : false;
                  const acts = hasActions ? rowActions(row) || {} : null;
                  return (
                    <Fragment key={k}>
                      <tr
                        data-idx={idx}
                        className={clsx(
                          onRowClick && styles.trClickable,
                          (isSel ||
                            (activeKey != null && String(activeKey) === k)) &&
                            styles.trSelected,
                          focus === idx && styles.trFocused
                        )}
                        onClick={(e) => {
                          if (
                            e.target.closest(
                              'a,button,input,label,[role="menu"]'
                            )
                          )
                            return;
                          setFocus(idx);
                          onRowClick?.(row);
                        }}
                      >
                        {selectable && (
                          <td
                            className={clsx(styles.colCheck, styles.stickyL)}
                            style={{ left: 0 }}
                          >
                            <input
                              type="checkbox"
                              className={styles.tblCheckbox}
                              aria-label="Select row"
                              checked={!!isSel}
                              disabled={allMatching}
                              onChange={() => toggleRow(k)}
                            />
                          </td>
                        )}
                        {expandable && (
                          <td
                            className={clsx(styles.colExpand, styles.stickyL)}
                            style={{ left: selectable ? CHECK_W : 0 }}
                          >
                            {canExpand && (
                              <button
                                type="button"
                                className={styles.expandBtn}
                                aria-expanded={expanded === k}
                                aria-label={
                                  expanded === k ? 'Collapse row' : 'Expand row'
                                }
                                onClick={() =>
                                  setExpanded((e) => (e === k ? null : k))
                                }
                              >
                                <Icon
                                  icon={
                                    expanded === k
                                      ? 'lucide:chevron-down'
                                      : 'lucide:chevron-right'
                                  }
                                  width={14}
                                />
                              </button>
                            )}
                          </td>
                        )}
                        {cols.map((c, i) => (
                          <td
                            key={c.key}
                            className={cellCls(c, i)}
                            style={cellStyle(c, i)}
                          >
                            {renderValue(row, c)}
                          </td>
                        ))}
                        {hasActions && (
                          <td
                            className={clsx(styles.colActions, styles.stickyR)}
                          >
                            <span className={styles.rowActionsV2}>
                              <span className={styles.rowQuick}>
                                {(acts.quick || [])
                                  .slice(0, 2)
                                  .filter(Boolean)
                                  .map((q) => (
                                    <IconButton
                                      key={q.label}
                                      small
                                      icon={q.icon}
                                      title={
                                        q.hint
                                          ? `${q.label} — ${q.hint}`
                                          : q.label
                                      }
                                      href={q.href}
                                      disabled={q.disabled}
                                      onClick={q.onClick}
                                    />
                                  ))}
                              </span>
                              {acts.menu?.length > 0 && (
                                <NcmMenu items={acts.menu} />
                              )}
                            </span>
                          </td>
                        )}
                      </tr>
                      {exp && (
                        <tr className={styles.expandRow}>
                          <td colSpan={colCount}>{exp}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
            </tbody>
          </GridContext.Provider>
        </table>
        {(footerNote || truncated) && (
          <div className={styles.tblFooterNote}>
            <span>{footerNote}</span>
            {truncated && (
              <span className={clsx(styles.pill, styles.pillWarn)}>
                Truncated – refine filters
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
