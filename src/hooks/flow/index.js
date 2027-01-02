'use client';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { FlowContext } from '@/contexts/flow';

const REFRESH_MS = 60000;
const LOADING = { data: null, error: null, isLoading: true };

export const useFlow = () => {
  const context = useContext(FlowContext);
  if (!context) {
    throw new Error('useFlow must be used within a FlowProvider');
  }
  return context;
};

/**
 * Data of a flow view for the selected device, interface and period; the last hour is loaded again every minute.
 * The last data stays on the screen while it is loaded again; `error` with data: the last refresh failed. `load` and `filters` must be stable.
 */
export const useFlowData = (load, filters) => {
  const { selectedEventSource, selectedInterface, refreshCount, hasDateRange, timeParams } = useFlow();
  const selection = useMemo(
    () => ({ eventSource: selectedEventSource, interface: selectedInterface, ...filters, ...timeParams }),
    [selectedEventSource, selectedInterface, filters, timeParams]
  );
  const [state, setState] = useState({ ...LOADING, selection });
  const lastRefresh = useRef(refreshCount);

  useEffect(() => {
    let isCurrent = true;
    const fetchData = async ({ fresh = false } = {}) => {
      try {
        const data = await load(selection, { fresh });
        if (isCurrent) setState({ data, error: null, isLoading: false, selection });
      } catch (error) {
        console.error('Failed to load the flow data', error);
        const detail = error?.detail || error?.message; // the reason given by the server
        const message = typeof detail === 'string' ? detail : 'The flow data could not be loaded.';
        if (isCurrent) {
          setState((prev) => ({
            data: prev.selection === selection ? prev.data : null,
            error: message,
            isLoading: false,
            selection,
          }));
        }
      }
    };
    // Only a click on Refresh goes past the cache of the API
    fetchData({ fresh: lastRefresh.current !== refreshCount });
    lastRefresh.current = refreshCount;
    const timer = hasDateRange ? null : setInterval(fetchData, REFRESH_MS);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [load, selection, refreshCount, hasDateRange]);

  return state.selection === selection ? state : LOADING;
};
