'use client';
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDateRange } from '@/contexts/date-range';
import { getFlowFilters } from '@/networking/network-monitoring/network-monitoring-apis';

export const FlowContext = createContext();

const NO_OPTIONS = { eventSources: [], interfaces: [] };
const ALL = { value: '', label: '' };

const findOption = (options, value) => options.find((option) => option.value === value) || ALL;

/** The selected device or interface stays in the list when it sent nothing in the period. */
const includeSelected = (options, selected) =>
  (!selected.value || options.some(({ value }) => value === selected.value) ? options : [...options, selected]);

export const FlowProvider = ({ children }) => {
  const [activeView, setActiveView] = useState('dashboard');
  const [eventSourceOption, setEventSourceOption] = useState(ALL);
  const [interfaceOption, setInterfaceOption] = useState(ALL);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loadedOptions, setLoadedOptions] = useState(NO_OPTIONS);
  const [refreshCount, setRefreshCount] = useState(0);

  const { hasDateRange, timeParams } = useDateRange();
  const selectedEventSource = eventSourceOption.value;
  const selectedInterface = interfaceOption.value;
  const filterOptions = useMemo(() => ({
    eventSources: includeSelected(loadedOptions.eventSources, eventSourceOption),
    interfaces: includeSelected(loadedOptions.interfaces, interfaceOption),
  }), [loadedOptions, eventSourceOption, interfaceOption]);

  // Interfaces belong to a device: another device starts with all of them
  const setSelectedEventSource = useCallback((value) => {
    setEventSourceOption(findOption(filterOptions.eventSources, value));
    setInterfaceOption(ALL);
  }, [filterOptions]);
  const setSelectedInterface = useCallback((value) => {
    setInterfaceOption(findOption(filterOptions.interfaces, value));
  }, [filterOptions]);
  const refresh = useCallback(() => setRefreshCount((count) => count + 1), []);

  const lastRefresh = useRef(0);
  useEffect(() => {
    let isCurrent = true;
    const fresh = lastRefresh.current !== refreshCount;
    lastRefresh.current = refreshCount;
    getFlowFilters({ eventSource: selectedEventSource, ...timeParams }, { fresh })
      .then((options) => isCurrent && setLoadedOptions(options))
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
  }), [activeView, selectedEventSource, setSelectedEventSource, selectedInterface, setSelectedInterface, isSidebarOpen, filterOptions, refreshCount, refresh, hasDateRange, timeParams]);

  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
};
