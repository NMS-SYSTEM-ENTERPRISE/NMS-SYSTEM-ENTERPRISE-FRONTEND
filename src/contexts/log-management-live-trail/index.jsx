'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLogSourcesApi, fetchSyslogsApi } from '@/networking/network-monitoring/log-management-apis';
import {
  getLiveTrailSourceParams,
  matchesKeywords,
  splitKeywords,
} from '@/utils/constants/log-management-live-trail';

export const LogManagementLiveTrailContext = createContext(null);

const POLL_INTERVAL = 3000; // ms
const INITIAL_LINES = 20; // the newest logs, shown at the start
const MAX_LINES = 500;
const MAX_NEW_LOGS = 1000; // the most the server sends at once
// A server log is stored some seconds after it was written, so its time can be before the last line
const POLL_OVERLAP = 2 * 60 * 1000; // ms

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
  const [hasResponse, setHasResponse] = useState(false);
  // Where the trail is: the newest id at the start, the ids shown since, and the time of the last log
  const position = useRef(null);

  useEffect(() => {
    fetchLogSourcesApi().then(setSources).catch((error) => console.error('Failed to load log sources', error));
  }, []);

  useEffect(() => {
    if (!isStreaming || isPaused) return undefined;
    let isActive = true;
    let timer;

    const fetchNewLogs = async () => {
      try {
        const current = position.current;
        const { data } = await fetchSyslogsApi({
          ...getLiveTrailSourceParams(selectedSource),
          ...(current?.time && { timestamp_from: new Date(current.time - POLL_OVERLAP).toISOString() }),
          page: 1,
          size: current ? MAX_NEW_LOGS : INITIAL_LINES,
        }, { fresh: true });
        if (!isActive) return;
        const isNew = ({ id }) => !current || (id > current.startId && !current.shownIds.has(id));
        const newLogs = data.filter(isNew).reverse(); // the newest last
        const next = current || { startId: Math.max(0, ...data.map(({ id }) => id)), shownIds: new Set(), time: 0 };
        newLogs.forEach(({ id, timestamp }) => {
          next.shownIds.add(id);
          next.time = Math.max(next.time, new Date(timestamp).getTime());
        });
        position.current = next;
        if (newLogs.length) setLogs((prev) => [...prev, ...newLogs].slice(-MAX_LINES));
        setHasResponse(true);
        setHasFailed(false);
      } catch (error) {
        if (!isActive) return;
        console.error('Live trail: no answer', error);
        setHasFailed(true);
      }
      timer = setTimeout(fetchNewLogs, POLL_INTERVAL); // after the answer, so slow answers do not pile up
    };

    fetchNewLogs();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [isStreaming, isPaused, selectedSource]);

  const resetTrail = useCallback(() => {
    position.current = null;
    setLogs([]);
    setHasResponse(false);
    setHasFailed(false);
  }, []);

  const changeSource = useCallback((source) => {
    resetTrail();
    setSelectedSource(source || 'all');
  }, [resetTrail]);

  const handleStart = useCallback(() => {
    if (!isStreaming) resetTrail();
    setIsStreaming(true);
    setIsPaused(false);
  }, [isStreaming, resetTrail]);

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
    hasResponse,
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
