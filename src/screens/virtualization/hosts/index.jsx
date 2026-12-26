'use client';

import { getHosts } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { FooterStat, SearchBox } from '@/screens/ncm/shared/primitives';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { getHostPath } from '../shared/columns';
import { calculatePercent, CONNECTION, formatBytes, formatMhz, formatUptime, HEALTH, REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { Badge, List, Meter } from '../shared/parts';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';

const COLUMNS = [
  { key: 'name', label: 'Host', sortBy: (h) => h.name },
  { key: 'connection_state', label: 'Connection', width: '130px',
    render: (h) => (
      <span className={styles.badges}>
        <Badge states={CONNECTION} value={h.connection_state} />
        {h.in_maintenance && <Badge states={{ yes: { label: 'Maintenance', tone: 'medium' } }} value="yes" />}
      </span>
    ) },
  { key: 'status', label: 'Status', render: (h) => <Badge states={HEALTH} value={h.status} /> },
  { key: 'cluster', label: 'Cluster', sortBy: (h) => h.cluster },
  { key: 'model', label: 'Model', sortBy: (h) => h.model,
    render: (h) => [h.vendor, h.model].filter(Boolean).join(' ') || '—' },
  { key: 'esxi_version', label: 'ESXi', sortBy: (h) => h.esxi_version },
  { key: 'cpu', label: 'CPU', sortBy: (h) => calculatePercent(h.cpu_used_mhz, h.cpu_total_mhz),
    render: (h) => <Meter used={h.cpu_used_mhz} total={h.cpu_total_mhz} format={formatMhz} /> },
  { key: 'memory', label: 'Memory', sortBy: (h) => calculatePercent(h.memory_used_bytes, h.memory_total_bytes),
    render: (h) => <Meter used={h.memory_used_bytes} total={h.memory_total_bytes} format={formatBytes} /> },
  { key: 'vm_count', label: 'VMs', sortBy: (h) => h.vm_count,
    render: (h) => `${h.vm_count} (${h.vms_powered_on} on)` },
  { key: 'boot_time', label: 'Uptime', sortBy: (h) => h.boot_time && -new Date(h.boot_time),
    render: (h) => formatUptime(h.boot_time) },
];

const Hosts = () => {
  const router = useRouter();
  const { params, vcenterId } = useVCenters();
  const [search, setSearch] = useState('');
  const loader = useLoader(() => getHosts(params), [vcenterId]);
  usePolling(() => loader.reload(true), REFRESH_MS, true);

  const rows = useMemo(() => {
    const text = search.toLowerCase();
    return loader.data?.filter((h) =>
      [h.name, h.cluster, h.vendor, h.model].some((v) => v?.toLowerCase().includes(text)));
  }, [loader.data, search]);

  return (
    <Page
      title="Hosts"
      icon="lucide:server"
      loader={loader}
      filters={<SearchBox value={search} onChange={setSearch} placeholder="Search name, cluster or model" />}
      status={loader.data && <FooterStat value={loader.data.length} label="hosts" />}
    >
      <List
        columns={COLUMNS}
        rows={rows}
        defaultSort={{ key: 'name', dir: 'asc' }}
        isLoading={loader.loading && !loader.data}
        onRowClick={(h) => router.push(getHostPath(h))}
        emptyMessage="No host matches."
      />
    </Page>
  );
};

export default Hosts;
