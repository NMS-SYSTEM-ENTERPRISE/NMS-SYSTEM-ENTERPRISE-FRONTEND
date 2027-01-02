'use client';

import ncm from '@/screens/ncm/shared/ncm.module.css';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { createContext, Fragment, useContext, useEffect, useRef, useState } from 'react';
import { formatBytes, formatCount, formatMhz, formatSpeed, formatSpeedShort, POWER } from '../shared/format';
import { Meter } from '../shared/parts';
import { getItemAlarms, getItemStatus, getLinkId, getNodeId, KIND_ICONS, STATUS_LABELS, VIEWS } from './status';
import styles from './topology.module.css';

const SelectionContext = createContext(null);

/** Something that can be selected. Objects the search did not find are faded. */
const Item = ({ kind, item, className, children, ...props }) => {
  const { selected, onSelect, matchingIds } = useContext(SelectionContext);
  const id = getNodeId(kind, item);
  const toggleSelected = () => onSelect(id === selected ? null : id);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={id === selected}
      className={clsx(styles.item, id === selected && styles.selected, matchingIds && !matchingIds.has(id) && styles.faded, className)}
      onClick={toggleSelected}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        toggleSelected();
      }}
      {...props}
    >
      {children}
    </div>
  );
};

export const StatusMark = ({ status }) => <i className={clsx(styles.mark, styles[status])} title={STATUS_LABELS[status]} />;

const ItemName = ({ kind, item, children }) => (
  <div className={styles.name}>
    <Icon icon={KIND_ICONS[kind]} width={16} />
    <strong title={item.name}>{item.name}</strong>
    {children}
    <StatusMark status={getItemStatus(kind, item)} />
  </div>
);

/** Why an object is not normal, in words */
const StatusReasons = ({ kind, item, alarms, text }) => {
  const status = getItemStatus(kind, item);
  if (status === 'ok') return null;
  const reasons = [text, ...getItemAlarms(kind, item, alarms).map((a) => a.name)].filter(Boolean);
  return reasons.map((reason) => <p key={reason} className={clsx(styles.reason, styles[status])}>{reason}</p>);
};

const LoadFacts = ({ item, children }) => (
  <dl className={styles.load}>
    <dt>CPU</dt>
    <dd><Meter used={item.cpu_used_mhz} total={item.cpu_total_mhz} format={formatMhz} /></dd>
    <dt>Memory</dt>
    <dd><Meter used={item.memory_used_bytes} total={item.memory_total_bytes} format={formatBytes} /></dd>
    {children}
  </dl>
);

const getHostStateText = (h) => (h.connection_state !== 'connected' ? 'Not connected' : h.in_maintenance ? 'In maintenance' : null);

/** isCompact: only the name, where the page is about something else than the load */
const Host = ({ host, alarms, isCompact }) => (
  <Item kind="host" item={host} className={clsx(styles.host, styles[`${getItemStatus('host', host)}Edge`])}>
    {isCompact ? <strong className={styles.hostName} title={host.name}>{host.name}</strong> : <ItemName kind="host" item={host} />}
    <StatusReasons kind="host" item={host} alarms={alarms} text={getHostStateText(host)} />
    {isCompact ? (
      <span className={styles.hostCount}>{formatCount(host.vm_count, 'VM')}<StatusMark status={getItemStatus('host', host)} /></span>
    ) : (
      <LoadFacts item={host}>
        <dt>↓ In</dt>
        <dd className={styles.value}>{formatSpeed(host.network_in_bps)}</dd>
        <dt>↑ Out</dt>
        <dd className={styles.value}>{formatSpeed(host.network_out_bps)}</dd>
      </LoadFacts>
    )}
  </Item>
);

const Traffic = ({ vm }) =>
  vm.network_in_bps == null && vm.network_out_bps == null ? 'No network values' : (
    <><b>↓ {formatSpeedShort(vm.network_in_bps)}</b><b>↑ {formatSpeedShort(vm.network_out_bps)}</b></>
  );

const Vm = ({ vm }) => (
  <Item kind="vm" item={vm} className={styles.vm} title={vm.name}>
    <StatusMark status={getItemStatus('vm', vm)} />
    <span className={styles.vmName}>{vm.name}</span>
    <span className={styles.vmLoad}>
      {vm.power_state === 'poweredOn' ? <Traffic vm={vm} /> : POWER[vm.power_state]?.label || 'State unknown'}
    </span>
  </Item>
);

const VmColumns = ({ hosts, vms }) =>
  hosts.map((host) => {
    const own = vms.filter((vm) => vm.host_id === host.id);
    return (
      <div key={host.id} className={styles.machines}>
        <span className={styles.sub}>{formatCount(own.length, 'virtual machine')}</span>
        {own.map((vm) => <Vm key={vm.id} vm={vm} />)}
      </div>
    );
  });

