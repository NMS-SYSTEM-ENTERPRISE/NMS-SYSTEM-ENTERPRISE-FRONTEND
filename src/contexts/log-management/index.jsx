'use client';

import { createContext, useCallback, useMemo, useRef, useState, useEffect } from 'react';
import {
  DEFAULT_LOG_EXPANDED_SECTIONS,
  DEFAULT_LOG_FILTERS,
  DEFAULT_LOG_VIEW,
  LOG_PAGE_SIZE,
  LOG_MAX_ROWS,
  getLogTimeStart,
} from '@/utils/constants/log-management';
import { fetchSyslogsApi } from '@/networking/network-monitoring/log-management-apis';
import { toast } from 'sonner';

// Category the syslog receiver gives to messages of network devices
const NETWORK_CATEGORY = 'Network Device';

export const LogManagementContext = createContext(null);

export const LogManagementProvider = ({ children }) => {
  const [activeView, setActiveView] = useState('all');
  const [layoutView, setLayoutView] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [expandedSections, setExpandedSections] = useState(
    () => new Set(DEFAULT_LOG_EXPANDED_SECTIONS)
  );
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [showWidgetSidebar, setShowWidgetSidebar] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showEventDetail, setShowEventDetail] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_LOG_FILTERS);

  const [syslogs, setSyslogs] = useState([]);
  // Counts of every message that matches the filters, not only of the loaded rows
  const [summary, setSummary] = useState(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const lastRequest = useRef(0);
  const [isLoading, setIsLoading] = useState(false);

  const fetchLogs = useCallback(
    async (size) => {
      const request = ++lastRequest.current;
      try {
        const response = await fetchSyslogsApi({
          search: searchQuery || undefined,
          severity: filters.severity || undefined,
          kind: activeView === 'all' ? undefined : activeView,
          timestamp_from: getLogTimeStart(filters.timeRange),
          page: 1,
          size,
        });
        // An answer that arrives after a newer request was sent is out of date
        if (request !== lastRequest.current) return;
        const result = response.summary ? response : response.data;
        setSyslogs(result.data || []);
        setSummary(result.summary);
      } catch (error) {
        if (request !== lastRequest.current) return;
        console.error('Error fetching logs:', error);
        toast.error('Failed to load logs');
      } finally {
        if (request === lastRequest.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [searchQuery, filters.severity, filters.timeRange, activeView]
  );

  const loadSyslogs = useCallback(() => {
    setIsLoading(true);
    return fetchLogs(LOG_PAGE_SIZE);
  }, [fetchLogs]);

  const loadMore = useCallback(() => {
    setIsLoadingMore(true);
    return fetchLogs(Math.min(syslogs.length + LOG_PAGE_SIZE, LOG_MAX_ROWS));
  }, [fetchLogs, syslogs.length]);

  useEffect(() => {
    loadSyslogs();
  }, [loadSyslogs]);

  const displayedEvents = useMemo(
    () =>
      syslogs
        .map((log) => ({
          id: log.id,
          timestamp: log.timestamp,
          source: log.source_ip,
          category: log.category || 'System',
          severity: log.severity_name?.toLowerCase() || 'info',
          message: log.message,
          type: log.category === NETWORK_CATEGORY ? 'Network Log' : 'Syslog',
        }))
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [syslogs]
  );

  const toggleSection = useCallback((sectionId) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);

  const handleEventClick = useCallback((event) => {
    setSelectedEvent(event);
    setShowEventDetail(true);
  }, []);

  const closeEventDetail = useCallback(() => {
    setShowEventDetail(false);
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters({ ...DEFAULT_LOG_FILTERS, severity: '', timeRange: 'today' });
  }, []);

  const value = {
    activeView,
    setActiveView,
    layoutView,
    setLayoutView,
    searchQuery,
    setSearchQuery,
    isSidebarOpen,
    setIsSidebarOpen,
    expandedSections,
    toggleSection,
    showFilterSidebar,
    setShowFilterSidebar,
    showWidgetSidebar,
    setShowWidgetSidebar,
    selectedEvent,
    showEventDetail,
    handleEventClick,
    closeEventDetail,
    filters,
    setFilters,
    handleFilterChange,
    handleResetFilters,
    displayedEvents,
    summary,
    loadSyslogs,
    loadMore,
    isLoadingMore,
    isLoading,
  };

  return (
    <LogManagementContext.Provider value={value}>{children}</LogManagementContext.Provider>
  );
};
