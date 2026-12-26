'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import sharedStyles from '@/components/features/log-management/live-trail/shared/styles.module.css';
import { useLogManagementLiveTrail } from '@/hooks/log-management-live-trail';
import { getSourceOptions } from '@/utils/constants/log-management';
import {
  LIVE_TRAIL_SEARCH_MODE_OPTIONS,
  LIVE_TRAIL_SOURCE_GROUPS,
} from '@/utils/constants/log-management-live-trail';

export const LiveTrailControls = () => {
  const {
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
    isStreaming,
    isPaused,
    handleStart,
    handlePause,
    handleStop,
    handleClear,
  } = useLogManagementLiveTrail();

  const buttons = [
    { title: 'Start', icon: 'mdi:play', className: sharedStyles.playBtn, onClick: handleStart, disabled: isStreaming },
    {
      title: isPaused ? 'Resume' : 'Pause',
      icon: isPaused ? 'mdi:play-pause' : 'mdi:pause',
      className: sharedStyles.pauseBtn,
      onClick: handlePause,
      disabled: !isStreaming,
    },
    { title: 'Stop', icon: 'mdi:stop', className: sharedStyles.stopBtn, onClick: handleStop, disabled: !isStreaming },
    { title: 'Clear', icon: 'mdi:delete', className: sharedStyles.clearBtn, onClick: handleClear, disabled: !logs.length },
  ];

  return (
    <div className={sharedStyles.controls}>
      <div className={sharedStyles.controlRow}>
        <div className={sharedStyles.controlGroup}>
          <label htmlFor="trail-source">Source</label>
          <SelectComponent
            inputId="trail-source"
            value={selectedSource}
            onChange={(e) => changeSource(e.target.value)}
            options={[...LIVE_TRAIL_SOURCE_GROUPS, ...getSourceOptions(sources)]}
            isClearable={false}
          />
        </div>

        <div className={sharedStyles.controlGroup}>
          <label htmlFor="trail-search">Show only logs with</label>
          <div className={sharedStyles.searchTermsRow}>
            <SelectComponent
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              options={LIVE_TRAIL_SEARCH_MODE_OPTIONS}
              className={sharedStyles.modeSelect}
              isClearable={false}
              isSearchable={false}
              aria-label="Keyword mode"
            />
            <Input
              id="trail-search"
              type="text"
              placeholder="of these keywords: sshd, failed"
              containerClassName={sharedStyles.keywordsBox}
              value={searchTerms}
              onChange={(e) => setSearchTerms(e.target.value)}
            />
          </div>
        </div>

        <div className={sharedStyles.controlGroup}>
          <label htmlFor="trail-highlight">Highlight Keywords</label>
          <Input
            id="trail-highlight"
            type="text"
            placeholder="error, 192.168.10.250"
            value={highlightKeywords}
            onChange={(e) => setHighlightKeywords(e.target.value)}
          />
        </div>

        <div className={sharedStyles.actionButtons}>
          {buttons.map(({ title, icon, className, onClick, disabled }) => (
            <Button
              key={title}
              className={clsx(sharedStyles.actionBtn, className)}
              onClick={onClick}
              disabled={disabled}
              title={title}
            >
              <Icon icon={icon} width={18} height={18} />
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
};
