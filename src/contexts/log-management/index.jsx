'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LOG_FILTERS,
  LOG_EXPORT_PAGE_SIZE,
  buildLogFilterParams,
} from '@/utils/constants/log-management';
import { useDateRange } from '@/contexts/date-range';
import { fetchLogSourcesApi, fetchSyslogsApi } from '@/networking/network-monitoring/log-management-apis';
import { toast } from 'sonner';
import { dayKey } from '@/utils/time';

export const LogManagementContext = createContext(null);

const SEARCH_DEBOUNCE = 300; // ms without a key press before the server is asked
const REFRESH_INTERVAL = 30 * 1000; // ms

const toEvent = (log) => ({
  id: log.id,
  timestamp: log.timestamp,
  source: log.source_ip,
  category: log.category || 'Unknown',
  severity: log.severity_name,
  text: log.text,
  eventId: log.event_id,
  message: log.message, // as it was received
});

export const LogManagementProvider = ({ children }) => {
  const [activeView, setView] = useState('all');
  const [layoutView, setLayoutView] = useState('dashboard');
  const [searchQuery, setSearch] = useState('');
  const [ownFilters, setOwnFilters] = useState(DEFAULT_LOG_FILTERS);
  const { hasDateRange, from, to, startTime, endTime, setDays, clearDateRange } = useDateRange();
  // The date range of the top bar is the time range "Choose Dates"; without it the chosen time range applies
  const filters = useMemo(
    () => (hasDateRange
      ? { ...ownFilters, timeRange: 'dates', dateFrom: from, dateTo: to, startTime, endTime }
      : ownFilters),
    [ownFilters, hasDateRange, from, to, startTime, endTime]
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [expandedSections, setExpandedSections] = useState(() => new Set(['stats', 'trends', 'distribution']));
  const [selectedEvent, setSelectedEvent] = useState(null);

  const [events, setEvents] = useState([]);
  // Counts of every log that matches the filters, not only of this page
  const [summary, setSummary] = useState(null);
  const [sources, setSources] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  // What the logs on the screen belong to; different from the chosen filters or page = still loading
  const [loaded, setLoaded] = useState({ filters: null, page: null });
  const lastRequest = useRef(0);
  const fetchDelay = useRef(0); // ms
  const newestTimestamp = useRef(null); // of the first log of page 1

  const filterKey = JSON.stringify([filters, searchQuery, activeView]);
  const pageKey = `${page}/${pageSize}`;
  const shownLogs = useRef(null); // the filters and the page of the logs on the screen

  /** Returns false when the logs could not be loaded. The logs on the screen stay until new ones arrive. */
  const fetchLogs = useCallback(async ({ fresh = false } = {}) => {
    const request = ++lastRequest.current; // an older, slower answer must not replace a newer one
    setIsRefreshing(true);
    try {
      const params = buildLogFilterParams(filters, searchQuery, activeView);
      // Newer logs would move the rows to the next pages: these end where page 1 began
      if (page > 1 && newestTimestamp.current) params.timestamp_to = newestTimestamp.current;
      const result = await fetchSyslogsApi({ ...params, page, size: pageSize }, { fresh });
      if (request !== lastRequest.current) return true;
      if (page > 1 && result.data.length === 0) {
        setPage(1); // the page no longer exists
        return true;
      }
      if (page === 1) newestTimestamp.current = result.data[0]?.timestamp;
      setEvents(result.data.map(toEvent));
      // Unchanged numbers keep the same object, so the charts are not drawn again at every refresh
      setSummary((prev) => (JSON.stringify(prev) === JSON.stringify(result.summary) ? prev : result.summary));
      setHasFailed(false);
    } catch (error) {
      if (request !== lastRequest.current) return true;
      console.error('Failed to load logs', error);
      setHasFailed(true);
      if (shownLogs.current !== filterKey + pageKey) setEvents([]); // they belong to other filters or another page
      setLoaded({ filters: filterKey, page: pageKey });
      return false;
    } finally {
      if (request === lastRequest.current) setIsRefreshing(false);
    }
    shownLogs.current = filterKey + pageKey;
    setLoaded({ filters: filterKey, page: pageKey });
    return true;
  }, [filters, searchQuery, activeView, filterKey, page, pageSize, pageKey]);

  useEffect(() => {
    const first = setTimeout(() => fetchLogs(), fetchDelay.current);
    fetchDelay.current = 0;
    const refresh = setInterval(() => fetchLogs(), REFRESH_INTERVAL);
    return () => {
      clearTimeout(first);
      clearInterval(refresh);
    };
  }, [fetchLogs]);

  useEffect(() => {
    setPage(1);
  }, [startTime, endTime]);

  // Opened from Settings > Log Inventory: every stored log of that source
  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get('source');
    if (source) setOwnFilters((prev) => ({ ...prev, source, timeRange: 'all' }));
  }, []);

  // Other logs start at page 1 again
  const setActiveView = useCallback((view) => {
    setView(view);
    setPage(1);
  }, []);

  const setSearchQuery = useCallback((text) => {
    fetchDelay.current = SEARCH_DEBOUNCE;
    setSearch(text);
    setPage(1);
  }, []);

  const changePageSize = useCallback((size) => {
    setPageSize(size);
    setPage(1);
  }, []);

  useEffect(() => {
    fetchLogSourcesApi().then(setSources).catch((error) => console.error('Failed to load log sources', error));
  }, []);

  const refreshLogs = useCallback(async () => {
    if (!(await fetchLogs({ fresh: true }))) toast.error('The logs could not be loaded');
  }, [fetchLogs]);

  /** Every log that matches the filters, not only this page. */
  const fetchAllLogs = useCallback(async () => {
    // A fixed end: a log that arrives meanwhile would move the pages
    const params = { timestamp_to: new Date().toISOString() };
    Object.entries(buildLogFilterParams(filters, searchQuery, activeView)).forEach(([key, value]) => {
      if (value) params[key] = value;
    });
    const logsById = new Map(); // a server log stored meanwhile moves the others, so one can come twice
    let page = 1;
    let totalPages = 1;
    do {
      const result = await fetchSyslogsApi({ ...params, page, size: LOG_EXPORT_PAGE_SIZE });
      result.data.forEach((log) => logsById.set(log.id, toEvent(log)));
      totalPages = result.total_pages;
      page += 1;
    } while (page <= totalPages);
    return [...logsById.values()];
  }, [filters, searchQuery, activeView]);

  const toggleSection = useCallback((sectionId) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    if (key === 'dateFrom') setDays(value, to);
    else if (key === 'dateTo') setDays(from, value);
    else if (key === 'timeRange' && value === 'dates') {
      const today = dayKey(Date.now());
      setDays(today, today);
    } else {
      if (key === 'timeRange') clearDateRange();
      setOwnFilters((prev) => ({ ...prev, [key]: value }));
    }
    setPage(1);
  }, [from, to, setDays, clearDateRange]);

  const handleResetFilters = useCallback(() => {
    setOwnFilters(DEFAULT_LOG_FILTERS);
    clearDateRange();
    setSearch('');
    setPage(1);
  }, [clearDateRange]);

  const value = {
    activeView,
    setActiveView,
    layoutView,
    setLayoutView,
    searchQuery,
    setSearchQuery,
    filters,
    hasDateRange,
    handleFilterChange,
    handleResetFilters,
    isSidebarOpen,
    setIsSidebarOpen,
    showFilterSidebar,
    setShowFilterSidebar,
    expandedSections,
    toggleSection,
    selectedEvent,
    setSelectedEvent,
    events,
    summary,
    sources,
    isLoading: loaded.filters !== filterKey, // the skeleton: first load and new filters
    isPageLoading: loaded.page !== pageKey,
    isRefreshing,
    hasFailed,
    refreshLogs,
    page,
    setPage,
    pageSize,
    changePageSize,
    fetchAllLogs,
  };

  return (
    <LogManagementContext.Provider value={value}>{children}</LogManagementContext.Provider>
  );
};
