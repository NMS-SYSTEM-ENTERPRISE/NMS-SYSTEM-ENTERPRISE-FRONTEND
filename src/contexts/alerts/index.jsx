'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useDateRange } from '@/contexts/date-range';
import {
  acknowledgeAlert,
  getAlertFlaps,
  getAlerts,
  getAlertsOverview,
} from '@/networking/network-monitoring/network-monitoring-apis';
import { DEFAULT_ALERT_OVERVIEW_SECTIONS, FLAP_TAB } from '@/utils/constants/alerts';

export const AlertsContext = createContext(null);

const REFRESH_INTERVAL = 30000; // the alert engine checks the devices this often
const NO_ANSWER_MESSAGE = 'The server did not answer. The screen tries again by itself.';
const NO_FILTERS = { search: '', severity: null, status: null }; // status null: the default one

export const AlertsProvider = ({ children }) => {
  const isListOpen = usePathname() === '/alerts'; // not while one alert is open
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTab, setTab] = useState('metric');
  const [view, setView] = useState('overview');
  const { hasDateRange, timeParams } = useDateRange();
  // Now: the open alerts. In a date range: all alerts opened in it, whatever their status is now
  const defaultStatus = hasDateRange ? 'all' : 'active';
  const [filterState, setFilterState] = useState(NO_FILTERS);
  const filters = useMemo(
    () => ({ ...filterState, status: filterState.status || defaultStatus }),
    [filterState, defaultStatus]
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setPageSize] = useState(50);
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [openSections, setOpenSections] = useState(DEFAULT_ALERT_OVERVIEW_SECTIONS);
  // What was loaded, and for which request: data of another tab or page is never shown
  const [loaded, setLoaded] = useState({ key: null, overviewKey: null, overview: null, list: null, errorMessage: null });

  // Another date range starts at page 1
  const [pageTimeParams, setPageTimeParams] = useState(timeParams);
  if (pageTimeParams !== timeParams) {
    setPageTimeParams(timeParams);
    setCurrentPage(1);
  }

  const isFlap = activeTab === FLAP_TAB;
  const { search, severity, status } = filters;
  const overviewKey = JSON.stringify([activeTab, timeParams]);
  const key = JSON.stringify([overviewKey, search, severity, status, currentPage, itemsPerPage]);
  const latestKey = useRef(key);
  const listScroll = useRef({ key: null, top: 0 }); // to come back to the same row

  const refresh = useCallback(async () => {
    latestKey.current = key;
    try {
      const params = { page: currentPage, limit: itemsPerPage, search, timeParams };
      const [overview, list] = await Promise.all(
        isFlap
          ? [null, getAlertFlaps(params)]
          : [
              getAlertsOverview(activeTab, timeParams),
              getAlerts({
                ...params,
                source: activeTab,
                active: status === 'all' ? undefined : status === 'active',
                severity: status === 'active' ? severity : undefined, // cleared alerts have none
              }),
            ]
      );
      if (latestKey.current === key) setLoaded({ key, overviewKey, overview, list, errorMessage: null });
    } catch (error) {
      console.error('Failed to load the alerts:', error);
      // A failed refresh keeps what is on the screen
      if (latestKey.current === key) {
        const errorMessage = typeof error?.detail === 'string' ? error.detail : NO_ANSWER_MESSAGE;
        setLoaded((prev) => (prev.key === key && prev.list
          ? prev
          : { key, overviewKey, overview: null, list: null, errorMessage }));
      }
    }
  }, [key, overviewKey, activeTab, timeParams, isFlap, search, severity, status, currentPage, itemsPerPage]);

  // For after a save: the user can have changed the tab or the filters meanwhile
  const latestRefresh = useRef(refresh);
  useEffect(() => {
    latestRefresh.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!isListOpen) return undefined;
    refresh();
    const timer = setInterval(refresh, REFRESH_INTERVAL);
    return () => clearInterval(timer);
  }, [isListOpen, refresh]);

  const setFilters = useCallback((changes) => {
    setFilterState((prev) => ({
      ...prev, ...changes, ...(changes.status === defaultStatus && { status: null }),
    }));
    setCurrentPage(1);
  }, [defaultStatus]);

  const setActiveTab = useCallback((tab) => {
    setTab(tab);
    setFilterState(NO_FILTERS);
    setCurrentPage(1);
    setExpandedRows(new Set());
  }, []);

  const setItemsPerPage = useCallback((size) => {
    setPageSize(size);
    setCurrentPage(1);
  }, []);

  const handleAcknowledge = useCallback(
    async (alertId, acknowledged) => {
      try {
        await acknowledgeAlert(alertId, acknowledged);
        await latestRefresh.current();
      } catch (error) {
        console.error('Failed to acknowledge the alert:', error);
        toast.error('The alert could not be acknowledged');
      }
    },
    []
  );

  const toggleSection = useCallback((section) => {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }, []);

  const toggleRow = useCallback((id) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      isSidebarOpen, setIsSidebarOpen,
      activeTab, setActiveTab, isFlap,
      hasDateRange, defaultStatus,
      view, setView,
      filters, setFilters,
      showFilterSidebar, setShowFilterSidebar,
      currentPage, setCurrentPage, itemsPerPage, setItemsPerPage,
      expandedRows, toggleRow,
      openSections, toggleSection,
      // The numbers of the tab stay while another page or filter of it loads
      overview: loaded.overviewKey === overviewKey ? loaded.overview : null,
      list: loaded.key === key ? loaded.list : null,
      errorMessage: loaded.key === key ? loaded.errorMessage : null,
      listKey: key, listScroll,
      refresh, handleAcknowledge,
    }),
    [isSidebarOpen, activeTab, setActiveTab, isFlap, hasDateRange, defaultStatus, view, filters, setFilters,
      showFilterSidebar, currentPage, itemsPerPage, setItemsPerPage, expandedRows, toggleRow, openSections,
      toggleSection, loaded, overviewKey, key, refresh, handleAcknowledge]
  );

  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>;
};
