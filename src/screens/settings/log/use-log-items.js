import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { useCallback, useEffect, useState } from 'react';

/** The list of one Log Settings page. refreshMs: load it again so often */
export const useLogItems = (loadApi, refreshMs) => {
  const [data, setData] = useState(null); // the answer of the API, { items, … }
  const [loadError, setLoadError] = useState('');
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const load = useCallback(
    () =>
      loadApi()
        .then((answer) => {
          setData(answer.data);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    [loadApi]
  );
  useEffect(() => {
    load();
    if (!refreshMs) return undefined;
    const timer = setInterval(load, refreshMs);
    return () => clearInterval(timer);
  }, [load, refreshMs]);

  /** Sends a change, says how it went and loads the list again */
  const change = async (request) => {
    const answer = await run('change', request);
    if (answer) showSuccess(answer.message);
    load();
  };

  return { data, loadError, isBusy: !!busy, load, change };
};
