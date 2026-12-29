import { useToast } from '@/hooks/useToast';
import { useState } from 'react';

/**
 * Sends one request at a time and shows its error.
 * run(name, request) gives the data, or null when it failed; busy is the name while it runs.
 */
export const useRequest = () => {
  const [busy, setBusy] = useState(null);
  const { showError } = useToast();

  const run = async (name, request) => {
    setBusy(name);
    try {
      return (await request()).data;
    } catch (error) {
      const detail = error?.detail; // a text, or a list of the refused fields
      const isReadable = typeof detail === 'string' || Array.isArray(detail);
      showError(isReadable ? detail : error?.message || 'Something went wrong.');
      return null;
    } finally {
      setBusy(null);
    }
  };

  return { busy, run };
};