const ResourceFacts = ({ kind, item }) => (
  <span className={styles.sub}>
    {kind === 'datastore'
      ? `${formatBytes(item.free_bytes, 1)} free of ${formatBytes(item.capacity_bytes, 1)}`
      : item.vlan ? `VLAN ${item.vlan}` : item.kind === 'distributed' ? 'Distributed' : 'Standard'}
  </span>
);

/** Datastores or networks as bars across the hosts; a host that uses one is connected to it. */
const ResourceRows = ({ hosts, vms, items, view }) => {
  const { selected, onSelect } = useContext(SelectionContext);
  const isUsedBy = (host, item) => host[view.ids].includes(item.id);
  const countHosts = (item) => hosts.filter((h) => isUsedBy(h, item)).length;
  // What the most hosts share stands at the top
  const usedItems = items.filter(countHosts).sort((a, b) => countHosts(b) - countHosts(a));
  return usedItems.map((item, row) => {
    const last = hosts.findLastIndex((h) => isUsedBy(h, item));
    return (
      <Fragment key={item.id}>
        <Item kind={view.kind} item={item} className={clsx(styles.bar, styles.side)}>
          <ItemName kind={view.kind} item={item} />
          <ResourceFacts kind={view.kind} item={item} />
        </Item>
        {hosts.map((host, column) => {
          const isUsed = isUsedBy(host, item);
          const hasMoreBelow = usedItems.slice(row + 1).some((other) => isUsedBy(host, other));
          const id = getLinkId(view.kind, item, host);
          const count = isUsed && vms.filter((vm) => vm.host_id === host.id && vm[view.ids].includes(item.id)).length;
          return (
            <div
              key={host.id}
              className={clsx(styles.cross, column < last && styles.through, column === last && styles.end,
                (isUsed || hasMoreBelow) && styles.down, hasMoreBelow && styles.goesOn,
                selected === getNodeId(view.kind, item) && column <= last && styles.hotBar,
                selected === getNodeId('host', host) && styles.hotHost)}
            >
              {isUsed && !count && <span className={clsx(styles.plug, styles.empty)}>No VMs</span>}
              {count > 0 && (
                <button type="button" aria-pressed={selected === id} title="Show these machines"
                  className={clsx(styles.plug, selected === id && styles.plugSelected)}
                  onClick={() => onSelect(selected === id ? null : id)}>
                  {formatCount(count, 'VM')}
                </button>
              )}
            </div>
          );
        })}
      </Fragment>
    );
  });
};

/** From the host down to the first bar */
const HostConnector = ({ host }) => {
  const { selected } = useContext(SelectionContext);
  return <i className={clsx(styles.wire, selected === getNodeId('host', host) && styles.hotHost)} />;
};

/** One cluster, or the hosts without one: a column for every host. */
const Cluster = ({ cluster, hosts, data, view }) => (
  <section className={styles.cluster} style={{ '--hosts': hosts.length, ...(view?.ids && { '--narrowest': '126px' }) }}>
    <div className={clsx(styles.side, view?.key === 'vms' && styles.tall)}>
      {cluster ? (
        <Item kind="cluster" item={cluster} className={styles.clusterHead}>
          <ItemName kind="cluster" item={cluster} />
          <span className={styles.sub}>Cluster, {formatCount(hosts.length, 'host')}</span>
          <StatusReasons kind="cluster" item={cluster} alarms={data.alarms} />
          {!view?.ids && <LoadFacts item={cluster} />}
        </Item>
      ) : (
        <div className={styles.clusterHead}><strong>Hosts without a cluster</strong></div>
      )}
    </div>
    {hosts.map((host) => (
      <div key={host.id} className={clsx(styles.column, view?.key === 'vms' && styles.sameHeight)}>
        <Host host={host} alarms={data.alarms} isCompact={Boolean(view?.ids)} />
        {host[view?.ids]?.length > 0 && <HostConnector host={host} />}
      </div>
    ))}
    {view?.key === 'vms' && <VmColumns hosts={hosts} vms={data.vms} />}
    {view?.ids && <ResourceRows hosts={hosts} vms={data.vms} items={data[view.key]} view={view} />}
  </section>
);

const UnassignedItems = ({ title, kind, items }) =>
  items.length > 0 && (
    <div className={styles.loose}>
      <span className={styles.sub}>{title}</span>
      {items.map((item) => (
        <Item key={item.id} kind={kind} item={item} className={styles.chip}><ItemName kind={kind} item={item} /></Item>
      ))}
    </div>
  );

