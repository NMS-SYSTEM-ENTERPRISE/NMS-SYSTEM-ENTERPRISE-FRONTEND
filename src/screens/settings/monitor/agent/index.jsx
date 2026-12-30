'use client';

import { Table } from '@/components/ui/table';
import styles from '../../shared-settings-styles.module.css';

const COLUMNS = [
  { key: 'name', label: 'Agent name' },
  { key: 'ip', label: 'IP address' },
  { key: 'type', label: 'Type' },
  { key: 'version', label: 'Version' },
  { key: 'status', label: 'Status' },
  { key: 'last_seen', label: 'Last seen' },
];

/** Stays empty until the NMS has an agent program */
const AgentMonitorSettings = () => (
  <div className={styles.mainContent}>
    <div className={`${styles.contentArea} ${styles.formPageContent}`}>
      <div className={styles.contentHeader}>
        <div>
          <h2 className={styles.pageTitle}>Agent Monitor</h2>
          <p className={styles.pageDescription}>
            Programs on servers that send their values to the NMS.
          </p>
        </div>
      </div>

      <div className={styles.settingsSection}>
        <Table
          columns={COLUMNS}
          data={[]}
          emptyTitle="No agent in this version"
          emptyMessage="This version has no agent program. Servers are monitored with SNMP: add them in Discovery Profile."
          emptyIcon="mdi:server-off"
        />
      </div>
    </div>
  </div>
);

export default AgentMonitorSettings;
