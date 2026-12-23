'use client';

import { createContext, useCallback, useState } from 'react';
import { getSloDetail } from '@/networking/network-monitoring/network-monitoring-apis';
import { SLO_DETAIL_SECTIONS } from '@/utils/constants/slo';

const ALL_OPEN = Object.fromEntries(Object.keys(SLO_DETAIL_SECTIONS).map((section) => [section, true]));

export const SloDetailContext = createContext(null);

export const SloDetailProvider = ({ children }) => {
  const [openSections, setOpenSections] = useState(ALL_OPEN);
  const [sloData, setSloData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const toggleSection = useCallback((section) => {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }, []);

  const loadSloDetail = useCallback(async (sloId) => {
    if (!sloId) return;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const response = await getSloDetail(sloId);
      setSloData(response);
    } catch (error) {
      console.error('Failed to load SLO detail:', error);
      setSloData(null);
      setErrorMessage(typeof error?.detail === 'string' ? error.detail : 'The SLO could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  return (
    <SloDetailContext.Provider
      value={{ openSections, toggleSection, sloData, isLoading, errorMessage, loadSloDetail }}
    >
      {children}
    </SloDetailContext.Provider>
  );
};
