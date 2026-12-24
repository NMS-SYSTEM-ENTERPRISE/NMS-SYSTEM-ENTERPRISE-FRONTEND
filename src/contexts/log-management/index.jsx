'use client';

import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_LOG_FILTERS,
  LOG_EXPORT_PAGE,
  logFilterParams,
} from '@/utils/constants/log-management';
import { fetchLogSourcesApi, fetchSyslogsApi } from '@/networking/network-monitoring/log-management-apis';
import { toast } from 'sonner';

export const LogManagementContext = createContext(null);

const TYPING_PAUSE = 300; // ms without a key press before the server is asked
const REFRESH_EVERY = 30 * 1000;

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
  const [filters, setFilters] = useState(DEFAULT_LOG_FILTERS);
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
  const typingPause = useRef(0);
  const newestLog = useRef(null); // the time of the first log of page 1

  const filterKey = JSON.stringify([filters, searchQuery, activeView]);
  const pageKey = `${page}/${pageSize}`;
  const loadedFilters = useRef(null);

  /** Returns false when the logs could not be loaded. The logs on the screen stay until new ones arrive. */
  const fetchLogs = useCallback(async () => {
    const request = ++lastRequest.current; // an older, slower answer must not replace a newer one
    setIsRefreshing(true);
    try {
      const params = logFilterParams(filters, searchQuery, activeView);
      // Newer logs would move the rows to the next pages: these end where page 1 began
      if (page > 1 && newestLog.current) params.timestamp_to = newestLog.current;
      const result = await fetchSyslogsApi({ ...params, page, size: pageSize });
      if (request !== lastRequest.current) return true;
      if (page > 1 && result.data.length === 0) {
        setPage(1); // the page no longer exists
        return true;
      }
      if (page === 1) newestLog.current = result.data[0]?.timestamp;
      setEvents(result.data.map(toEvent));
      // Unchanged numbers keep the same object, so the charts are not drawn again at every refresh
      setSummary((prev) => (JSON.stringify(prev) === JSON.stringify(result.summary) ? prev : result.summary));
      setHasFailed(false);
    } catch (error) {
      if (request !== lastRequest.current) return true;
      console.error('Failed to load logs', error);
      setHasFailed(true);
      if (loadedFilters.current !== filterKey) setEvents([]); // they belong to other filters
      setLoaded({ filters: filterKey, page: pageKey });
      return false;
    } finally {
      if (request === lastRequest.current) setIsRefreshing(false);
    }
    loadedFilters.current = filterKey;
    setLoaded({ filters: filterKey, page: pageKey });
    return true;
  }, [filters, searchQuery, activeView, filterKey, page, pageSize, pageKey]);

  useEffect(() => {
    const first = setTimeout(fetchLogs, typingPause.current);
    typingPause.current = 0;
    const refresh = setInterval(fetchLogs, REFRESH_EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(refresh);
    };
  }, [fetchLogs]);

  // Other logs start at page 1 again
  const setActiveView = useCallback((view) => {
    setView(view);
    setPage(1);
  }, []);

  const setSearchQuery = useCallback((text) => {
    typingPause.current = TYPING_PAUSE;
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
    if (!(await fetchLogs())) toast.error('The logs could not be loaded');
  }, [fetchLogs]);

  /** Every log that matches the filters, not only this page. */
  const fetchAllLogs = useCallback(async () => {
    // A fixed end: a log that arrives meanwhile would move the pages
    const params = { timestamp_to: new Date().toISOString() };
    Object.entries(logFilterParams(filters, searchQuery, activeView)).forEach(([key, value]) => {
      if (value) params[key] = value;
    });
    const found = [];
    let page = 1;
    let pages = 1;
    do {
      const result = await fetchSyslogsApi({ ...params, page, size: LOG_EXPORT_PAGE });
      found.push(...result.data.map(toEvent));
      pages = result.total_pages;
      page += 1;
    } while (page <= pages);
    return found;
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
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_LOG_FILTERS);
    setSearch('');
    setPage(1);
  }, []);

  const value = {
    activeView,
    setActiveView,
    layoutView,
    setLayoutView,
    searchQuery,
    setSearchQuery,
    filters,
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
