'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { Table } from '@/components/ui/table';
import { getTopologySourcesApi } from '@/networking/settings/monitor/topology-scanner-apis';
import { formatDayTime } from '@/utils/time';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import tableStyles from '../../snmp-trap/styles.module.css';

const COLUMNS = [
  { key: 'key', label: 'Name' },
  { key: 'links', label: 'Links', width: '90px' },
  { key: 'switches', label: 'Switches', width: '110px' },
  { key: 'devices', label: 'Devices', width: '100px' },
  { key: 'last_found_at', label: 'Last found', width: '170px' },
];
const SOURCES = {
  lldp: {
    name: 'LLDP neighbours',
    text: 'Each switch reports which device is on the other end of its cables. This finds the links between switches.',
  },
  mac: {
    name: 'MAC address tables',
    text: 'Shows on which switch port a camera, UPS, server or other device is seen. This finds the devices that do not report LLDP.',
  },
};

const TopologyPlugin = () => {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    getTopologySourcesApi()
      .then((answer) => setData(answer.data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, []);

  if (!data) return <LoadError text={loadError} />;

  const renderCell = (source, { key }) => {
    switch (key) {
      case 'key':
        return (
          <>
            <span className={styles.table_name}>{SOURCES[source.key].name}</span>
            <p className={styles.pageDescription}>{SOURCES[source.key].text}</p>
          </>
        );
      case 'last_found_at':
        return source.last_found_at ? formatDayTime(source.last_found_at) : 'Never';
      default:
        return source[key].toLocaleString();
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Topology</h2>
            <p className={styles.pageDescription}>
              How the NMS finds the links of the{' '}
              <Link href="/network-topology" className={styles.linkBlue}>
                Topology Map
              </Link>
              . All links come from these two sources, so there is nothing to add here. The{' '}
              <Link href="/settings/monitor/topology-scanner" className={styles.linkBlue}>
                Topology Scanner
              </Link>{' '}
              sets how often they are read.
            </p>
          </div>
        </div>
        <div className={styles.settingsSection}>
          <Table
            columns={COLUMNS}
            data={data.items}
            keyExtractor={(source) => source.key}
            renderCell={renderCell}
          />
          <p className={`${styles.pageDescription} ${tableStyles.note}`}>
            {data.last_scan_at
              ? `Last scan: ${formatDayTime(data.last_scan_at)}. ${data.switches_answered} of ${data.switches} switches answered.`
              : 'No scan has finished yet.'}{' '}
            Switches: how many reported these links. Devices: how many are at the other end.
          </p>
        </div>
      </div>
    </div>
  );
};

export default TopologyPlugin;
