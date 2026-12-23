'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import { STATUS_LABEL, STATUS_VARIANT, groupLabel } from '@/utils/constants/service-level';
import styles from './styles.module.css';

export const SloDetailHeader = ({ sloData }) => {
  const router = useRouter();

  return (
    <header className={styles.header}>
      <Button
        variant="ghost"
        size="icon"
        className={styles.backBtn}
        onClick={() => router.push('/slo')}
        aria-label="Back to SLO list"
      >
        <Icon icon="ph:arrow-left-bold" />
      </Button>
      <h1 className={styles.title}>{groupLabel(sloData.name)}</h1>
      <div className={styles.headerActions}>
        <Badge variant={STATUS_VARIANT[sloData.status]}>
          {STATUS_LABEL[sloData.status]}
        </Badge>
      </div>
    </header>
  );
};
