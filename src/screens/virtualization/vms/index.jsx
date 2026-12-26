'use client';

import { useDateRange } from '@/contexts/date-range';
import { getDatastores, getNetworks } from '@/networking/network-monitoring/virtualization-apis';
import { AdminOnly, NotAdmin } from '@/screens/ncm/shared/admin';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { useLoader, useUrlParams } from '@/screens/ncm/shared/hooks';
import { FilterSelect, FooterStat, SearchBox } from '@/screens/ncm/shared/primitives';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useMemo, useState } from 'react';
import { POWER } from '../shared/format';
import { Page } from '../shared/frame';
import { VmList } from '../shared/paged-lists';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';
import { CreateVmForm } from './create-vm-form';
import { VmJobs } from './vm-jobs';

const POWER_OPTIONS = ['poweredOn', 'poweredOff', 'suspended'].map((value) => ({ value, label: POWER[value].label }));
const SNAPSHOT_OPTIONS = [{ value: '1', label: 'With snapshots' }];

/** The filters are in the address, so other screens can link to a filtered list. */
const VirtualMachines = () => {
  const { params: vcenter, vcenterId } = useVCenters();
  const { clearDateRange } = useDateRange({ enabled: false });
  const [url, setUrl] = useUrlParams();
  const [loader, setLoader] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createdCount, setCreatedCount] = useState(0); // counts, to load the list of new machines again
  const reloadList = useCallback(() => loader?.reload(true), [loader]);
  const { data: options } = useLoader(
    () =>
      Promise.all([getDatastores(vcenter), getNetworks(vcenter)]).then((lists) =>
        lists.map((list) => list.map((item) => ({ value: String(item.id), label: item.name })))),
    [vcenterId]
  );
  const [datastores, networks] = options || [[], []];
  const filters = useMemo(
    () => ({
      vcenter_id: vcenterId || undefined,
      search: url.search || undefined,
      power_state: url.state || undefined,
      datastore_id: url.datastore || undefined,
      network_id: url.network || undefined,
      with_snapshots: url.snapshots === '1' || undefined,
    }),
    [vcenterId, url]
  );

  return (
    <Page
      title="Virtual Machines"
      icon="lucide:monitor"
      loader={loader}
      actions={
        <AdminOnly>
          <button type="button" className={clsx(ncm.toolBtn, ncm.toolBtnPrimary)} onClick={() => setIsCreating(true)}>
            <Icon icon="lucide:plus" width={14} /> Create VM
          </button>
        </AdminOnly>
      }
      filters={
        <div className={styles.filters}>
          <SearchBox value={url.search} onChange={(search) => setUrl({ search })}
            placeholder="Search name, IP address or system" />
          <FilterSelect value={url.state} onChange={(state) => setUrl({ state })} options={POWER_OPTIONS}
            placeholder="All states" />
          <FilterSelect value={url.datastore} onChange={(datastore) => setUrl({ datastore })} options={datastores}
            placeholder="All datastores" />
          <FilterSelect value={url.network} onChange={(network) => setUrl({ network })} options={networks}
            placeholder="All networks" />
          <FilterSelect value={url.snapshots} onChange={(snapshots) => setUrl({ snapshots })}
            options={SNAPSHOT_OPTIONS} placeholder="All snapshots" />
        </div>
      }
      status={loader?.data && <FooterStat value={loader.data.total} label="virtual machines" />}
    >
      <NotAdmin>
        <p className={ncm.adminNote}>Only administrators can create, start or stop a virtual machine.</p>
      </NotAdmin>
      <AdminOnly>
        <VmJobs createdCount={createdCount} onFinished={reloadList} />
      </AdminOnly>
      <VmList filters={filters} onLoader={setLoader} />
      {isCreating && (
        <CreateVmForm
          onClose={() => setIsCreating(false)}
          onCreated={() => {
            setIsCreating(false);
            clearDateRange(); // the new machine is not in an old period
            setCreatedCount((n) => n + 1);
          }}
        />
      )}
    </Page>
  );
};

export default VirtualMachines;
