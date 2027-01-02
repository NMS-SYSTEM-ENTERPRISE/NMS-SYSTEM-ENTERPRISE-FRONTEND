'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { useDateRange } from '@/contexts/date-range';
import { formatCsvCell } from '@/utils/csv';
import { formatDayTime } from '@/utils/time';
import { downloadReport, getReportDetail } from '@/networking/network-monitoring/network-monitoring-apis';

export const ReportsDetailContext = createContext(null);

/** Saves the rows as a CSV file on this computer, like the file of the server. */
const saveRowsAsCsv = (columns, rows, name) => {
  const lines = [
    columns.map(({ label }) => label),
    ...rows.map((row) => columns.map(({ key }) => row[key])),
  ].map((cells) => cells.map(formatCsvCell).join(','));
  // The mark at the start tells Excel that it is UTF-8
  const url = URL.createObjectURL(new Blob(['\uFEFF', lines.join('\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|]+/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

export const ReportsDetailProvider = ({ children }) => {
  const { reportId } = useParams();
  const [searchQuery, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setSize] = useState(50);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // 'missing' or 'failed'
  const [isDownloading, setIsDownloading] = useState(false);

  // A report with a fixed period (the situation now, the forecast) does not follow the top bar
  const { hasDateRange, timeParams } = useDateRange({ enabled: report?.has_fixed_period === false });
  const period = hasDateRange ? timeParams : undefined;
  const lastRequest = useRef(0);

  /** Makes the report again. The rows on the screen stay until the new ones arrive. */
  const loadReport = useCallback(async () => {
    lastRequest.current += 1;
    const request = lastRequest.current; // an older, slower answer must not replace a newer one
    setLoading(true);
    try {
      const data = await getReportDetail(reportId, period);
      if (request !== lastRequest.current) return;
      setReport({ ...data, isSelectedPeriod: Boolean(period) });
      setError(null);
    } catch (err) {
      if (request !== lastRequest.current) return;
      console.error('Failed to load the report:', err);
      setError(err?.detail === 'Report not found' ? 'missing' : 'failed');
      toast.error(typeof err?.detail === 'string' ? err.detail : 'The report could not be loaded');
    }
    setLoading(false);
  }, [reportId, period]);

  useEffect(() => {
    setCurrentPage(1);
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

  const periodText = report?.isSelectedPeriod
    ? `${formatDayTime(report.period_start)} - ${formatDayTime(report.period_end)}`
    : report?.timePeriod;

  /** With a search: the rows that match it, as they are on the screen. Otherwise the whole report. */
  const handleDownload = useCallback(async () => {
    const name = period ? `${report.title} ${periodText}` : report.title;
    if (searchQuery.trim()) {
      if (filteredData.length) saveRowsAsCsv(report.columns, filteredData, name);
      else toast.error('No row matches your search');
      return;
    }
    setIsDownloading(true);
    try {
      await downloadReport(reportId, name, period);
    } catch (err) {
      console.error('Failed to download the report:', err);
      toast.error('The report could not be downloaded');
    }
    setIsDownloading(false);
  }, [reportId, report, period, periodText, searchQuery, filteredData]);

  const value = {
    report,
    periodText,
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
