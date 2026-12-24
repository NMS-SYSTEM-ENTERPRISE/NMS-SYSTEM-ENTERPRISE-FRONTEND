'use client';

import { Table } from '@/components/ui/table';
import { StatusBadge } from '@/screens/ncm/shared/primitives';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { formatPercent, percentOf } from './format';
import styles from './virtualization.module.css';

/** <Badge of={POWER} value="poweredOn" /> — word and colour come from the list in format.js */
export const Badge = ({ of, value, hint }) =>
  value ? <StatusBadge {...(of[value] || { label: value, tone: 'neutral' })} hint={hint} /> : '—';

const HIGH = 80;
const FULL = 90;

/** Used / total as a bar; yellow from 80%, red from 90%. */
export const Meter = ({ used, total, format, wide }) => {
  const percent = percentOf(used, total);
  if (percent == null) return <span className={ncm.muted}>—</span>;
  return (
    <div className={clsx(styles.meter, wide && styles.meterWide)} title={`${format(used)} of ${format(total)}`}>
      <div className={styles.meterTrack}>
        <div
          className={clsx(styles.meterFill, percent >= FULL ? styles.full : percent >= HIGH && styles.high)}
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
    const by = !onSort && columns.find((c) => c.key === sort.key)?.sortBy;
    if (!by) return rows || [];
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...(rows || [])].sort((a, b) => {
      const [x, y] = [by(a), by(b)];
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

export const LoadError = ({ message }) => (
  <div className={ncm.notice} role="alert">
    {message}
  </div>
);
