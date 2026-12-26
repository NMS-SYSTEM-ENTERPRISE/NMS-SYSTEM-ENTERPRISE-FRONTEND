'use client';

import { getDatastores } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { FilterSelect, FooterStat, SearchBox } from '@/screens/ncm/shared/primitives';
import { Modal } from '@/components/ui/modal';
import { useMemo, useState } from 'react';
import { DATASTORE_COLUMNS } from '../shared/columns';
import { formatBytes, formatYesNo, REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { Facts, List, TextLink } from '../shared/parts';
import { UsageCharts } from '../shared/usage-chart';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';

const DatastoreDetails = ({ datastore, onClose }) => (
  <Modal isOpen onClose={onClose} title={datastore.name} className={ncm.mediumModal}>
    <div className={ncm.form}>
      <Facts
        facts={[
          ['Capacity', formatBytes(datastore.capacity_bytes)],
          ['Free', formatBytes(datastore.free_bytes)],
          ['Provisioned', formatBytes(datastore.provisioned_bytes)],
          ['Datacenter', datastore.datacenter],
          ['Accessible', formatYesNo(datastore.accessible)],
          ['Shared by hosts', formatYesNo(datastore.shared)],
          ['Virtual machines', datastore.vm_count > 0
            ? <TextLink href={`/virtualization/vms?datastore=${datastore.id}`}>Show all {datastore.vm_count}</TextLink>
            : 'None'],
        ]}
      />
      <UsageCharts kind="datastore" objectId={datastore.id} />
    </div>
  </Modal>
);

const Datastores = () => {
  const { params, vcenterId } = useVCenters();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [openId, setOpenId] = useState(null);
  const loader = useLoader(() => getDatastores(params), [vcenterId]);
  usePolling(() => loader.reload(true), REFRESH_MS, true);
  const { data } = loader;

  const types = useMemo(
    () => [...new Set((data || []).map((d) => d.datastore_type).filter(Boolean))]
      .map((value) => ({ value, label: value === 'vsan' ? 'vSAN' : value })),
    [data]
  );
  const rows = useMemo(
    () => data?.filter((d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) && (!type || d.datastore_type === type)),
    [data, search, type]
  );
  const openDatastore = data?.find((d) => d.id === openId);

  return (
    <Page
      title="Datastores"
      icon="lucide:database"
      loader={loader}
      filters={
        <div className={styles.filters}>
          <SearchBox value={search} onChange={setSearch} placeholder="Search name" />
          <FilterSelect value={type} onChange={setType} options={types} placeholder="All types" />
        </div>
      }
      status={data && <FooterStat value={data.length} label="datastores" />}
    >
      <List columns={DATASTORE_COLUMNS} rows={rows} defaultSort={{ key: 'name', dir: 'asc' }}
        isLoading={loader.loading && !data} onRowClick={(d) => setOpenId(d.id)} emptyMessage="No datastore matches." />
      {openDatastore && <DatastoreDetails datastore={openDatastore} onClose={() => setOpenId(null)} />}
    </Page>
  );
};

export default Datastores;
