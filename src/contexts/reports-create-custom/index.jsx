'use client';

import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { EMPTY_REPORT } from '@/utils/constants/reports';
import { createCustomReport, getReportCreateOptions } from '@/networking/network-monitoring/network-monitoring-apis';

export const ReportsCreateCustomContext = createContext(null);

export const ReportsCreateCustomProvider = ({ children }) => {
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [closedSections, setClosedSections] = useState(() => new Set());
  const [options, setOptions] = useState(null);
  const [error, setError] = useState(false);
  const [selectedReportType, setSelectedReportType] = useState(null);
  const [reportConfig, setReportConfig] = useState(EMPTY_REPORT);
  const [nameError, setNameError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadOptions = useCallback(async () => {
    setError(false);
    try {
      const data = await getReportCreateOptions();
      setOptions(data);
      setSelectedReportType(data.categories[0]?.types[0] || null);
      setReportConfig((prev) => ({ ...prev, timeRange: data.time_range_options[0]?.value }));
    } catch (err) {
      console.error('Failed to load the report options:', err);
      setError(true);
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const categories = useMemo(() => options?.categories || [], [options]);
  const totalTypeCount = useMemo(
    () => categories.reduce((count, category) => count + category.types.length, 0),
    [categories]
  );

  const toggleSection = useCallback((id) => {
    setClosedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const updateReportConfig = useCallback((updates) => {
    if ('name' in updates) setNameError('');
    setReportConfig((prev) => ({ ...prev, ...updates }));
  }, []);

  const saveReport = useCallback(async () => {
    if (!reportConfig.name.trim()) {
      setNameError('Enter a name for the report');
      return;
    }
    setIsSaving(true);
    try {
      const metrics = selectedReportType.uses_metrics ? reportConfig.metrics : [];
      const { report_id: reportId } = await createCustomReport({
        type: selectedReportType.id,
        config: { ...reportConfig, metrics },
      });
      toast.success(`Report "${reportConfig.name.trim()}" created`);
      router.push(`/reports/detail/${reportId}`);
    } catch (err) {
      console.error('Failed to create the report:', err);
      const detail = err?.detail;
      let message = typeof detail === 'string' ? detail : 'The report could not be created';
      if (Array.isArray(detail)) message = detail[0].msg;
      toast.error(message);
      setIsSaving(false);
    }
  }, [reportConfig, router, selectedReportType]);

  const value = {
    isSidebarOpen,
    setIsSidebarOpen,
    closedSections,
    toggleSection,
    options,
    categories,
    totalTypeCount,
    error,
    loadOptions,
    selectedReportType,
    setSelectedReportType,
    reportConfig,
    updateReportConfig,
    nameError,
    isSaving,
    saveReport,
  };

  return <ReportsCreateCustomContext.Provider value={value}>{children}</ReportsCreateCustomContext.Provider>;
};
