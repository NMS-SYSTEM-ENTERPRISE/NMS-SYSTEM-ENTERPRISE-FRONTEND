'use client';
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useDateRange } from '@/contexts/date-range';
import { getFlowFilters } from '@/networking/network-monitoring/network-monitoring-apis';

export const FlowContext = createContext();

const NO_OPTIONS = { eventSources: [], interfaces: [] };

export const FlowProvider = ({ children }) => {
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedEventSource, setEventSource] = useState('');
  const [selectedInterface, setSelectedInterface] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [filterOptions, setFilterOptions] = useState(NO_OPTIONS);
  const [refreshCount, setRefreshCount] = useState(0);

  const { hasDateRange, timeParams } = useDateRange();

  // Interfaces belong to a device: another device starts with all of them
  const setSelectedEventSource = useCallback((value) => {
    setEventSource(value);
    setSelectedInterface('');
  }, []);
  const refresh = useCallback(() => setRefreshCount((count) => count + 1), []);

  useEffect(() => {
    let isCurrent = true;
    getFlowFilters({ eventSource: selectedEventSource, ...timeParams })
      .then((options) => isCurrent && setFilterOptions(options))
      .catch((error) => console.error('Failed to load the flow filters', error));
    return () => { isCurrent = false; };
  }, [selectedEventSource, timeParams, refreshCount]);

  const value = useMemo(() => ({
    activeView,
    setActiveView,
    selectedEventSource,
    setSelectedEventSource,
    selectedInterface,
    setSelectedInterface,
    isSidebarOpen,
    setIsSidebarOpen,
    filterOptions,
    refreshCount,
    refresh,
    hasDateRange,
    timeParams,
    periodText: hasDateRange ? 'the selected period' : 'the last hour',
  }), [activeView, selectedEventSource, setSelectedEventSource, selectedInterface, isSidebarOpen, filterOptions, refreshCount, refresh, hasDateRange, timeParams]);

  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
};
