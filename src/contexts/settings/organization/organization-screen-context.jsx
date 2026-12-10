'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { organizationApiService } from '@/services/organization-api';
import { apiError } from '@/components/features/settings/multi-tenant/utils';

const OrganizationScreenContext = createContext();

export const useOrganizationScreen = () => {
  const context = useContext(OrganizationScreenContext);
  if (!context) {
    throw new Error('useOrganizationScreen must be used within OrganizationScreenProvider');
  }
  return context;
};

/** List state for Settings › Organizations: rows, stats, filters (status, search) and pagination. */
export const OrganizationScreenProvider = ({ children }) => {
  const [organizations, setOrganizations] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(25);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ status: '', search: '' });
  const requestId = useRef(0);

  const fetchOrganizations = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const params = { page, page_size: pageSize };
      if (filters.status) params.status = filters.status;
      if (filters.search.trim()) params.search = filters.search.trim();
      const [list, counts] = await Promise.all([
        organizationApiService.listOrganizations(params),
        organizationApiService.getOrganizationStats().catch(() => null),
      ]);
      if (id !== requestId.current) return; // a newer request is in flight
      setOrganizations(list.organizations || []);
      setTotal(list.total || 0);
      if (counts) setStats(counts);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(apiError(err, 'Failed to load organizations'));
      setOrganizations([]);
      setTotal(0);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [page, pageSize, filters]);

  useEffect(() => {
    fetchOrganizations();
  }, [fetchOrganizations]);

  const setPage = useCallback((p) => setPageState(p), []);
  const setPageSize = useCallback((size) => {
    setPageSizeState(size);
    setPageState(1);
  }, []);
  const setFilter = useCallback((key, value) => {
    setFilters((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }));
    setPageState(1);
  }, []);

  const value = {
    organizations,
    stats,
    loading,
    error,
    pagination: { page, page_size: pageSize, total },
    filters,
    refresh: fetchOrganizations,
    setPage,
    setPageSize,
    setFilter,
  };

  return <OrganizationScreenContext.Provider value={value}>{children}</OrganizationScreenContext.Provider>;
};
