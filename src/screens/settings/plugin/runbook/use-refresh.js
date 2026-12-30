import { useEffect } from 'react';

/** Loads again so often; the next time starts only after the last answer. No time: never. */
export const useRefresh = (load, refreshMs) => {
  useEffect(() => {
    if (!refreshMs) return undefined;
    let timer;
    let isStopped = false;
    const wait = () => {
      timer = setTimeout(async () => {
        await load();
        if (!isStopped) wait();
      }, refreshMs);
    };
    wait();
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, [load, refreshMs]);
};
