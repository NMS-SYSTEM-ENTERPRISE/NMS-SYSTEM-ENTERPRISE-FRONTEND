'use client';

import clsx from 'clsx';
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
