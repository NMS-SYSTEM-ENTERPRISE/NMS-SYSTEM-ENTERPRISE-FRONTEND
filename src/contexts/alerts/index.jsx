'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  acknowledgeAlert,
  getAlertFlaps,
  getAlerts,
  getAlertsOverview,
} from '@/networking/network-monitoring/network-monitoring-apis';
import { DEFAULT_ALERT_OVERVIEW_SECTIONS, FLAP_TAB } from '@/utils/constants/alerts';

export const AlertsContext = createContext(null);

const REFRESH_EVERY = 30000; // the alert engine checks the devices this often

export const AlertsProvider = ({ children }) => {
  const isListOpen = usePathname() === '/alerts'; // not while one alert is open
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTab, setTab] = useState('metric');
  const [view, setView] = useState('overview');
  const [filters, setFilterState] = useState({ search: '', severity: null, status: 'active' });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setPageSize] = useState(50);
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [openSections, setOpenSections] = useState(DEFAULT_ALERT_OVERVIEW_SECTIONS);
  // What was loaded, and for which request: data of another tab or page is never shown
  const [loaded, setLoaded] = useState({ key: null, overview: null, list: null, failed: false });

  const isFlap = activeTab === FLAP_TAB;
  const { search, severity, status } = filters;
  const key = JSON.stringify([activeTab, search, severity, status, currentPage, itemsPerPage]);
  const latestKey = useRef(key);
  const listScroll = useRef({ key: null, top: 0 }); // to come back to the same row

  const refresh = useCallback(async () => {
    latestKey.current = key;
    try {
      const page = { page: currentPage, limit: itemsPerPage, search };
      const [overview, list] = await Promise.all(
        isFlap
          ? [null, getAlertFlaps(page)]
          : [
              getAlertsOverview(activeTab),
              getAlerts({
                ...page,
                source: activeTab,
                active: status === 'all' ? undefined : status === 'active',
                severity: status === 'active' ? severity : undefined, // cleared alerts have none
              }),
            ]
      );
      if (latestKey.current === key) setLoaded({ key, overview, list, failed: false });
    } catch (error) {
      console.error('Failed to load the alerts:', error);
      // A failed refresh keeps what is on the screen
      if (latestKey.current === key) {
        setLoaded((old) => (old.key === key && old.list ? old : { key, overview: null, list: null, failed: true }));
      }
    }
  }, [key, activeTab, isFlap, search, severity, status, currentPage, itemsPerPage]);

  useEffect(() => {
    if (!isListOpen) return undefined;
    refresh();
    const timer = setInterval(refresh, REFRESH_EVERY);
    return () => clearInterval(timer);
  }, [isListOpen, refresh]);

  const setFilters = useCallback((changes) => {
    setFilterState((old) => ({ ...old, ...changes }));
    setCurrentPage(1);
  }, []);

  const setActiveTab = useCallback((tab) => {
    setTab(tab);
    setFilterState({ search: '', severity: null, status: 'active' });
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
        await refresh();
      } catch (error) {
        console.error('Failed to acknowledge the alert:', error);
        toast.error('The alert could not be acknowledged');
      }
    },
    [refresh]
  );

  const toggleSection = useCallback((section) => {
    setOpenSections((old) => ({ ...old, [section]: !old[section] }));
  }, []);

  const toggleRow = useCallback((id) => {
    setExpandedRows((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      isSidebarOpen, setIsSidebarOpen,
      activeTab, setActiveTab, isFlap,
      view, setView,
      filters, setFilters,
      showFilterSidebar, setShowFilterSidebar,
      currentPage, setCurrentPage, itemsPerPage, setItemsPerPage,
      expandedRows, toggleRow,
      openSections, toggleSection,
      // The numbers of the tab stay while another page or filter of it loads
      overview: loaded.key && JSON.parse(loaded.key)[0] === activeTab ? loaded.overview : null,
      list: loaded.key === key ? loaded.list : null,
      hasFailed: loaded.key === key && loaded.failed,
      listKey: key, listScroll,
      refresh, handleAcknowledge,
    }),
    [isSidebarOpen, activeTab, setActiveTab, isFlap, view, filters, setFilters, showFilterSidebar, currentPage,
      itemsPerPage, setItemsPerPage, expandedRows, toggleRow, openSections, toggleSection, loaded, key, refresh,
      handleAcknowledge]
  );

  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>;
};
