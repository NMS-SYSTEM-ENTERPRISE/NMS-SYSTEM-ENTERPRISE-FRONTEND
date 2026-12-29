import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';

import { getFlowExplorer } from '@/networking/network-monitoring/network-monitoring-apis';
import { useFlow, useFlowData } from '@/hooks/flow';
import {
  DESTINATION_COLOR, SERVICE_COLOR, SOURCE_COLOR, getDeviceName, getFullName, formatBytes, formatNumber, getNodeIcon,
} from '@/utils/flow/formatters';
import { FlowViewSkeleton } from '@/components/ui/skeleton-loaders/flow-skeleton';
import { NoDataFound } from '@/components/ui/no-data-found';
import { formatDay, formatTime } from '@/utils/time';

const NO_FILTERS = { sourceIp: '', destIp: '', protocol: '', port: '' };

/** One column of the sketch: the largest senders or receivers. */
const SketchNodes = ({ label, nodes, color }) => (
  <div className={styles.sketchColumn}>
    <div className={styles.columnLabel}>{label}</div>
    {nodes.map((node) => (
      <div key={node.ip} className={styles.sketchSlot}>
        <div className={styles.nodeItem}>
          <div className={styles.nodeIconWrap} style={{ borderColor: color }}>
            <Icon icon={getNodeIcon(node.type)} width={22} color={color} />
          </div>
          <div className={styles.nodeDetails}>
            <span className={styles.nodeIp} title={getFullName(node.ip, node.name)}>{getDeviceName(node.ip, node.name) || node.ip}</span>
            <span className={styles.nodeTag}>{formatBytes(node.bytes)}</span>
          </div>
        </div>
      </div>
    ))}
  </div>
);

/** The lines between two columns: only between those that exchange traffic. */
const SketchLines = ({ links, from, to, color }) => (
  <div className={styles.flowLinesArea}>
    <svg width="100%" height="100%" viewBox="0 0 200 200" preserveAspectRatio="none">
      <defs>
        <linearGradient id="flowGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="0">
          <stop offset="0%" stopColor={SOURCE_COLOR} stopOpacity="0.2" />
          <stop offset="50%" stopColor={SERVICE_COLOR} stopOpacity="0.4" />
          <stop offset="100%" stopColor={DESTINATION_COLOR} stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {links.map(([i, j]) => {
        const startY = ((i + 0.5) / from) * 200;
        const endY = ((j + 0.5) / to) * 200;
        const path = `M 0 ${startY} C 100 ${startY}, 100 ${endY}, 200 ${endY}`;
        return (
          <g key={`${i}-${j}`}>
            <path d={path} stroke="url(#flowGrad)" strokeWidth="2" fill="none" className={styles.animatedPath} />
            <circle r="3" fill={color}>
              <animateMotion dur={`${1.5 + ((i + j) % 4) * 0.25}s`} repeatCount="indefinite" path={path} />
            </circle>
          </g>
        );
      })}
    </svg>
  </div>
);

