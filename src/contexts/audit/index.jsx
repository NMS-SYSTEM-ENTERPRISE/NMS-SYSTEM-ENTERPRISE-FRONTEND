'use client';

import { createContext, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { useDateRange } from '@/contexts/date-range';
import {
  DEFAULT_AUDIT_EXPANDED_SECTIONS,
  DEFAULT_AUDIT_FILTERS,
  DEFAULT_AUDIT_VIEW,
  buildAuditFilterParams,
  describeEvent,
  formatModuleName,
} from '@/utils/constants/audit';
import { getAuditLogsApi, getAuditAnalyticsApi } from '@/networking/settings/system/audit-logs/audit-apis';
import { formatDayTime } from '@/utils/time';

export const AuditContext = createContext(null);

const SEARCH_DEBOUNCE_MS = 300; // ms without a key press before the server is asked
const EXPORT_PAGE_SIZE = 500; // the most entries the server sends at once

const mapLogToEvent = (item) => {
  return {
    id: String(item.id),
    operationType: item.action,
    message: describeEvent(item),
    module: formatModuleName(item.module),
    user: item.username || item.user_id || 'System',
    timestamp: formatDayTime(item.timestamp, { seconds: true }),
    status: item.status_code >= 400 ? 'Failed' : 'Success',
    statusText: `${item.status_code >= 400 ? 'Failed' : 'Success'} (${item.status_code ?? 'no answer code'})`,
    remoteIp: item.ip_address || 'N/A',
    details: item.details || {}
  };
};

export const AuditProvider = ({ children }) => {
  const [activeView, setActiveView] = useState(DEFAULT_AUDIT_VIEW);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [showActionSidebar, setShowActionSidebar] = useState(false);
  const [activeActionTab, setActiveActionTab] = useState('details');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [expandedSections, setExpandedSections] = useState(
    () => new Set(DEFAULT_AUDIT_EXPANDED_SECTIONS)
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_AUDIT_FILTERS);
  const dateRange = useDateRange();
  const { hasDateRange, from, to, setDays, clearDateRange } = dateRange;

  const [auditEvents, setAuditEvents] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);
  const [totalEvents, setTotalEvents] = useState(0);

  const lastRequest = useRef(0);

  const filterParams = useMemo(
    () => buildAuditFilterParams(filters, searchQuery, dateRange),
    [filters, searchQuery, dateRange]
  );
  const hasFilters = Object.values(filterParams).some(Boolean);

  /** quiet: keep the table on the screen while loading. Returns true when the logs were loaded. */
  const fetchAuditLogs = useCallback(async ({ quiet = false } = {}) => {
    const request = ++lastRequest.current; // an older, slower answer must not replace a newer one
    try {
      if (!quiet) setLoading(true);
      setError(null);
      const apiParams = {
        page: currentPage,
        limit: itemsPerPage,
        ...filterParams,
      };

      const data = await getAuditLogsApi(apiParams);
      if (request !== lastRequest.current) return;
      setAuditEvents((data.items || []).map(mapLogToEvent));
      setTotalEvents(data.total_logs || 0);

      try {
        const analytics = await getAuditAnalyticsApi(filterParams);
        if (request !== lastRequest.current) return;
        // Unchanged numbers keep the same object, so the charts are not drawn again at every refresh
        setAnalyticsData((prev) => (JSON.stringify(prev) === JSON.stringify(analytics) ? prev : analytics));
      } catch (analyticsErr) {
        console.error('Failed to load audit analytics', analyticsErr);
      }
      return true;
    } catch (err) {
      if (request !== lastRequest.current) return;
      console.error('Failed to load audit logs', err);
      if (!quiet) {
        // The entries on the screen can belong to another period or filter
        setAuditEvents([]);
        setTotalEvents(0);
        setError(typeof err?.detail === 'string' ? err.detail : 'The activity logs could not be loaded');
      }
      return false;
    } finally {
      if (request === lastRequest.current) setLoading(false);
    }
  }, [filterParams, currentPage, itemsPerPage]);

  useEffect(() => {
    const timer = setTimeout(() => fetchAuditLogs(), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [fetchAuditLogs]);

  /** Every entry that matches the filters, not only the page on the screen. */
  const fetchAllAuditEvents = useCallback(async () => {
    const eventsById = new Map(); // by id: a new entry moves the others, so one can come twice
    let page = 1;
    let totalPages = 1;
    do {
      const data = await getAuditLogsApi({ ...filterParams, page, limit: EXPORT_PAGE_SIZE });
      (data.items || []).forEach((item) => eventsById.set(item.id, mapLogToEvent(item)));
      totalPages = data.total_pages;
      page += 1;
    } while (page <= totalPages);
    return [...eventsById.values()];
  }, [filterParams]);

  // Reset to page 1 when filters, search, date range or itemsPerPage change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterParams, itemsPerPage]);

  const toggleSection = useCallback((sectionId) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_AUDIT_FILTERS);
    setSearchQuery('');
    clearDateRange();
  }, [clearDateRange]);

  const handleFilterChange = useCallback((key, value) => {
    if (key === 'search') setSearchQuery(value); // the same search as in the header
    else if (key === 'startDate') setDays(value, to);
    else if (key === 'endDate') setDays(from, value);
    else setFilters((prev) => ({ ...prev, [key]: value }));
  }, [from, to, setDays]);

  /** From a number on the overview to the events behind it. */
  const showEvents = useCallback((status) => {
    setFilters((prev) => ({ ...prev, status }));
    setActiveView('events');
  }, []);

  const handleOpenActionSidebar = useCallback((tab, event = null) => {
    setActiveActionTab(tab);
    if (event) {
      setSelectedEvent(event);
    }
    setShowActionSidebar(true);
  }, []);

  const value = {
    activeView,
    setActiveView,
    searchQuery,
    setSearchQuery,
    showFilterSidebar,
    setShowFilterSidebar,
    showActionSidebar,
    setShowActionSidebar,
    activeActionTab,
    selectedEvent,
    setSelectedEvent,
    expandedSections,
    toggleSection,
    isSidebarOpen,
    setIsSidebarOpen,
    filters: { ...filters, startDate: from, endDate: to },
    hasFilters,
    hasDateRange,
    handleResetFilters,
    handleFilterChange,
    showEvents,
    handleOpenActionSidebar,
    auditEvents,
    analyticsData,
    loading,
    error,
    fetchAuditLogs,
    fetchAllAuditEvents,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    totalEvents,
  };

  return <AuditContext.Provider value={value}>{children}</AuditContext.Provider>;
};
