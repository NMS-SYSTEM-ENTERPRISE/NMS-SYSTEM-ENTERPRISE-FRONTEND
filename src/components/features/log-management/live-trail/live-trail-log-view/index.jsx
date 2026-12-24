'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Icon } from '@iconify/react';
import sharedStyles from '@/components/features/log-management/live-trail/shared/styles.module.css';
import { useLogManagementLiveTrail } from '@/hooks/log-management-live-trail';
import { formatLogTime, severityStyle } from '@/utils/constants/log-management';
import { splitKeywords } from '@/utils/constants/log-management-live-trail';

const NEAR_THE_END = 40; // px

/** The text with the keywords marked. */
const Highlighted = ({ text, pattern }) => {
  if (!pattern) return text;
  // With a group in the pattern, every second part is a keyword
  return text.split(pattern).map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part));
};

export const LiveTrailLogView = () => {
  const { logs, visibleLogs, highlightKeywords, isStreaming, hasAnswer } = useLogManagementLiveTrail();
  const boxRef = useRef(null);
  const isAtEnd = useRef(true);

  const pattern = useMemo(() => {
    const words = splitKeywords(highlightKeywords).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return words.length ? new RegExp(`(${words.join('|')})`, 'gi') : null;
  }, [highlightKeywords]);

  // Follow the new lines, unless the user has scrolled up to read
  useEffect(() => {
    if (boxRef.current && isAtEnd.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [visibleLogs]);

  const handleScroll = ({ currentTarget: box }) => {
    isAtEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_THE_END;
  };

  if (visibleLogs.length === 0) {
    const isWaiting = isStreaming && !logs.length;
    return (
      <div className={sharedStyles.logDisplay}>
        <div className={sharedStyles.placeholder}>
          <Icon
            icon={isWaiting ? 'mdi:loading' : 'mdi:play-circle-outline'}
            width={isWaiting ? 32 : 64}
            height={isWaiting ? 32 : 64}
            className={isWaiting ? sharedStyles.spinner : ''}
          />
          <p>
            {logs.length > 0 && 'No log matches the keywords yet'}
            {isWaiting && (hasAnswer ? 'Waiting for new logs from this source...' : 'Loading...')}
            {!isStreaming && !logs.length && 'Choose a source and click start to see its logs as they arrive'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={sharedStyles.logDisplay}>
      <div ref={boxRef} className={sharedStyles.logContainer} onScroll={handleScroll}>
        {visibleLogs.map((log) => (
          <div key={log.id} className={sharedStyles.logLine}>
            <span className={sharedStyles.logTime}>{formatLogTime(log.timestamp)}</span>
            <span className={sharedStyles.logSeverity} style={severityStyle(log.severity_name)}>
              {log.severity_name}
            </span>
            <span className={sharedStyles.logSource}><Highlighted text={log.source_ip} pattern={pattern} /></span>
            <span className={sharedStyles.logText}><Highlighted text={log.text} pattern={pattern} /></span>
          </div>
        ))}
      </div>
    </div>
  );
};
