'use client';

import { Table } from '@/components/ui/table';
import clsx from 'clsx';
import styles from './ncm.module.css';

/** The app's table with an NCM height: sm | md | lg (the rows scroll, the head stays). */
export const DataTable = ({ height = 'md', className, ...props }) => (
  <Table
    {...props}
    className={clsx(
      styles.scrollTable,
      styles[`scrollTable_${height}`],
      className
    )}
  />
);
