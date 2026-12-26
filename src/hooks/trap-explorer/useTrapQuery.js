'use client';

import { useEffect, useState } from 'react';
import { getTraps } from '@/networking/network-monitoring/network-monitoring-apis';

const EMPTY = { query: null, items: [], total: 0, summary: null };

/** Loads traps and reloads them when the query or refreshKey changes. The last traps stay on screen
 *  meanwhile, and after a failure when they belong to the same query.
 *  isLoading: nothing to show yet; isRefreshing: a request is running; hasFailed: the last one failed. */
export const useTrapQuery = (query, refreshKey) => {
  const [data, setData] = useState(EMPTY);
  const [state, setState] = useState({ isLoading: true, isRefreshing: true, hasFailed: false });

  useEffect(() => {
    let isCurrent = true;
    setState((current) => ({ ...current, isRefreshing: true }));
    getTraps(query)
      .then((response) => {
        if (!isCurrent) return;
        setData({ query, items: response.items, total: response.total_traps, summary: response.summary });
        setState({ isLoading: false, isRefreshing: false, hasFailed: false });
      })
      .catch(() => {
        if (!isCurrent) return;
        setData((current) => (current.query === query ? current : EMPTY));
        setState({ isLoading: false, isRefreshing: false, hasFailed: true });
      });
    return () => {
      isCurrent = false;
    };
  }, [query, refreshKey]);

  return { ...data, ...state };
};
