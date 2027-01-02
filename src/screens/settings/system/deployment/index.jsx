'use client';

import { RefreshError } from '@/components/features/settings/shared/load-error';
import { Badge } from '@/components/ui/badge';
import { Table } from '@/components/ui/table';
import { useToast } from '@/hooks/useToast';
import { getDeploymentApi } from '@/networking/settings/system/system-apis';
import { formatBytes } from '@/utils/flow/formatters';
import { formatAge, formatDayTime } from '@/utils/time';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const REFRESH_INTERVAL_MS = 30000;
const COLUMNS = [
  { key: 'name', label: 'Service' },
  { key: 'running', label: 'State' },
  { key: 'purpose', label: 'What it does' },
  { key: 'started_at', label: 'Running for' },
  { key: 'version', label: 'Version' },
  { key: 'detail', label: 'Details' },
];

const formatUsage = (part, total) => `${formatBytes(part)} of ${formatBytes(total)} (${Math.round((100 * part) / total)}%)`;

const getServerDetails = (server) => [
  ['Host name', server.hostname],
  ['IP address', server.ip_address],
  ['NMS version', server.nms_version || 'Unknown'],
  ['Operating system', server.operating_system],
  ['Type', server.environment],
  ['Running for', formatAge(server.started_at)],
  ['CPU cores', server.cpu_cores],
  ['Memory used', formatUsage(server.memory_used_bytes, server.memory_total_bytes)],
  ['Disk used', formatUsage(server.disk_used_bytes, server.disk_total_bytes)],
];

const renderCell = (service, { key }) => {
  if (key === 'running')
    return <Badge variant={service.running ? 'success' : 'danger'}>{service.running ? 'Running' : 'Stopped'}</Badge>;
  if (key === 'started_at' && service.started_at)
    return <span title={`Since ${formatDayTime(service.started_at)}`}>{formatAge(service.started_at)}</span>;
  return service[key] || '–';
};

const DeploymentSettings = () => {
  const [data, setData] = useState(null);
  const [hasFailed, setHasFailed] = useState(false);
  const { showError } = useToast();

  useEffect(() => {
    let isLoaded = false; // a failed refresh keeps the last values
    const loadDeployment = () =>
      getDeploymentApi()
        .then((response) => {
          isLoaded = true;
          setData(response.data);
          setHasFailed(false);
        })
        .catch((error) => {
          setHasFailed(true);
          if (isLoaded) return;
          showError(error?.detail || 'The server details could not be loaded.');
        });
    loadDeployment();
    const timer = setInterval(loadDeployment, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [showError]);

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Deployment Settings</h2>
            <p className={styles.pageDescription}>This server and the parts of the NMS that run on it.</p>
          </div>
        </div>

        <RefreshError text={data && hasFailed ? 'The next try is in 30 seconds.' : ''} />

        <div className={styles.settingsFormPanel}>
          {data && (
            <div className={styles.settingsSection}>
              <h3 className={styles.sectionTitle}>Server</h3>
              <dl className={localStyles.facts}>
                {getServerDetails(data.server).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div className={styles.settingsSection}>
            <h3 className={styles.sectionTitle}>Services</h3>
            <Table
              columns={COLUMNS}
              data={data?.services || []}
              keyExtractor={(service) => service.name}
              renderCell={renderCell}
              isLoading={!data && !hasFailed}
              emptyMessage="The server details could not be loaded. The next try is in 30 seconds."
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeploymentSettings;
