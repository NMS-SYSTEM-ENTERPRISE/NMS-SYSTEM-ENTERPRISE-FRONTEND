'use client';

import { Table } from '@/components/ui/table';
import { useDateRange } from '@/contexts/date-range';
import { StatusBadge } from '@/screens/ncm/shared/primitives';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { calculatePercent, formatPercent } from './format';
import styles from './virtualization.module.css';

/** <Badge states={POWER} value="poweredOn" /> — word and colour come from the list in format.js */
export const Badge = ({ states, value, hint }) =>
  value ? <StatusBadge {...(states[value] || { label: value, tone: 'neutral' })} hint={hint} /> : '—';

const HIGH_PERCENT = 80;
const FULL_PERCENT = 90;

/** Used / total as a bar; yellow from 80%, red from 90%. */
export const Meter = ({ used, total, format, wide }) => {
  const percent = calculatePercent(used, total);
  if (percent == null) return <span className={ncm.muted}>—</span>;
  return (
    <div className={clsx(styles.meter, wide && styles.meterWide)} title={`${format(used)} of ${format(total)}`}>
      <div className={styles.meterTrack}>
        <div
          className={clsx(styles.meterFill, percent >= FULL_PERCENT ? styles.full : percent >= HIGH_PERCENT && styles.high)}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <span className={styles.meterText}>{formatPercent(percent)}</span>
    </div>
  );
};

/**
 * The app's table. columns: { key, label, render?(row), sortBy?(row) }: sortBy makes a column sortable.
 * Pages that sort on the server pass sortKey, sortDir and onSort themselves.
 */
export const List = ({ columns, rows, defaultSort, onSort, className, ...props }) => {
  const [sort, setSort] = useState(defaultSort || { key: null, dir: 'asc' });
  const sorted = useMemo(() => {
    const getSortValue = !onSort && columns.find((c) => c.key === sort.key)?.sortBy;
    if (!getSortValue) return rows || [];
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...(rows || [])].sort((a, b) => {
      const [x, y] = [getSortValue(a), getSortValue(b)];
      if (x == null || y == null) return (x == null) - (y == null); // no value: always last
      return sign * (typeof x === 'string' ? x.localeCompare(y, undefined, { numeric: true }) : x - y);
    });
  }, [rows, columns, sort, onSort]);
  return (
    <Table
      sortKey={sort.key}
      sortDir={sort.dir}
      onSort={onSort || ((key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' })))}
      keyExtractor={(row) => row.id}
      {...props}
      className={clsx(styles.list, className)}
      columns={columns.map((c) => ({ sortable: Boolean(c.sortBy), ...c }))}
      data={sorted}
      renderCell={(row, { key, render }) => (render ? render(row) : (row[key] ?? '—'))}
    />
  );
};

export const Panel = ({ title, icon, actions, className, children }) => (
  <section className={clsx(ncm.panel, className)}>
    {title && (
      <h3 className={ncm.panelTitle}>
        <span className={styles.panelName}>
          {icon && <Icon icon={icon} width={15} />}
          {title}
        </span>
        {actions}
      </h3>
    )}
    {children}
  </section>
);

/** Label / value lines. facts: [[label, value], …]; lines without a value show a dash. */
export const Facts = ({ facts }) => (
  <dl className={styles.facts}>
    {facts.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value == null || value === '' ? '—' : value}</dd>
      </div>
    ))}
  </dl>
);

/** Link inside a clickable table row or a list of facts. */
export const TextLink = ({ href, children }) => (
  <Link href={href} className={styles.textLink} onClick={(e) => e.stopPropagation()}>
    {children}
  </Link>
);

/** For pages where only a part follows the date range of the top bar. children: that part */
export const DateRangeNote = ({ children }) => {
  const { hasDateRange } = useDateRange();
  if (!hasDateRange) return null;
  return <p className={ncm.adminNote}>{children} Everything else on this page is the current state.</p>;
};

export const LoadError = ({ message }) => (
  <div className={ncm.notice} role="alert">
    {message}
  </div>
);
