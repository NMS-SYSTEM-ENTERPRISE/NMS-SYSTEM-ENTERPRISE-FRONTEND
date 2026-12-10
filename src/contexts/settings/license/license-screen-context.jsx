'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { licenseApiService } from '@/services/license-api';
import { apiError } from '@/components/features/settings/multi-tenant/utils';

const LicenseScreenContext = createContext();

export const useLicenseScreen = () => {
  const context = useContext(LicenseScreenContext);
  if (!context) {
    throw new Error('useLicenseScreen must be used within LicenseScreenProvider');
  }
  return context;
};

/** List state for Settings › Licenses: rows, filters (status, organization, search) and pagination. */
export const LicenseScreenProvider = ({ children }) => {
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(25);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ status: '', organization_id: '', search: '' });
  const requestId = useRef(0);

  const fetchLicenses = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const params = { page, page_size: pageSize };
      if (filters.status) params.status = filters.status;
      if (filters.organization_id) params.organization_id = filters.organization_id;
      if (filters.search.trim()) params.search = filters.search.trim();
      const response = await licenseApiService.listLicenses(params);
      if (id !== requestId.current) return;
      setLicenses(response.items || []);
      setTotal(response.total || 0);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(apiError(err, 'Failed to load licenses'));
      setLicenses([]);
      setTotal(0);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [page, pageSize, filters]);

  useEffect(() => {
    fetchLicenses();
  }, [fetchLicenses]);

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
    licenses,
    loading,
    error,
    pagination: { page, page_size: pageSize, total },
    filters,
    refresh: fetchLicenses,
    setPage,
    setPageSize,
    setFilter,
  };

  return <LicenseScreenContext.Provider value={value}>{children}</LicenseScreenContext.Provider>;
};
