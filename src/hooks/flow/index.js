'use client';
import { useContext, useEffect, useState } from 'react';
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
 * The last data stays on the screen while new data of the same period loads. `load` and `filters` must be stable.
 */
export const useFlowData = (load, filters) => {
  const { selectedEventSource, selectedInterface, refreshCount, hasDateRange, timeParams } = useFlow();
  const [state, setState] = useState({ ...LOADING, timeParams });

  useEffect(() => {
    let isCurrent = true;
    const fetchData = async () => {
      try {
        const data = await load({ eventSource: selectedEventSource, interface: selectedInterface, ...filters, ...timeParams });
        if (isCurrent) setState({ data, error: null, isLoading: false, timeParams });
      } catch (error) {
        console.error('Failed to load the flow data', error);
        const detail = error?.detail || error?.message; // the reason given by the server
        const message = typeof detail === 'string' ? detail : 'The flow data could not be loaded.';
        if (isCurrent) {
          setState((prev) => ({
            data: prev.timeParams === timeParams ? prev.data : null,
            error: message,
            isLoading: false,
            timeParams,
          }));
        }
      }
    };
    fetchData();
    const timer = hasDateRange ? null : setInterval(fetchData, REFRESH_MS);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [load, filters, selectedEventSource, selectedInterface, refreshCount, hasDateRange, timeParams]);

  return state.timeParams === timeParams ? state : LOADING;
};
