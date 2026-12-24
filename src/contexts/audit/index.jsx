'use client';

import { createContext, useCallback, useState, useEffect, useRef } from 'react';
import {
  DEFAULT_AUDIT_EXPANDED_SECTIONS,
  DEFAULT_AUDIT_FILTERS,
  DEFAULT_AUDIT_VIEW,
  auditFilterParams,
  describeEvent,
  moduleLabel,
} from '@/utils/constants/audit';
import { getAuditLogs, getAuditAnalytics } from '@/networking/settings/system/audit-logs/audit-apis';

export const AuditContext = createContext(null);

const TYPING_PAUSE = 300; // ms without a key press before the server is asked
const EXPORT_PAGE = 500; // the most entries the server sends at once

const toEvent = (item) => {
  // The timestamp already includes a timezone offset (e.g., +05:30).
  // Adding 'Z' makes it invalid. Let the browser parse it natively.
  const dateObj = new Date(item.timestamp);
  const formattedTime = isNaN(dateObj)
    ? item.timestamp
    : dateObj.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });

  return {
    id: String(item.id),
    operationType: item.action,
    message: describeEvent(item),
    module: moduleLabel(item.module),
    user: item.username || item.user_id || 'System',
    timestamp: formattedTime,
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

  const [auditEvents, setAuditEvents] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);
  const [totalEvents, setTotalEvents] = useState(0);

  const lastRequest = useRef(0);

  /** quiet: keep the table on the screen while loading. Returns true when the logs were loaded. */
  const fetchAuditLogs = useCallback(async ({ quiet = false } = {}) => {
    const request = ++lastRequest.current; // an older, slower answer must not replace a newer one
    try {
      if (!quiet) setLoading(true);
      setError(null);
      const filterParams = auditFilterParams(filters, searchQuery);
      const apiParams = {
        page: currentPage,
        limit: itemsPerPage,
        ...filterParams,
      };

      const data = await getAuditLogs(apiParams);
      if (request !== lastRequest.current) return;
      setAuditEvents((data.items || []).map(toEvent));
      setTotalEvents(data.total_logs || 0);

      try {
        const analytics = await getAuditAnalytics(filterParams);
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
      if (!quiet) setError('The activity logs could not be loaded');
      return false;
    } finally {
      if (request === lastRequest.current) setLoading(false);
    }
  }, [filters, currentPage, itemsPerPage, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => fetchAuditLogs(), TYPING_PAUSE);
    return () => clearTimeout(timer);
  }, [fetchAuditLogs]);

  /** Every entry that matches the filters, not only the page on the screen. */
  const fetchAllAuditEvents = useCallback(async () => {
    const filterParams = auditFilterParams(filters, searchQuery);
    const found = new Map(); // by id: a new entry moves the others, so one can come twice
    let page = 1;
    let pages = 1;
    do {
      const data = await getAuditLogs({ ...filterParams, page, limit: EXPORT_PAGE });
      (data.items || []).forEach((item) => found.set(item.id, toEvent(item)));
      pages = data.total_pages;
      page += 1;
    } while (page <= pages);
    return [...found.values()];
  }, [filters, searchQuery]);

  // Reset to page 1 when filters, search, or itemsPerPage change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters, searchQuery, itemsPerPage]);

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
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    if (key === 'search') setSearchQuery(value); // the same search as in the header
    else setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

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
    filters,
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
