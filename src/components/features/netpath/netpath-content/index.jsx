'use client';
import { DestinationList } from '@/components/features/netpath/destination-list';
import { getUniqueSorted } from '@/components/features/netpath/helpers';
import styles from '@/components/features/netpath/netpath.module.css';
import { OverallNetFlowModal } from '@/components/features/netpath/overall-netflow-modal';
import { PathView } from '@/components/features/netpath/path-view';
import { Button } from '@/components/ui/button';
import { SelectComponent } from '@/components/ui/select';
import { analyzeNetPath, getNetPathDevices } from '@/networking/network-monitoring/network-monitoring-apis';
import { Icon } from '@iconify/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTime } from '@/utils/time';

const REFRESH_MS = 60000;
const SEARCH_DELAY_MS = 300;
const NO_FILTERS = { search: '', device_type: '', device_group: '', reachable: '' };

// Any word of the name, IP, type or group finds the device
const matchDevice = (option, input) => {
  const { label, subLabel } = option.data;
  const text = `${label} ${subLabel}`.toLowerCase();
  return input.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};

export const NetPathContent = () => {
  const [devices, setDevices] = useState([]);
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [analysis, setAnalysis] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [showMap, setShowMap] = useState(false);
  const request = useRef(0);

  const loadDevices = useCallback(async () => {
    const list = (await getNetPathDevices())?.devices || [];
    setDevices(list);
    return list;
  }, []);

  // First load: the path in the address bar, else the list from a core switch
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loadDevices()
      .then((list) => {
        const linked = list.filter((d) => d.linked);
        const getKnownIp = (ip) => (list.some((d) => d.ip_address === ip) ? ip : '');
        const start = linked.find((d) => (d.device_group || '').toLowerCase().includes('core')) || linked[0];
        const first = getKnownIp(params.get('source')) || start?.ip_address || '';
        setSource(first);
        setTarget(getKnownIp(params.get('target')));
        if (!first) setIsLoading(false);
      })
      .catch(() => {
        setError('The devices could not be loaded.');
        setIsLoading(false);
      });
  }, [loadDevices]);

  // quiet: a background refresh, the shown data stays until the new data is there
  const loadAnalysis = useCallback(
    async (quiet = false) => {
      if (!source) return;
      request.current += 1;
      const current = request.current;
      if (!quiet) setIsLoading(true);
      try {
        const active = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
        const result = await analyzeNetPath(source, target || undefined, target ? {} : active);
        if (current !== request.current) return; // a newer request is under way
        setAnalysis(result);
        setError('');
      } catch {
        if (current === request.current) setError('The path could not be loaded.');
      } finally {
        if (current === request.current) setIsLoading(false);
      }
    },
    [source, target, filters]
  );

  useEffect(() => {
    const timer = setTimeout(loadAnalysis, filters.search ? SEARCH_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [loadAnalysis, filters.search]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return;
      loadAnalysis(true);
      loadDevices().catch(() => {}); // the next refresh tries again
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadAnalysis, loadDevices]);

  // The address can be shared or bookmarked
  useEffect(() => {
    if (!source) return;
    const params = new URLSearchParams({ source, ...(target && { target }) });
    window.history.replaceState(window.history.state, '', `?${params}`);
  }, [source, target]);

  const linked = useMemo(() => devices.filter((d) => d.linked), [devices]);
  const options = useMemo(
    () =>
      devices
        .map((d) => ({
          value: d.ip_address,
          label: d.name,
          subLabel: [d.ip_address, d.device_type, d.device_group, d.linked ? '' : 'connection not known']
            .filter(Boolean)
            .join(' · '),
          isDisabled: !d.linked,
        }))
        .sort((a, b) => a.isDisabled - b.isDisabled),
    [devices]
  );
  const types = useMemo(() => getUniqueSorted(linked.map((d) => d.device_type)), [linked]);
  const groups = useMemo(
    () =>
      getUniqueSorted(
        linked.filter((d) => !filters.device_type || d.device_type === filters.device_type).map((d) => d.device_group)
      ),
    [linked, filters.device_type]
  );

  // Another type: a group chosen for the old type would match nothing
  const handleFilterChange = (next) =>
    setFilters(next.device_type === filters.device_type ? next : { ...next, device_group: '' });

  // Data of the previous selection is not shown under a new source / destination
  const shown =
    analysis && analysis.source_ip === source && (analysis.target_ip || '') === target ? analysis : null;

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <label className={styles.picker}>
          <span>Source</span>
          <SelectComponent
            options={options}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            isClearable={false}
            filterOption={matchDevice}
            placeholder="Choose a device"
          />
        </label>
        <Button
          variant="secondary"
          className={styles.iconButton}
          onClick={() => {
            setSource(target);
            setTarget(source);
          }}
          disabled={!target}
          title="Swap source and destination"
          aria-label="Swap source and destination"
        >
          <Icon icon="mdi:swap-horizontal" width={18} height={18} />
        </Button>
        <label className={styles.picker}>
          <span>Destination</span>
          <SelectComponent
            options={options}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            filterOption={matchDevice}
            placeholder="All devices"
          />
        </label>
        {target && (
          <Button variant="secondary" className={styles.toolButton} onClick={() => setTarget('')}>
            <Icon icon="mdi:format-list-bulleted" width={16} height={16} />
            All devices
          </Button>
        )}
        <Button variant="secondary" className={styles.toolButton} onClick={() => setShowMap(true)}>
          <Icon icon="mdi:graph-outline" width={16} height={16} />
          Network map
        </Button>
        <div className={styles.updated}>
          <span>{shown ? `Updated ${formatTime(shown.generated_at, { seconds: true })}` : ''}</span>
          <Button
            variant="secondary"
            className={styles.iconButton}
            onClick={() => loadAnalysis()}
            disabled={!source || isLoading}
            title="Refresh now (it also refreshes every minute)"
            aria-label="Refresh"
          >
            <Icon icon="mdi:refresh" width={18} height={18} className={isLoading ? styles.spin : undefined} />
          </Button>
        </div>
      </div>

      {error && <div className={styles.error}>{error}{shown ? ' The last data is shown.' : ''}</div>}
      {!shown && (isLoading || !error) && (
        <div className={`${styles.panel} ${styles.center}`}>{isLoading ? 'Loading…' : 'Choose a source device.'}</div>
      )}
      {shown && target && <PathView analysis={shown} />}
      {shown && !target && (
        <DestinationList
          analysis={shown}
          filters={filters}
          onFilter={handleFilterChange}
          types={types}
          groups={groups}
          unlinked={devices.length - linked.length}
          onSelect={setTarget}
        />
      )}

      {showMap && (
        <OverallNetFlowModal
          onClose={() => setShowMap(false)}
          types={types}
          devices={linked}
          path={shown?.hops?.map((h) => h.ip_address) || []}
        />
      )}
    </div>
  );
};
