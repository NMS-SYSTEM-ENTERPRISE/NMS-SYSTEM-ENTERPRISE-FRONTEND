'use client';

import { useParams } from 'next/navigation';
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  acknowledgeAlert,
  getAlertById,
  getAlertHistory,
} from '@/networking/network-monitoring/network-monitoring-apis';

export const AlarmHistoryContext = createContext(null);

export const AlarmHistoryProvider = ({ children }) => {
  const { alertId } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState(null); // { alert, history }
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isOpen = true;
    setData(null);
    setError(null);
    Promise.all([getAlertById(alertId), getAlertHistory(alertId)])
      .then(([alert, history]) => isOpen && setData({ alert, history }))
      .catch((err) => {
        console.error('Failed to load the alert:', err);
        if (isOpen) setError(err);
      });
    return () => {
      isOpen = false;
    };
  }, [alertId]);

  const alertRows = useMemo(() => {
    const rows = data?.history.latest || [];
    const query = searchQuery.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) =>
      [row.alert, row.id, row.type, row.deviceName, row.deviceIp].some((value) =>
        String(value ?? '').toLowerCase().includes(query)
      )
    );
  }, [data, searchQuery]);

  const handleAcknowledge = useCallback(async () => {
    setIsSaving(true);
    try {
      const alert = await acknowledgeAlert(alertId, true);
      setData((prev) => ({ ...prev, alert }));
      toast.success('Alert acknowledged');
    } catch (err) {
      console.error('Failed to acknowledge the alert:', err);
      toast.error('The alert could not be acknowledged');
    } finally {
      setIsSaving(false);
    }
  }, [alertId]);

  const value = {
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    alert: data?.alert,
    history: data?.history,
    error,
    alertRows,
    isSaving,
    handleAcknowledge,
  };

  return (
    <AlarmHistoryContext.Provider value={value}>{children}</AlarmHistoryContext.Provider>
  );
};
