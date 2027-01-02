'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDateRange, useDateRangeContext } from '@/contexts/date-range';
import { getSlaOptions, getSlaReport } from '@/networking/network-monitoring/network-monitoring-apis';
import { PAGE_SIZE_OPTIONS } from '@/utils/constants/service-level';
import { CUSTOM_PERIOD, DEFAULT_SLA_FILTERS } from '@/utils/constants/sla';

export const SlaContext = createContext(null);

const FIRST_PAGE = { page: 1, limit: PAGE_SIZE_OPTIONS[0], search: '', filters: DEFAULT_SLA_FILTERS };

/** The parameters of the API: only what is set, and either a named period or dates. */
export const buildReportParams = ({ search, filters }) => {
  const { quick_select, start_date, end_date, start_time, end_time, ...others } = filters;
  const period = quick_select === CUSTOM_PERIOD ? { start_date, end_date, start_time, end_time } : { quick_select };
  return Object.fromEntries(Object.entries({ search, ...others, ...period }).filter(([, value]) => value));
};

export const SlaProvider = ({ children }) => {
  useDateRange(); // shows the date button of the top bar
  const { dateRange, setDateRange } = useDateRangeContext();
  const [baseQuery, setBaseQuery] = useState(FIRST_PAGE);
  // Another date range starts at page 1
  const [pageDateRange, setPageDateRange] = useState(dateRange);
  if (pageDateRange !== dateRange) {
    setPageDateRange(dateRange);
    setBaseQuery((prev) => ({ ...prev, page: 1 }));
  }
  // The custom dates are those of the top bar
  const query = useMemo(() => {
    if (!dateRange) return baseQuery;
    const { from, to, startTime, endTime } = dateRange;
    const period = { quick_select: CUSTOM_PERIOD, start_date: from, end_date: to, start_time: startTime, end_time: endTime };
    return { ...baseQuery, filters: { ...baseQuery.filters, ...period } };
  }, [baseQuery, dateRange]);
  const [report, setReport] = useState(null);
  const [options, setOptions] = useState({ types: [], devices: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [viewMode, setViewMode] = useState('table');
  const [showActionSidebar, setShowActionSidebar] = useState(false);
  const lastRequest = useRef(0);

  // The report on screen stays while a new one is loaded; only the answer to the last request counts
  const refresh = useCallback(async (fresh = false) => {
    lastRequest.current += 1;
    const request = lastRequest.current;
    setIsLoading(true);
    try {
      const result = await getSlaReport({ ...buildReportParams(query), page: query.page, limit: query.limit }, { fresh });
      if (request !== lastRequest.current) return;
      setReport(result);
      setErrorMessage('');
    } catch (error) {
      if (request !== lastRequest.current) return;
      console.error('Failed to load the SLA report:', error);
      setReport(null);
      setErrorMessage(typeof error?.detail === 'string' ? error.detail : 'The SLA report could not be loaded.');
    }
    setIsLoading(false);
  }, [query]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    getSlaOptions().then(setOptions).catch((error) => console.error('Failed to load the device types:', error));
  }, []);

  const setSearch = useCallback((search) => setBaseQuery((prev) => ({ ...prev, search, page: 1 })), []);
  const setFilters = useCallback((filters) => {
    const { quick_select, start_date, end_date, start_time, end_time, ...others } = filters;
    const isCustom = quick_select === CUSTOM_PERIOD;
    setDateRange(isCustom ? { from: start_date, to: end_date || start_date, startTime: start_time, endTime: end_time } : null);
    setBaseQuery((prev) => ({
      ...prev,
      filters: { ...prev.filters, ...others, ...(isCustom ? {} : { quick_select }) },
      page: 1,
    }));
  }, [setDateRange]);
  const resetFilters = useCallback(() => {
    setDateRange(null);
    setBaseQuery((prev) => ({ ...FIRST_PAGE, limit: prev.limit }));
  }, [setDateRange]);

  const value = {
    report,
    slas: report?.items || [],
    options,
    query,
    setSearch,
    setFilters,
    resetFilters,
    hasFilters:
      Boolean(query.search) || Object.keys(DEFAULT_SLA_FILTERS).some((key) => query.filters[key] !== DEFAULT_SLA_FILTERS[key]),
    setPage: (page) => setBaseQuery((prev) => ({ ...prev, page })),
    setPageSize: (limit) => setBaseQuery((prev) => ({ ...prev, limit, page: 1 })),
    isFirstLoad: isLoading && !report,
    isLoading,
    errorMessage,
    refresh,
    viewMode,
    setViewMode,
    showActionSidebar,
    setShowActionSidebar,
  };

  return <SlaContext.Provider value={value}>{children}</SlaContext.Provider>;
};
