'use client';

import { Table } from '@/components/ui/table';
import styles from '../shared-settings-styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Monitor' },
  { key: 'region', label: 'Region' },
  { key: 'account', label: 'Account ID' },
  { key: 'type', label: 'Type' },
  { key: 'status', label: 'Status' },
];

/** Stays empty until the NMS has a connection to a cloud provider */
const CloudMonitorSettings = () => (
  <div className={styles.mainContent}>
    <div className={`${styles.contentArea} ${styles.formPageContent}`}>
      <div className={styles.contentHeader}>
        <div>
          <h2 className={styles.pageTitle}>Cloud Monitor</h2>
          <p className={styles.pageDescription}>
            Resources of cloud accounts, such as AWS or Azure.
          </p>
        </div>
      </div>

      <div className={styles.settingsSection}>
        <Table
          columns={COLUMNS}
          data={[]}
          emptyTitle="No cloud connection in this version"
          emptyMessage="This version cannot connect to a cloud account. vCenter servers are in Virtualization."
          emptyIcon="mdi:cloud-off-outline"
        />
      </div>
    </div>
  </div>
);

export default CloudMonitorSettings;
