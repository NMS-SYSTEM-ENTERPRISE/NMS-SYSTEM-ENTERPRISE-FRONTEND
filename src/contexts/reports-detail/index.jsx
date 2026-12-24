'use client';

import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { downloadReport, getReportDetail } from '@/networking/network-monitoring/network-monitoring-apis';

export const ReportsDetailContext = createContext(null);

export const ReportsDetailProvider = ({ children }) => {
  const { reportId } = useParams();
  const [searchQuery, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setSize] = useState(50);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // 'missing' or 'failed'
  const [isDownloading, setIsDownloading] = useState(false);

  /** Makes the report again. The rows on the screen stay until the new ones arrive. */
  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      setReport(await getReportDetail(reportId));
      setError(null);
    } catch (err) {
      console.error('Failed to load the report:', err);
      setError(err?.detail === 'Report not found' ? 'missing' : 'failed');
      toast.error('The report could not be loaded');
    }
    setLoading(false);
  }, [reportId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const filteredData = useMemo(() => {
    if (!report) return [];
    const search = searchQuery.trim().toLowerCase();
    if (!search) return report.data;
    return report.data.filter((row) =>
      report.columns.some(({ key }) => String(row[key] ?? '').toLowerCase().includes(search))
    );
  }, [report, searchQuery]);

  const setSearchQuery = useCallback((text) => {
    setSearch(text);
    setCurrentPage(1);
  }, []);
  const setPageSize = useCallback((size) => {
    setSize(size);
    setCurrentPage(1);
  }, []);

  const handleDownload = useCallback(async () => {
    setIsDownloading(true);
    try {
      await downloadReport(reportId, report.title);
    } catch (err) {
      console.error('Failed to download the report:', err);
      toast.error('The report could not be downloaded');
    }
    setIsDownloading(false);
  }, [reportId, report]);

  const value = {
    report,
    loading,
    error,
    loadReport,
    searchQuery,
    setSearchQuery,
    filteredData,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    isDownloading,
    handleDownload,
  };

  return <ReportsDetailContext.Provider value={value}>{children}</ReportsDetailContext.Provider>;
};
