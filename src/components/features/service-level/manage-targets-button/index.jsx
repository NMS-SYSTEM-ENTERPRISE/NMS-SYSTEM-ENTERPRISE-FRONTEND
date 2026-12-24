'use client';

import { useRouter } from 'next/navigation';
import { Icon } from '@iconify/react';
import { Button } from '@/components/ui/button';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import styles from './styles.module.css';

/** Opens the settings page with the SLO and SLA targets. Only admins can change them, so only they see it. */
export const ManageTargetsButton = () => {
  const router = useRouter();
  const isAdmin = useIsAdmin();

  if (!isAdmin) return null;
  return (
    <Button
      variant="ghost"
      className={styles.button}
      title="Manage Targets"
      aria-label="Manage Targets"
      onClick={() => router.push('/settings/service-level')}
    >
      <Icon icon="mdi:target-variant" width={18} />
      <span className={styles.label}>Manage Targets</span>
    </Button>
  );
};
