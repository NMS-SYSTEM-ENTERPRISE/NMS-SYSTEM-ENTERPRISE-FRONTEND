'use client';

import { getNetworks } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { FooterStat, SearchBox } from '@/screens/ncm/shared/primitives';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { List } from '../shared/parts';
import { useVCenters } from '../shared/vcenters';

const COLUMNS = [
  { key: 'name', label: 'Name', sortBy: (n) => n.name },
  { key: 'kind', label: 'Kind', sortBy: (n) => n.kind,
    render: (n) => (n.kind === 'distributed' ? 'Distributed port group' : 'Standard network') },
  { key: 'switch_name', label: 'Distributed switch', sortBy: (n) => n.switch_name },
  { key: 'vlan', label: 'VLAN', sortBy: (n) => n.vlan },
  { key: 'datacenter', label: 'Datacenter', sortBy: (n) => n.datacenter },
  { key: 'host_count', label: 'Hosts', sortBy: (n) => n.host_count },
  { key: 'vm_count', label: 'Virtual machines', sortBy: (n) => n.vm_count },
];

const Networks = () => {
  const router = useRouter();
  const { params, vcenterId } = useVCenters();
  const [search, setSearch] = useState('');
  const loader = useLoader(() => getNetworks(params), [vcenterId]);
  usePolling(() => loader.reload(true), REFRESH_MS, true);
  const rows = useMemo(() => {
    const text = search.toLowerCase();
    return loader.data?.filter((n) => [n.name, n.switch_name, n.vlan].some((v) => v?.toLowerCase().includes(text)));
  }, [loader.data, search]);

  return (
    <Page
      title="Networks"
      icon="lucide:network"
      loader={loader}
      filters={<SearchBox value={search} onChange={setSearch} placeholder="Search name, switch or VLAN" />}
      status={loader.data && <FooterStat value={loader.data.length} label="networks" />}
    >
      <List
        columns={COLUMNS}
        rows={rows}
        defaultSort={{ key: 'name', dir: 'asc' }}
        isLoading={loader.loading && !loader.data}
        onRowClick={(n) => router.push(`/virtualization/vms?network=${n.id}`)}
        emptyMessage="No network matches."
      />
    </Page>
  );
};

export default Networks;
