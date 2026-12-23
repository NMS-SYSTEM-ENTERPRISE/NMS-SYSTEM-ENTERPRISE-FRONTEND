'use client';

import { Policies } from '@/components/features/settings/service-level/policies';
import { SloTargets } from '@/components/features/settings/service-level/slo-targets';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import styles from './styles.module.css';

export default function ServiceLevelSettings() {
  const isAdmin = useIsAdmin();

  return (
    <div className={sharedStyles.mainContent}>
      <div className={styles.page}>
        <SloTargets canEdit={isAdmin === true} />
        <Policies canEdit={isAdmin === true} />
      </div>
    </div>
  );
}
