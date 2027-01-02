'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useDateRange } from '@/contexts/date-range';
import { useTrapQuery } from '@/hooks/trap-explorer/useTrapQuery';
import { DEFAULT_TRAP_FILTERS } from '@/utils/constants/trap-explorer';
import { acknowledgeTrap, TRAPS_WEBSOCKET_URL } from '@/networking/network-monitoring/network-monitoring-apis';
import { openStream } from '@/services/live-stream';

export const TrapExplorerContext = createContext(null);

const MAX_LIVE_TRAPS = 100;
const REFRESH_DELAY = 1000; // a burst of traps reloads the lists once
const RECONNECT_DELAY = 5000;
const LOGIN_ENDED = 1008; // the close code of the server

export const TrapExplorerProvider = ({ children }) => {
  const { hasDateRange, timeParams } = useDateRange();
  const [viewMode, setViewMode] = useState('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState(DEFAULT_TRAP_FILTERS);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [showLiveViewer, setShowLiveViewer] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedTrapForHistory, setSelectedTrapForHistory] = useState(null);
  const [expandedTrapIds, setExpandedTrapIds] = useState(new Set());
  const [refreshKey, setRefreshKey] = useState(0); // every list of the screen reloads when it changes
  const [listKey, setListKey] = useState(0); // the same for the list with pages
  const [liveTraps, setLiveTraps] = useState([]);
  const [isLive, setIsLive] = useState(false);

  const query = useMemo(
    () => ({ ...filters, ...timeParams, search: searchQuery, page: currentPage, limit: itemsPerPage }),
    [filters, timeParams, searchQuery, currentPage, itemsPerPage]
  );
  const trapList = useTrapQuery(query, listKey);
  const isFirstPage = useRef(true);
  useEffect(() => {
    isFirstPage.current = currentPage === 1;
  }, [currentPage]);
  const refreshPanels = useCallback(() => setRefreshKey((key) => key + 1), []);
  const refreshList = useCallback(() => setListKey((key) => key + 1), []);
  const refresh = useCallback(() => {
    refreshPanels();
    refreshList();
  }, [refreshPanels, refreshList]);

  useEffect(() => {
    setCurrentPage(1);
  }, [timeParams]);

  // The one live stream of the screen; it reconnects by itself
  const refreshTimer = useRef(null);
  useEffect(() => {
    if (!TRAPS_WEBSOCKET_URL) return undefined;
    let stream;
    let retry;
    let closed = false;
    let failures = 0; // closed or refused connections since the last good one
    const reload = () => {
      refreshPanels();
      if (isFirstPage.current) refreshList(); // on the other pages the rows would move while the user reads
    };
    const connect = () => {
      stream = openStream(TRAPS_WEBSOCKET_URL);
      stream.onopen = () => {
        setIsLive(true);
        if (failures) reload(); // the traps that came without a connection
        failures = 0;
      };
      stream.onmessage = (event) => {
        const trap = JSON.parse(event.data);
        if (trap.event !== 'trap_received') return;
        setLiveTraps((traps) => [...traps.slice(1 - MAX_LIVE_TRAPS), { ...trap, key: `${trap.id}-${trap.count}` }]);
        refreshTimer.current ??= setTimeout(() => {
          refreshTimer.current = null;
          reload();
        }, REFRESH_DELAY);
      };
      stream.onclose = ({ code }) => {
        if (closed) return;
        setIsLive(false);
        failures += 1;
        // The login can have ended: then the answer to this request opens the login page. Not at every try
        if (code === LOGIN_ENDED || failures === 2) refresh();
        retry = setTimeout(connect, RECONNECT_DELAY);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
      stream.close();
    };
  }, [refreshPanels, refreshList, refresh]);

  // A new filter or search starts at the first page
  const changeFilters = useCallback((changes) => {
    setFilters((current) => ({ ...current, ...changes }));
    setCurrentPage(1);
  }, []);
  const changeSearch = useCallback((text) => {
    setSearchQuery(text.trim());
    setCurrentPage(1);
  }, []);
  const changePageSize = useCallback((size) => {
    setItemsPerPage(size);
    setCurrentPage(1);
  }, []);
  const resetFilters = useCallback(() => {
    changeFilters(DEFAULT_TRAP_FILTERS);
    changeSearch('');
  }, [changeFilters, changeSearch]);

  const toggleTrapExpanded = useCallback((id) => {
    setExpandedTrapIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const handleAcknowledge = useCallback(async (id) => {
    try {
      await acknowledgeTrap(id, true);
      refresh();
    } catch {
      toast.error('The trap could not be acknowledged');
    }
  }, [refresh]);

  const value = {
    hasDateRange, timeParams,
    viewMode, setViewMode,
    searchQuery, changeSearch,
    filters, changeFilters, resetFilters,
    currentPage, setCurrentPage, itemsPerPage, changePageSize,
    showFilterSidebar, setShowFilterSidebar,
    showLiveViewer, setShowLiveViewer,
    isSidebarOpen, setIsSidebarOpen,
    selectedTrapForHistory, setSelectedTrapForHistory,
    expandedTrapIds, toggleTrapExpanded,
    trapList, refresh, refreshKey,
    liveTraps, isLive,
    handleAcknowledge,
  };

  return <TrapExplorerContext.Provider value={value}>{children}</TrapExplorerContext.Provider>;
};
