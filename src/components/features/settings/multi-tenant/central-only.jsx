'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@iconify/react';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import styles from './styles.module.css';

/** Renders children on the management server only; client servers get a pointer to their License page. */
export const CentralOnly = ({ children }) => {
  const { isClient } = useDeploymentMode();
  const router = useRouter();
  // Customer servers have no organizations / registrations: go to this server's license page
  useEffect(() => {
    if (isClient) router.replace('/settings/license-info');
  }, [isClient, router]);
  if (!isClient) return children;
  return (
    <div className={sharedStyles.mainContent}>
      <div className={sharedStyles.formPageContent}>
        <div className={styles.emptyBlock}>
          <Icon icon="mdi:office-building-cog-outline" width={40} />
          <span>Organizations and licenses are managed by SNR.</span>
          <Link href="/settings/license-info" className={styles.linkBtn}>
            <Icon icon="mdi:key-variant" width={14} /> View this server&apos;s license
          </Link>
        </div>
      </div>
    </div>
  );
};