const Datacenter = ({ datacenter, data, view }) => {
  const filterByDatacenter = (list) => list.filter((i) => (i.datacenter_id ?? null) === (datacenter?.id ?? null));
  const hosts = filterByDatacenter(data.hosts);
  const clusters = filterByDatacenter(data.clusters);
  const standaloneHosts = hosts.filter((h) => !clusters.some((c) => c.id === h.cluster_id));
  if (!datacenter && !hosts.length && !clusters.length) return null;
  return (
    <div className={clsx(datacenter && styles.twig)}>
      {datacenter && (
        <Item kind="datacenter" item={datacenter} className={styles.level}>
          <Icon icon={KIND_ICONS.datacenter} width={16} />
          <strong>{datacenter.name}</strong>
          <span className={styles.sub}>Datacenter</span>
        </Item>
      )}
      {clusters.map((c) => (
        <div key={c.id} className={clsx(styles.twig, styles.clusterTwig)}>
          <Cluster cluster={c} hosts={hosts.filter((h) => h.cluster_id === c.id)} data={data} view={view} />
        </div>
      ))}
      {standaloneHosts.length > 0 && (
        <div className={clsx(styles.twig, styles.clusterTwig)}><Cluster hosts={standaloneHosts} data={data} view={view} /></div>
      )}
    </div>
  );
};

const VCenter = ({ data, view, onOpen }) => {
  const { vcenter } = data;
  return (
    <div className={styles.vcenter}>
      <div className={styles.top}>
        <Item kind="vcenter" item={vcenter} className={styles.level}>
          <Icon icon={KIND_ICONS.vcenter} width={18} />
          <strong>{vcenter.name}</strong>
          <span className={styles.sub}>{vcenter.host}</span>
          <StatusMark status={getItemStatus('vcenter', vcenter)} />
        </Item>
        {onOpen && (
          <button type="button" className={ncm.toolBtn} onClick={() => onOpen(vcenter.id)}>Show only this vCenter</button>
        )}
      </div>
      <div>
        {[...data.datacenters, null].map((d) => (
          <Datacenter key={d?.id ?? 'none'} datacenter={d} data={data} view={view} />
        ))}
      </div>
      {view?.key === 'vms' && (
        <UnassignedItems title="On no host" kind="vm" items={data.vms.filter((vm) => !data.hosts.some((h) => h.id === vm.host_id))} />
      )}
      {view?.ids && (
        <UnassignedItems title="Used by no host" kind={view.kind}
          items={data[view.key].filter((item) => !data.hosts.some((h) => h[view.ids].includes(item.id)))} />
      )}
    </div>
  );
};

/** What the numbers mean in each view */
const VIEW_HELP = {
  vms: '↓ In and ↑ out: what the network cards of the host or machine receive and send, average of the last minute',
  datastores: 'Each host is connected to the datastores it can use. Click a number to see the machines stored there',
  networks: 'Each host is connected to its networks. Click a number to see the machines on it',
};

/** vcenters: answers of the topology API; view: a key of VIEWS; matchingIds: Set of ids that match the search, or null.
 *  More than one vCenter: down to the hosts, and onOpen(id) shows one of them alone. */
export const Board = ({ vcenters, view, selected, onSelect, matchingIds, onOpen, children }) => {
  const frameRef = useRef(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const hasSeveralVCenters = vcenters.length > 1;
  useEffect(() => {
    const handleChange = () => setIsFullScreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleChange);
    return () => document.removeEventListener('fullscreenchange', handleChange);
  }, []);
  const label = isFullScreen ? 'Leave full screen' : 'Full screen';

  return (
    <SelectionContext.Provider value={{ selected, onSelect, matchingIds }}>
      <div ref={frameRef} className={styles.frame}>
        <div className={styles.area}>
          <button type="button" className={clsx(ncm.toolBtn, styles.full)}
            onClick={() => (isFullScreen ? document.exitFullscreen() : frameRef.current?.requestFullscreen())}>
            <Icon icon={isFullScreen ? 'mdi:fullscreen-exit' : 'mdi:fullscreen'} width={18} />
            {label}
          </button>
          <div className={styles.scroll}>
            {vcenters.map((data) => (
              <VCenter key={data.vcenter.id} data={data} onOpen={hasSeveralVCenters && onOpen}
                view={hasSeveralVCenters ? null : VIEWS.find((v) => v.key === view)} />
            ))}
          </div>
          <div className={styles.legend}>
            {Object.entries(STATUS_LABELS).map(([status, text]) => <span key={status}><StatusMark status={status} />{text}</span>)}
            <span className={styles.help}>{VIEW_HELP[hasSeveralVCenters ? 'vms' : view]}</span>
          </div>
        </div>
        {children}
      </div>
    </SelectionContext.Provider>
  );
};
