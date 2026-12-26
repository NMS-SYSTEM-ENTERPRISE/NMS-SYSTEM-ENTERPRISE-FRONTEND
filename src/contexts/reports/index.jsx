'use client';

import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ALL_REPORTS, FAVORITES } from '@/utils/constants/reports';
import {
  deleteReport,
  downloadReport,
  getReportCategories,
  getReports,
  setReportFavorite,
} from '@/networking/network-monitoring/network-monitoring-apis';

export const ReportsContext = createContext(null);

const TYPING_PAUSE = 300; // ms without a key press before the server is asked

export const ReportsProvider = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [expandedRows, setExpandedRows] = useState(() => new Set());
  const [activePopup, setActivePopup] = useState(null);
  const [reportToDelete, setReportToDelete] = useState(null);

  const [categories, setCategories] = useState([]);
  const [selectedCategory, setCategory] = useState(ALL_REPORTS);
  const [searchQuery, setSearch] = useState('');
  const [reportKind, setKind] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setSize] = useState(50);

  const [reports, setReports] = useState([]);
  const [totalReports, setTotalReports] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const lastRequest = useRef(0);
  const typingPause = useRef(0);

  const fetchReports = useCallback(async () => {
    const request = ++lastRequest.current; // an older, slower answer must not replace a newer one
    try {
      const params = { page: currentPage, limit: pageSize };
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (reportKind) params.reportType = reportKind;
      if (selectedCategory === FAVORITES) params.favorite = true;
      else if (selectedCategory !== ALL_REPORTS) params.category = selectedCategory;
      const result = await getReports(params);
      if (request !== lastRequest.current) return;
      if (result.items.length === 0 && currentPage > 1) {
        setCurrentPage(Math.max(1, result.total_pages)); // e.g. the last report of the page was deleted
        return;
      }
      setReports(result.items);
      setTotalReports(result.total);
      setError(false);
    } catch (err) {
      if (request !== lastRequest.current) return;
      console.error('Failed to load reports:', err);
      setError(true);
    }
    setLoading(false);
  }, [currentPage, pageSize, searchQuery, reportKind, selectedCategory]);

  useEffect(() => {
    const timer = setTimeout(fetchReports, typingPause.current);
    typingPause.current = 0;
    return () => clearTimeout(timer);
  }, [fetchReports]);

  useEffect(() => {
    getReportCategories()
      .then(setCategories)
      .catch((err) => console.error('Failed to load report categories:', err));
  }, []);

  // Another selection starts at page 1 again
  const setSelectedCategory = useCallback((category) => {
    setCategory(category);
    setCurrentPage(1);
  }, []);
  const setSearchQuery = useCallback((text) => {
    typingPause.current = TYPING_PAUSE;
    setSearch(text);
    setCurrentPage(1);
  }, []);
  const setReportKind = useCallback((kind) => {
    setKind(kind);
    setCurrentPage(1);
  }, []);
  const setPageSize = useCallback((size) => {
    setSize(size);
    setCurrentPage(1);
  }, []);

  const toggleRow = useCallback((id) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback(
    async (report) => {
      const updateFavorite = (favorite) =>
        setReports((prev) => prev.map((item) => (item.id === report.id ? { ...item, favorite } : item)));
      updateFavorite(!report.favorite);
      try {
        await setReportFavorite(report.id, !report.favorite);
        if (selectedCategory === FAVORITES) fetchReports();
      } catch (err) {
        console.error('Failed to save the favorite:', err);
        updateFavorite(report.favorite);
        toast.error('The favorite could not be saved');
      }
    },
    [fetchReports, selectedCategory]
  );

  const handleDownload = useCallback(async (report) => {
    setDownloading(report.id);
    try {
      await downloadReport(report.id, report.name);
    } catch (err) {
      console.error('Failed to download the report:', err);
      toast.error('The report could not be downloaded');
    }
    setDownloading(null);
  }, []);

  const confirmDelete = useCallback(async () => {
    try {
      await deleteReport(reportToDelete.id);
      toast.success(`Report "${reportToDelete.name}" deleted`);
    } catch (err) {
      console.error('Failed to delete the report:', err);
      toast.error('The report could not be deleted');
    }
    setReportToDelete(null);
    fetchReports();
  }, [fetchReports, reportToDelete]);

  const value = {
    isSidebarOpen,
    setIsSidebarOpen,
    expandedRows,
    toggleRow,
    activePopup,
    setActivePopup,
    categories,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    reportKind,
    setReportKind,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    reports,
    totalReports,
    loading,
    error,
    toggleFavorite,
    downloading,
    handleDownload,
    reportToDelete,
    setReportToDelete,
    confirmDelete,
  };

  return <ReportsContext.Provider value={value}>{children}</ReportsContext.Provider>;
};
