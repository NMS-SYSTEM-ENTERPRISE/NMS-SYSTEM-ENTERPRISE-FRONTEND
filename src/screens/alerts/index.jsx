'use client';

import { AlertsFlapList } from '@/components/features/alerts/alerts-flap-list';
import { AlertsHeader } from '@/components/features/alerts/alerts-header';
import { AlertsList } from '@/components/features/alerts/alerts-list';
import { AlertsOverview } from '@/components/features/alerts/alerts-overview';
import { AlertsSidebar } from '@/components/features/alerts/alerts-sidebar';
import { AlertsActionSidebar } from '@/components/features/alerts/alerts-action-sidebar';
import { AlertsProvider } from '@/contexts/alerts';
import { useAlerts } from '@/hooks/alerts';
import styles from './styles.module.css';

const AlertsContent = () => {
  const { view, isFlap } = useAlerts();

  return (
    <div className={styles.alerts}>
      <AlertsSidebar />
      <div className={styles.mainContentWrapper}>
        <AlertsHeader />
        <div className={styles.contentArea}>
          {isFlap ? <AlertsFlapList /> : view === 'overview' ? <AlertsOverview /> : <AlertsList />}
        </div>
      </div>
      <AlertsActionSidebar />
    </div>
  );
};

export default function AlertsPage() {
  return (
    <AlertsProvider>
      <AlertsContent />
    </AlertsProvider>
  );
}
