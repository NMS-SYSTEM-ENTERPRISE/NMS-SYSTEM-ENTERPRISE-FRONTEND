'use client';
import { createContext, useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { useDateRange } from '@/contexts/date-range';
import { getApmServices, getApmTraces, getApmAnalytics, getApmFilterOptions } from '@/networking/apm/apm-apis';

export const ApmContext = createContext(null);

const DEFAULT_FILTERS = {
  status_filter: '',
  service: '',
  status_code: '',
  user: '',
};

const NO_ERRORS = { services: '', explorer: '', analytics: '' };

// Why the request of a view failed; empty when it did not
const getErrorText = ({ status, reason }) => {
  if (status === 'fulfilled') return '';
  return typeof reason?.detail === 'string' ? reason.detail : 'The data could not be loaded.';
};

const SEARCH_DELAY_MS = 400;

export const ApmProvider = ({ children }) => {
  const [activeView, setActiveView] = useState('services');
  const [searchQuery, setSearchQuery] = useState('');
  const [traceSearch, setTraceSearch] = useState(''); // searchQuery when the user stopped typing
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // The From and To boxes of the filters are the range of the top bar
  const { hasDateRange, from, to, startTime, timeParams, setDays, clearDateRange } = useDateRange();

  const [servicesData, setServicesData] = useState([]);
  const [tracesData, setTracesData] = useState([]);
  const [traceSummary, setTraceSummary] = useState(null);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [filterOptions, setFilterOptions] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState(NO_ERRORS); // per view

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total_pages: 1,
    total_count: 0,
  });

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const latestRequest = useRef(0);

  useEffect(() => {
    const fetchOptions = async () => {
      try {
        setFilterOptions(await getApmFilterOptions());
      } catch (error) {
        console.error("Failed to fetch filter options:", error);
      }
    };
    fetchOptions();
  }, []);

  useEffect(() => {
    setPagination((prev) => ({ ...prev, page: 1 }));
  }, [timeParams]);

  useEffect(() => {
    if (searchQuery.trim() === traceSearch) return undefined;
    const timer = setTimeout(() => {
      setTraceSearch(searchQuery.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchQuery, traceSearch]);

  // In the background the screen stays until the new data is there
  const loadData = useCallback(async ({ isBackground = false } = {}) => {
    const request = ++latestRequest.current;
    if (!isBackground) setIsLoading(true);
    try {
      const serviceParams = { ...timeParams };
      if (filters.status_filter) serviceParams.status_filter = filters.status_filter;

      const traceParams = {
        ...timeParams,
        page: pagination.page,
        limit: pagination.limit,
      };
      if (filters.service) traceParams.service = filters.service;
      if (filters.status_code) traceParams.status_code = filters.status_code;
      if (filters.user) traceParams.user = filters.user;
      if (traceSearch) traceParams.search = traceSearch;

      const results = await Promise.allSettled([
        getApmServices(serviceParams),
        getApmTraces(traceParams),
        getApmAnalytics(timeParams)
      ]);
      // An older, slower answer must not replace a newer one
      if (request !== latestRequest.current) return;
      setLoadErrors({
        services: getErrorText(results[0]),
        explorer: getErrorText(results[1]),
        analytics: getErrorText(results[2]),
      });
      if (!isBackground) {
        // Data of another period, filter or page must not stay under this one when a request failed
        if (results[0].status === 'rejected') setServicesData([]);
        if (results[1].status === 'rejected') {
          setTracesData([]);
          setTraceSummary(null);
        }
        if (results[2].status === 'rejected') setAnalyticsData(null);
      }

      const getArray = (res, key) => {
        if (Array.isArray(res)) return res;
        if (res?.[key] && Array.isArray(res[key])) return res[key];
        if (res?.data && Array.isArray(res.data)) return res.data;
        if (res?.items && Array.isArray(res.items)) return res.items;
        return [];
      };

      if (results[0].status === 'fulfilled') setServicesData(getArray(results[0].value, 'services'));
      else console.error("Failed to fetch services:", results[0].reason);

      if (results[1].status === 'fulfilled') {
        setTracesData(getArray(results[1].value, 'traces'));
        setTraceSummary(results[1].value?.summary || null);
        if (results[1].value?.pagination) {
          setPagination((prev) => ({
            ...prev,
            ...results[1].value.pagination
          }));
        }
      }
      else console.error("Failed to fetch traces:", results[1].reason);

      if (results[2].status === 'fulfilled') setAnalyticsData(results[2].value || null);
      else console.error("Failed to fetch analytics:", results[2].reason);

    } catch (error) {
      console.error("Critical failure during APM fetch:", error);
    } finally {
      if (request === latestRequest.current) setIsLoading(false);
    }
  }, [filters, traceSearch, pagination.page, pagination.limit, timeParams]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => loadData({ isBackground: true }), 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, [loadData]);

  const filteredServices = useMemo(() => {
    const searchText = searchQuery.toLowerCase();
    return servicesData.filter((service) =>
      (service.name || '').toLowerCase().includes(searchText) ||
      (service.framework || '').toLowerCase().includes(searchText)
    );
  }, [servicesData, searchQuery]);

  const handleFilterChange = useCallback((key, value) => {
    if (key === 'start_date') setDays(value, to);
    else if (key === 'end_date') setDays(from, value);
    else if (key === 'search') setSearchQuery(value); // the same search as in the header
    else {
      setFilters((prev) => ({ ...prev, [key]: value }));
      setPagination((prev) => ({ ...prev, page: 1 }));
    }
  }, [from, to, setDays]);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    clearDateRange();
    setSearchQuery('');
    setPagination(prev => ({ ...prev, page: 1 }));
  }, [clearDateRange]);

  const value = {
    activeView,
    setActiveView,
    searchQuery,
    setSearchQuery,
    showFilterSidebar,
    setShowFilterSidebar,
    isSidebarOpen,
    setIsSidebarOpen,
    filters: { ...filters, search: searchQuery, start_date: from, end_date: to },
    handleFilterChange,
    hasDateRange,
    startTime,
    hasServices: servicesData.length > 0,
    filteredServices,
    tracesData,
    traceSummary,
    analyticsData,
    filterOptions,
    pagination,
    setPagination,
    isLoading,
    loadErrors,
    loadData,
    handleResetFilters,
  };

  return <ApmContext.Provider value={value}>{children}</ApmContext.Provider>;
};
