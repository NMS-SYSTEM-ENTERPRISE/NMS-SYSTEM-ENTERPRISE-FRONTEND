'use client';

import { createContext, useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { CATEGORY_CONFIGS } from '@/utils/constants/network-monitoring';
import { getProgressBarColor } from '@/utils/dummy-data/network-monitoring';
import { getAllDevices } from '@/networking/network-monitoring/network-monitoring-apis';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export const NetworkMonitoringContext = createContext(null);

// API status (the latest ping; UNKNOWN: never pinged) -> label
const STATUS_LABELS = { UP: 'Up', DOWN: 'Down', UNKNOWN: 'Unknown' };

const DEFAULT_CATEGORY = 'Network';

export const NetworkMonitoringProvider = ({ children }) => {
  // Category and group live in the URL (?category=CCTV&group=...), so the browser's back
  // from a device page, a reload or a shared link reopens the same list
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlCategory = searchParams.get('category');
  const activeCategory = CATEGORY_CONFIGS[urlCategory] ? urlCategory : DEFAULT_CATEGORY;
  const activeGroup = searchParams.get('group') || null;
  const setListView = useCallback(
    (category, group) => {
      const params = new URLSearchParams();
      if (category !== DEFAULT_CATEGORY) params.set('category', category);
      if (group) params.set('group', group);
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname]
  );
  // Groups per category, from the API's stats (the user's own group names)
  const [availableGroups, setAvailableGroups] = useState({});
  // Bumped after a device edit: reload without the loading skeleton and bypass the API cache
  const [reloadKey, setReloadKey] = useState(0);
  const freshReload = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [filters, setFilters] = useState({});

  // Real Data State
  const [devicesData, setDevicesData] = useState([]);
  const [groupCounts, setGroupCounts] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [metadata, setMetadata] = useState(null);

  const categories = useMemo(() => Object.keys(CATEGORY_CONFIGS), []);
  const currentConfig = CATEGORY_CONFIGS[activeCategory];

  useEffect(() => {
    // A new view (category, group, search, filters) shows the loader once; the 60 s refresh
    // runs in the background and swaps the rows in place when the answer arrives. Answers
    // for a view the user already left are dropped.
    let active = true;
    let inFlight = false;
    const fetchData = async (background = false) => {
      if (inFlight) return;
      inFlight = true;
      const fresh = freshReload.current;
      freshReload.current = false;
      if (!fresh && !background) setIsLoading(true);
      try {
        let apiCategory = activeCategory;
        if (activeCategory === 'Server & Apps') apiCategory = 'Server';
        else if (activeCategory === 'Network') apiCategory = 'Network Switch';

        const params = {
          category: apiCategory,
          device_group: activeGroup || undefined,
          search: searchQuery || filters?.search || undefined,
          status: filters?.status || undefined,
          tag: filters?.tag || undefined,
          paginated: true,
          limit: filters?.limit ? parseInt(filters.limit, 10) : 100,
          skip: filters?.skip ? parseInt(filters.skip, 10) : 0,
        };

        const devicesRes = await getAllDevices(params, { fresh });

        if (!active) return;
        const rawDevices = devicesRes.data || [];
        setMetadata({
          total: devicesRes.pagination?.total,
          pages: devicesRes.pagination?.pages,
          current_page: devicesRes.pagination?.current_page,
          stats: devicesRes.stats,
        });

        // Map backend API data to match frontend component expected props
        const mappedDevices = rawDevices.map(device => {
          const m = device.frontend_data.performance_metrics || {};
          const i = device.frontend_data.identity || {};
          const s = device.frontend_data.system_information || {};

          // Values the device did not report stay null (shown as '-'), never 0
          return {
            id: device.id,
            name: i.name || device.device_ip,
            description: i.description || '',
            ip: device.device_ip,
            status: STATUS_LABELS[device.status] || 'Unknown',
            type: s.device_type,
            category: s.device_category,
            nmsHost: Boolean(s.nms_host),
            uptime: s.uptime_days,
            latency: i.latency_ms,
            group: i.group || [],
            tags: i.tags || [],
            cpu: m.cpu_load_percent ?? null,
            memory: m.memory_consumption_percent ?? null,
            disk: m.disk_used_percent ?? null,
            bandwidthIn: m.total_bandwidth_in,
            bandwidthOut: m.total_bandwidth_out,
            bandwidthInBps: m.bandwidth_in_bps ?? null,
            bandwidthOutBps: m.bandwidth_out_bps ?? null,
            upsMetrics: device.frontend_data.ups_metrics || null,
          };
        });

        // Extract available groups if activeGroup is not set (so we have all groups for the category)
        if (!activeGroup) {
          if (devicesRes.stats && devicesRes.stats.by_device_group) {
            const uniqueGroups = new Set();
            const counts = {};
            devicesRes.stats.by_device_group.forEach(g => {
              if (g.device_group) {
                uniqueGroups.add(g.device_group);
                counts[g.device_group] = g.total;
              }
            });
            setAvailableGroups(prev => ({
              ...prev,
              [activeCategory]: Array.from(uniqueGroups).filter(Boolean)
            }));
            setGroupCounts(counts);
          } else {
            // Fallback to manual extraction from current page if stats are missing
            const uniqueGroups = new Set();
            const counts = {};
            mappedDevices.forEach(d => {
              if (d.group && Array.isArray(d.group)) {
                d.group.forEach(g => {
                  if (g) {
                    uniqueGroups.add(g);
                    counts[g] = (counts[g] || 0) + 1;
                  }
                });
              } else if (d.type) {
                uniqueGroups.add(d.type);
                counts[d.type] = (counts[d.type] || 0) + 1;
              }
            });
            setAvailableGroups(prev => ({
              ...prev,
              [activeCategory]: Array.from(uniqueGroups).filter(Boolean)
            }));
            setGroupCounts(counts);
          }
        }

        setDevicesData(mappedDevices);
      } catch (error) {
        // A failed refresh keeps the rows on screen
        if (active) console.error("Failed to fetch network monitoring data:", error);
      } finally {
        inFlight = false;
        if (active) setIsLoading(false);
      }
    };

    fetchData();
    // Live list: refresh every 60 s in the background (the API keeps open views cached and fresh)
    const interval = setInterval(() => fetchData(true), 60000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [activeCategory, activeGroup, searchQuery, filters, reloadKey]);

  const refreshDevices = useCallback(() => {
    freshReload.current = true;
    setReloadKey((k) => k + 1);
  }, []);

  const filteredData = useMemo(() => {
    return devicesData;
  }, [devicesData]);

  const handleCloseFilterSidebar = useCallback(() => {
    setShowFilterSidebar(false);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters({});
    setSearchQuery('');
    setListView(activeCategory, null);
  }, [setListView, activeCategory]);

  const handleCategoryChange = useCallback((newCategory) => {
    setListView(newCategory, null);
    setSearchQuery('');
    setFilters(prev => ({ ...prev, search: undefined, skip: 0 }));
  }, [setListView]);

  const handleGroupChange = useCallback((newGroup) => {
    setListView(activeCategory, newGroup);
    setSearchQuery('');
    setFilters(prev => ({ ...prev, search: undefined, skip: 0 }));
  }, [setListView, activeCategory]);

  const dynamicMetadata = useMemo(() => {
    if (!metadata) return null;
    if (activeGroup && filteredData.length !== devicesData.length) {
      return {
        ...metadata,
        total: filteredData.length,
        pages: 1
      };
    }
    return metadata;
  }, [metadata, activeGroup, filteredData, devicesData]);

  const value = {
    activeCategory,
    setActiveCategory: handleCategoryChange,
    activeGroup,
    setActiveGroup: handleGroupChange,
    availableGroups,
    searchQuery,
    setSearchQuery,
    showFilterSidebar,
    setShowFilterSidebar,
    isCollapsed,
    setIsCollapsed,
    filters,
    setFilters,
    categories,
    currentConfig,
    filteredData,
    metadata: dynamicMetadata,
    isLoading,
    groupCounts,
    getProgressBarColor,
    handleCloseFilterSidebar,
    handleResetFilters,
    refreshDevices,
  };

  return (
    <NetworkMonitoringContext.Provider value={value}>{children}</NetworkMonitoringContext.Provider>
  );
};