export const FlowExplorer = () => {
  const [expandedSections, setExpandedSections] = useState({
    filters: true,
    topology: true,
    results: true
  });
  const { hasDateRange, periodText, timeParams } = useFlow();
  const [localFilters, setLocalFilters] = useState(NO_FILTERS);
  const [activeFilters, setActiveFilters] = useState(NO_FILTERS);
  const { data: explorerData, error, isLoading } = useFlowData(getFlowExplorer, activeFilters);

  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => setCurrentPage(1), [timeParams]);
  const itemsPerPage = 10;
  const streams = explorerData?.streams || [];
  const totalPages = Math.max(1, Math.ceil(streams.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const paginatedStreams = streams.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  const runQuery = (filters) => {
    setLocalFilters(filters);
    setActiveFilters(filters);
    setCurrentPage(1);
  };

  const toggleSection = (section) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  if (isLoading) {
    return <FlowViewSkeleton />;
  }

  if (!explorerData && !error) return null;

  return (
    <div className={styles.explorer}>
      <div className={styles.accordionContainer}>
        {/* Section 1: Advanced Exploration Filters */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('filters')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper}>
                <Icon icon="mdi:filter-variant" width={20} />
              </div>
              <span className={styles.headerTitle}>Exploration Filters <span className={styles.badge}>QUERY</span></span>
            </div>
            <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.filters ? styles.chevronOpen : ''}`} />
          </div>
          {expandedSections.filters && (
            <div className={styles.accordionContent}>
              <div className={styles.filterWorkspace}>
                <div className={styles.filterGrid}>
                  <div className={styles.filterField}>
                    <label>SOURCE IP / SUBNET</label>
                    <div className={styles.inputWrap}>
                      <Input type="text" placeholder="e.g. 192.168.1.0/24" icon={<Icon icon="mdi:ip-network" />} value={localFilters.sourceIp} onChange={e => setLocalFilters(prev => ({ ...prev, sourceIp: e.target.value }))} />
                    </div>
                  </div>
                  <div className={styles.filterField}>
                    <label>DESTINATION IP / SUBNET</label>
                    <div className={styles.inputWrap}>
                      <Input type="text" placeholder="e.g. 8.8.8.8" icon={<Icon icon="mdi:map-marker-radius" />} value={localFilters.destIp} onChange={e => setLocalFilters(prev => ({ ...prev, destIp: e.target.value }))} />
                    </div>
                  </div>
                  <div className={styles.filterField}>
                    <label>PROTOCOL</label>
                    <div className={styles.inputWrap}>
                      <SelectComponent
                        value={localFilters.protocol}
                        onChange={e => setLocalFilters(prev => ({ ...prev, protocol: e.target.value }))}
                        placeholder="All protocols"
                        options={[
                          { value: '', label: 'All protocols' },
                          { value: 'TCP', label: 'TCP' },
                          { value: 'UDP', label: 'UDP' },
                          { value: 'ICMP', label: 'ICMP' },
                          { value: 'IGMP', label: 'IGMP' },
                          { value: 'ICMPv6', label: 'ICMPv6' }
                        ]}
                      />
                    </div>
                  </div>
                  <div className={styles.filterField}>
                    <label>PORT</label>
                    <div className={styles.inputWrap}>
                      <Input type="text" placeholder="e.g. 443" icon={<Icon icon="mdi:door-open" />} value={localFilters.port} onChange={e => setLocalFilters(prev => ({ ...prev, port: e.target.value }))} />
                    </div>
                  </div>
                </div>
                <div className={styles.filterActions}>
                  {error && explorerData && <span className={styles.queryError} role="alert">{error}</span>}
                  <Button variant="ghost" className={styles.clearBtn} onClick={() => runQuery(NO_FILTERS)}>Clear All</Button>
                  <Button className={styles.applyBtn} onClick={() => runQuery(localFilters)}>
                    <Icon icon="mdi:play-circle-outline" width={18} /> Run Query
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {!explorerData?.matchingRecords ? (
          <NoDataFound
            title={explorerData ? 'No Matching Flows' : 'Flow Data Unavailable'}
            description={explorerData ? `No traffic of ${periodText} matches this selection.` : error}
            icon="mdi:database-search-outline"
          />
        ) : (<>
        {/* Section 2: Flow Architecture Sketch */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('topology')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper}>
                <Icon icon="mdi:drawing" width={20} />
              </div>
              <span className={styles.headerTitle}>Flow Journey Sketch <span className={styles.badge}>BLUEPRINT</span></span>
            </div>
            <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.topology ? styles.chevronOpen : ''}`} />
          </div>
          {expandedSections.topology && (
            <div className={styles.accordionContent}>
              <div className={styles.sketchContainer}>
                {/* Horizontal Flow Schema */}
                <div className={styles.sketchCanvas}>
                  <SketchNodes label="SOURCES" nodes={explorerData.sources} color={SOURCE_COLOR} />
                  <SketchLines
                    links={explorerData.sourceLinks}
                    from={explorerData.sources.length}
                    to={explorerData.services.length}
                    color={SOURCE_COLOR}
                  />
                  <div className={styles.sketchColumn}>
                    <div className={styles.columnLabel}>SERVICES</div>
                    {explorerData.services.map((service) => (
                      <div key={service.name} className={styles.sketchSlot}>
                        <div className={styles.centralNode}>
                          <div className={styles.serviceDisc}>
                            <Icon icon="mdi:application-cog" width={32} color={SERVICE_COLOR} />
                            <span className={styles.serviceName}>{service.name}</span>
                          </div>
                          <div className={styles.serviceStats}>
                            <span className={styles.serviceStat}>{formatBytes(service.bytes)}</span>
                            <span className={styles.serviceStat}>{formatNumber(service.conversations)} CONVERSATIONS</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <SketchLines
                    links={explorerData.destinationLinks}
                    from={explorerData.services.length}
                    to={explorerData.destinations.length}
                    color={DESTINATION_COLOR}
                  />
                  <SketchNodes label="DESTINATIONS" nodes={explorerData.destinations} color={DESTINATION_COLOR} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Flow Results Stream */}
        <div className={styles.accordion}>
          <div className={styles.accordionHeader} onClick={() => toggleSection('results')}>
            <div className={styles.headerLeft}>
              <div className={styles.iconWrapper}>
                <Icon icon="mdi:database-search" width={20} />
              </div>
              <span className={styles.headerTitle}>Flow Stream <span className={styles.badge}>RECORDED</span></span>
            </div>
            <div className={styles.headerRight}>
              <div className={styles.liveIndicator}>
                {!hasDateRange && <span className={styles.pulseDot} />}
                LATEST {streams.length}
              </div>
              <Icon icon="mdi:chevron-down" className={`${styles.chevron} ${expandedSections.results ? styles.chevronOpen : ''}`} />
            </div>
          </div>
          {expandedSections.results && (
            <div className={styles.accordionContentNoPadding}>
              <div className={styles.statsStrip}>
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>MATCHING RECORDS</span>
                  <span className={styles.statValue}>{formatNumber(explorerData.matchingRecords)}</span>
                </div>
                <div className={styles.statDivider} />
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>DATA TRANSFERRED</span>
                  <span className={styles.statValue}>{formatBytes(explorerData.totalBytes)}</span>
                </div>
                <div className={styles.statDivider} />
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>UNIQUE SOURCES</span>
                  <span className={styles.statValue}>{formatNumber(explorerData.uniqueSources)}</span>
                </div>
              </div>

              <div className={styles.explorerTableContainer} style={{ maxHeight: '450px', overflowY: 'auto' }}>
                <table className={styles.explorerTable}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 10, backgroundColor: 'var(--color-bg-secondary)' }}>
                    <tr>
                      <th>TIMESTAMP</th>
                      <th>SOURCE <span className={styles.subHeader}>PORT</span></th>
                      <th>DESTINATION <span className={styles.subHeader}>PORT</span></th>
                      <th>PROTO</th>
                      <th>APPLICATION</th>
                      <th>VOLUME</th>
                      <th>DURATION</th>
                      <th>SEEN BY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedStreams.map((flow, idx) => (
                      <tr key={idx} className={styles.flowRow}>
                        <td className={styles.timeCell}>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--color-text-primary)' }}>{formatTime(flow.time, { seconds: true })}</span>
                            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{formatDay(flow.time)}</span>
                          </div>
                        </td>
                        <td>
                          <div className={styles.ipGroup}>
                            <span className={styles.ipText}>{flow.source}</span>
                            <span className={styles.portText}>{flow.sourcePort}</span>
                          </div>
                        </td>
                        <td>
                          <div className={styles.ipGroup}>
                            <span className={styles.ipText}>{flow.destination}</span>
                            <span className={styles.portText}>{flow.destinationPort}</span>
                          </div>
                        </td>
                        <td><span className={styles.protoBadge}>{flow.protocol}</span></td>
                        <td><span className={styles.appBadge}>{flow.application}</span></td>
                        <td>
                          <div className={styles.volumeGroup}>
                            <span className={styles.volumeText}>{formatBytes(flow.bytes)}</span>
                            <span className={styles.packetText}>{formatNumber(flow.packets)} pkts</span>
                          </div>
                        </td>
                        <td className={styles.monoText}>{flow.durationSeconds == null ? '-' : `${flow.durationSeconds} s`}</td>
                        <td>
                          <span className={styles.seenBy}>{flow.seenBy}</span>
                        </td>
                      </tr>
                    ))}
                    {streams.length === 0 && (
                      <tr>
                        <td colSpan={8} className={styles.monoText}>
                          The single records of this period are already deleted (Settings &gt; Data Retention). The totals are kept.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {streams.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderTop: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-primary)' }}>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    Showing {((page - 1) * itemsPerPage) + 1} to {Math.min(page * itemsPerPage, streams.length)} of {streams.length} entries
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCurrentPage(page - 1)}
                      disabled={page === 1}
                      style={{ height: '32px', fontSize: '12px' }}
                    >
                      <Icon icon="mdi:chevron-left" width={16} /> Previous
                    </Button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).filter(p => p === 1 || p === totalPages || Math.abs(page - p) <= 1).map((number, index, array) => {
                        if (index > 0 && number - array[index - 1] > 1) {
                          return <span key={`ellipsis-${number}`} style={{ color: 'var(--color-text-muted)', padding: '0 4px' }}>...</span>;
                        }
                        return (
                          <Button
                            key={number}
                            variant={page === number ? "primary" : "ghost"}
                            size="sm"
                            onClick={() => setCurrentPage(number)}
                            style={{ height: '32px', width: '32px', padding: 0, fontSize: '12px' }}
                          >
                            {number}
                          </Button>
                        );
                      })}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCurrentPage(page + 1)}
                      disabled={page === totalPages}
                      style={{ height: '32px', fontSize: '12px' }}
                    >
                      Next <Icon icon="mdi:chevron-right" width={16} />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        </>)}
      </div>
    </div>
  );
};
