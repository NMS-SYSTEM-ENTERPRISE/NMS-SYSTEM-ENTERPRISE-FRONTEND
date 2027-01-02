'use client';

import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { getSloPortfolio } from '@/networking/network-monitoring/network-monitoring-apis';
import { PAGE_SIZE_OPTIONS } from '@/utils/constants/service-level';
import { DEFAULT_SLO_FILTERS } from '@/utils/constants/slo';

/** The device types with their groups, as the SLOs have them. */
const getDeviceTypes = (slos) => {
  const available = slos.filter((slo) => slo.sloType === 'Availability' && slo.deviceType && !slo.deviceIp);
  return available
    .filter((slo) => !slo.deviceGroup)
    .map((slo) => ({
      name: slo.deviceType,
      devices: slo.monitorCount,
      groups: available
        .filter((other) => other.deviceGroup && other.deviceType === slo.deviceType)
        .map((other) => ({ name: other.deviceGroup, devices: other.monitorCount })),
    }));
};

export const SloContext = createContext(null);

export const SloProvider = ({ children }) => {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [viewMode, setViewMode] = useState('table');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(DEFAULT_SLO_FILTERS);
  const [showActionSidebar, setShowActionSidebar] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(PAGE_SIZE_OPTIONS[0]);

  // The list on screen stays while new data is loaded
  const refresh = useCallback(async (fresh = false) => {
    setIsLoading(true);
    try {
      setData(await getSloPortfolio({ fresh }));
      setErrorMessage('');
    } catch (error) {
      console.error('Failed to load the SLOs:', error);
      setErrorMessage('The SLOs could not be loaded.');
      if (fresh) toast.error('The SLOs could not be loaded');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const slos = useMemo(() => data?.items || [], [data]);
  const types = useMemo(() => getDeviceTypes(slos), [slos]);
  const filteredSlos = useMemo(() => {
    const query = search.trim().toLowerCase();
    return slos.filter(
      (slo) =>
        (!query || slo.name.toLowerCase().includes(query)) &&
        (!filters.deviceType || slo.deviceType === filters.deviceType) &&
        (!filters.deviceGroup || slo.deviceGroup === filters.deviceGroup) &&
        (!filters.status || slo.status === filters.status) &&
        (!filters.sloType || slo.sloType === filters.sloType)
    );
  }, [slos, search, filters]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filters, itemsPerPage]);

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_SLO_FILTERS);
    setSearch('');
  }, []);

  const value = {
    types,
    filteredSlos,
    pageSlos: filteredSlos.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage),
    timeline: data?.timeline || [],
    isFirstLoad: isLoading && !data,
    isLoading,
    errorMessage: data ? '' : errorMessage,
    refresh,
    viewMode,
    setViewMode,
    search,
    setSearch,
    filters,
    setFilters,
    resetFilters,
    hasFilters: Boolean(search) || Object.values(filters).some(Boolean),
    showActionSidebar,
    setShowActionSidebar,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
  };

  return <SloContext.Provider value={value}>{children}</SloContext.Provider>;
};
