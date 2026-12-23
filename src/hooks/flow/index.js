'use client';
import { useContext, useEffect, useState } from 'react';
import { FlowContext } from '@/contexts/flow';

const REFRESH_MS = 60000;

export const useFlow = () => {
  const context = useContext(FlowContext);
  if (!context) {
    throw new Error('useFlow must be used within a FlowProvider');
  }
  return context;
};

/**
 * Data of a flow view for the selected device and interface, loaded again every minute.
 * The last data stays on the screen while new data loads. `load` and `filters` must be stable.
 */
export const useFlowData = (load, filters) => {
  const { selectedEventSource, selectedInterface, refreshCount } = useFlow();
  const [state, setState] = useState({ data: null, error: null, isLoading: true });

  useEffect(() => {
    let current = true;
    const fetchData = async () => {
      try {
        const data = await load({ eventSource: selectedEventSource, interface: selectedInterface, ...filters });
        if (current) setState({ data, error: null, isLoading: false });
      } catch (error) {
        console.error('Failed to load the flow data', error);
        const detail = error?.detail || error?.message; // the reason given by the server
        const message = typeof detail === 'string' ? detail : 'The flow data could not be loaded.';
        if (current) setState((prev) => ({ ...prev, error: message, isLoading: false }));
      }
    };
    fetchData();
    const timer = setInterval(fetchData, REFRESH_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [load, filters, selectedEventSource, selectedInterface, refreshCount]);

  return state;
};
