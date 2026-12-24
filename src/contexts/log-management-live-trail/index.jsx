'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLogSourcesApi, fetchSyslogsApi } from '@/networking/network-monitoring/log-management-apis';
import {
  liveTrailSourceParams,
  matchesKeywords,
  splitKeywords,
} from '@/utils/constants/log-management-live-trail';

export const LogManagementLiveTrailContext = createContext(null);

const ASK_EVERY = 3000; // ms
const FIRST_LINES = 20; // the newest logs, shown at the start
const MOST_LINES = 500;
const MOST_NEW = 1000; // the most the server sends at once
// A server log is stored some seconds after it was written, so its time can be before the last line
const OVERLAP = 2 * 60 * 1000;

export const LogManagementLiveTrailProvider = ({ children }) => {
  const [sources, setSources] = useState([]);
  const [selectedSource, setSelectedSource] = useState('all');
  const [searchTerms, setSearchTerms] = useState('');
  const [searchMode, setSearchMode] = useState('all');
  const [highlightKeywords, setHighlightKeywords] = useState('');
  const [logs, setLogs] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [hasAnswer, setHasAnswer] = useState(false);
  // Where the trail is: the newest id at the start, the ids shown since, and the time of the last log
  const position = useRef(null);

  useEffect(() => {
    fetchLogSourcesApi().then(setSources).catch((error) => console.error('Failed to load log sources', error));
  }, []);

  useEffect(() => {
    if (!isStreaming || isPaused) return undefined;
    let isActive = true;
    let timer;

    const ask = async () => {
      try {
        const at = position.current;
        const { data } = await fetchSyslogsApi({
          ...liveTrailSourceParams(selectedSource),
          ...(at?.time && { timestamp_from: new Date(at.time - OVERLAP).toISOString() }),
          page: 1,
          size: at ? MOST_NEW : FIRST_LINES,
        });
        if (!isActive) return;
        const isNew = ({ id }) => !at || (id > at.startId && !at.shown.has(id));
        const fresh = data.filter(isNew).reverse(); // the newest last
        const next = at || { startId: Math.max(0, ...data.map(({ id }) => id)), shown: new Set(), time: 0 };
        fresh.forEach(({ id, timestamp }) => {
          next.shown.add(id);
          next.time = Math.max(next.time, new Date(timestamp).getTime());
        });
        position.current = next;
        if (fresh.length) setLogs((prev) => [...prev, ...fresh].slice(-MOST_LINES));
        setHasAnswer(true);
        setHasFailed(false);
      } catch (error) {
        if (!isActive) return;
        console.error('Live trail: no answer', error);
        setHasFailed(true);
      }
      timer = setTimeout(ask, ASK_EVERY); // after the answer, so slow answers do not pile up
    };

    ask();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [isStreaming, isPaused, selectedSource]);

  const restart = useCallback(() => {
    position.current = null;
    setLogs([]);
    setHasAnswer(false);
    setHasFailed(false);
  }, []);

  const changeSource = useCallback((source) => {
    restart();
    setSelectedSource(source || 'all');
  }, [restart]);

  const handleStart = useCallback(() => {
    if (!isStreaming) restart();
    setIsStreaming(true);
    setIsPaused(false);
  }, [isStreaming, restart]);

  const handlePause = useCallback(() => setIsPaused((paused) => !paused), []);

  // The lines stay on the screen to read
  const handleStop = useCallback(() => {
    setIsStreaming(false);
    setIsPaused(false);
  }, []);

  const handleClear = useCallback(() => setLogs([]), []);

  const visibleLogs = useMemo(() => {
    const keywords = splitKeywords(searchTerms);
    return logs.filter((log) => matchesKeywords(log, keywords, searchMode));
  }, [logs, searchTerms, searchMode]);

  const value = {
    sources,
    selectedSource,
    changeSource,
    searchTerms,
    setSearchTerms,
    searchMode,
    setSearchMode,
    highlightKeywords,
    setHighlightKeywords,
    logs,
    visibleLogs,
    isStreaming,
    isPaused,
    hasFailed,
    hasAnswer,
    handleStart,
    handlePause,
    handleStop,
    handleClear,
  };

  return (
    <LogManagementLiveTrailContext.Provider value={value}>
      {children}
    </LogManagementLiveTrailContext.Provider>
  );
};
