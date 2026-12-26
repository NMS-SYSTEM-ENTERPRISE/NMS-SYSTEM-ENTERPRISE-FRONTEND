'use client';

import { getVCenters } from '@/networking/network-monitoring/virtualization-apis';
import { useLoader, usePolling } from '@/screens/ncm/shared/hooks';
import { createContext, useContext, useMemo, useState } from 'react';
import { REFRESH_MS } from './format';

const VCenterContext = createContext(null);

/** The vCenters and the one chosen in the filter (empty = all), kept while moving between the pages. */
export const VCenterProvider = ({ children }) => {
  const { data, loading, error, reload } = useLoader(getVCenters, []);
  const [selectedId, setSelectedId] = useState('');
  usePolling(() => reload(true), REFRESH_MS, true);

  const value = useMemo(() => {
    const vcenters = data || [];
    const vcenterId = vcenters.some((v) => v.id === selectedId) ? selectedId : '';
    return {
      vcenters,
      vcenterId,
      params: { vcenter_id: vcenterId || undefined },
      setVcenterId: setSelectedId,
      loading: loading && !data,
      error,
      reload,
    };
  }, [data, selectedId, loading, error, reload]);
  return <VCenterContext.Provider value={value}>{children}</VCenterContext.Provider>;
};

export const useVCenters = () => useContext(VCenterContext);
