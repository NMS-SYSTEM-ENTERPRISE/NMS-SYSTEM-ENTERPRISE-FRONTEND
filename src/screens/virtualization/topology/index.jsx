'use client';

import { getVCenterTopology } from '@/networking/network-monitoring/virtualization-apis';
import { PageTabs } from '@/screens/ncm/shared/frame';
import { useLoader, usePolling, useUrlParams } from '@/screens/ncm/shared/hooks';
import { formatClock } from '@/screens/ncm/shared/ncm-utils';
import ncm from '@/screens/ncm/shared/ncm.module.css';
import { SearchBox } from '@/screens/ncm/shared/primitives';
import { useEffect, useMemo, useState } from 'react';
import { REFRESH_MS } from '../shared/format';
import { Page } from '../shared/frame';
import { useVCenters } from '../shared/vcenters';
import styles from '../shared/virtualization.module.css';
import { Board } from './board';
import { Details } from './details';
import { crossingId, idOf, VIEWS } from './look';

const matches = ({ item }, text) =>
  [item.name, item.ip_address, item.guest_os].some((value) => value?.toLowerCase().includes(text));

/** Everything of one vCenter that is on the board: { id, kind, item, data } */
const nodesOf = (data, view) => {
  const { kind } = VIEWS.find((v) => v.key === view) || {};
  return Object.entries({
    vcenter: [data.vcenter], datacenter: data.datacenters, cluster: data.clusters, host: data.hosts,
    ...(kind && { [kind]: data[view] }),
  }).flatMap(([name, items]) => items.map((item) => ({ id: idOf(name, item), kind: name, item, data })));
};

/** Where the hosts cross the datastores or networks: { id, kind, item, host, data } */
const crossingsOf = (data, view) => {
  const { kind, ids } = VIEWS.find((v) => v.key === view) || {};
  if (!ids) return [];
  return data[view].flatMap((item) => data.hosts.map((host) => ({ id: crossingId(kind, item, host), kind, item, host, data })));
};

/** The chosen vCenter with everything in it, or all vCenters below each other down to their hosts. */
const Topology = () => {
  const { vcenters, vcenterId, setVcenterId } = useVCenters();
  const [url, setUrl] = useUrlParams();
  const [selected, setSelected] = useState(null);
  const ids = vcenterId ? [vcenterId] : vcenters.map((v) => v.id);
  const shown = ids.join();
  const isAll = ids.length > 1;
  const loader = useLoader(() => Promise.all(ids.map(getVCenterTopology)), [shown]);
  usePolling(() => loader.reload(true), REFRESH_MS, ids.length > 0);
  // Never the map of the vCenter that was chosen before
  const data = shown && loader.data?.map((d) => d.vcenter.id).join() === shown ? loader.data : null;

  const view = VIEWS.find((v) => v.key === url.view)?.key || VIEWS[0].key;
  useEffect(() => setSelected(null), [shown, view]);
  const nodes = useMemo(() => data?.flatMap((d) => nodesOf(d, isAll ? null : view)), [data, isAll, view]);
  const node = selected && (nodes?.find((n) => n.id === selected)
    || data?.flatMap((d) => crossingsOf(d, isAll ? null : view)).find((n) => n.id === selected));
  const search = (url.search || '').toLowerCase();
  const found = search && nodes ? new Set(nodes.filter((n) => matches(n, search)).map((n) => n.id)) : null;

  return (
    <Page
      title="Topology"
      icon="lucide:workflow"
      loader={loader}
      tabs={!isAll && (
        <PageTabs
          value={view}
          onChange={(key) => setUrl({ view: key })}
          tabs={VIEWS.map((v) => ({ ...v, count: data?.[0][v.key].length }))}
        />
      )}
      filters={
        <div className={styles.filters}>
          <SearchBox value={url.search} onChange={(value) => setUrl({ search: value })}
            placeholder="Search name, IP address or system" />
          {found && <span className={ncm.muted}>{found.size} found</span>}
        </div>
      }
      status={loader.updatedAt && <span>Updated {formatClock(loader.updatedAt)}</span>}
    >
      {data ? (
        <Board vcenters={data} view={view} selected={node ? selected : null} onSelect={setSelected} found={found}
          onOpen={setVcenterId}>
          {node && <Details node={node} onClose={() => setSelected(null)} />}
        </Board>
      ) : (
        loader.loading && <div className={ncm.muted}>Loading the topology…</div>
      )}
    </Page>
  );
};

export default Topology;
