'use client';

import sharedStyles from '@/components/features/network-topology/shared/styles.module.css';
import { DeviceDetailSidebar } from '@/components/features/network-topology/device-detail-sidebar';
import { LinkDetailSidebar } from '@/components/features/network-topology/link-detail-sidebar';
import { Button } from '@/components/ui/button';
import { NoDataFound } from '@/components/ui/no-data-found';
import { SelectComponent as Select } from '@/components/ui/select';
import { Loader } from '@/components/ui/loader';
import { TopologySidebarSkeleton } from '@/components/ui/skeleton-loaders/network-topology-skeleton';
import { useNetworkTopology } from '@/hooks/network-topology';
import { useCytoscape } from '@/hooks/network-topology/useCytoscape';
import { LAYOUT_OPTIONS } from '@/utils/network-topology/layouts';
import {
  getDeviceKindName,
  buildDeviceTree,
  getDeviceIconName,
  getIconDataUri,
  STATUS_COLORS,
  getTopologyViews,
  filterByView,
} from '@/utils/network-topology/utils';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';

const STATUS_CLASS = { online: sharedStyles.statusOnline, offline: sharedStyles.statusOffline };

const TopologySearchInput = ({
  value,
  onChange,
  onSubmit,
  onClearInput,
  placeholder,
  className,
  canSubmit,
}) => {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className={clsx(sharedStyles.searchWrapper, className)}>
      <Icon icon="mdi:magnify" width={16} className={sharedStyles.searchLeadIcon} />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onKeyDown={handleKeyDown}
        className={sharedStyles.searchInput}
        aria-label={placeholder}
      />
      {value && (
        <button
          type="button"
          className={sharedStyles.searchClear}
          onClick={onClearInput}
          aria-label="Clear search input"
        >
          <Icon icon="mdi:close-circle" width={14} />
        </button>
      )}
      <button
        type="button"
        className={clsx(
          sharedStyles.searchBtn,
          !canSubmit && sharedStyles.searchBtnDisabled
        )}
        onClick={onSubmit}
        disabled={!canSubmit}
        aria-label="Apply search filter"
        title={canSubmit ? 'Apply search' : 'Enter text to search'}
      >
        <Icon icon="mdi:arrow-right" width={16} />
      </button>
    </div>
  );
};

export const NetworkTopologyContent = () => {
  const cyRef = useRef(null);
  const containerRef = useRef(null);
  const deviceTreeRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusSpotlight, setFocusSpotlight] = useState(false);
  const [selectedConnection, setSelectedConnection] = useState(null);
  const [hovered, setHovered] = useState(null);

  const {
    viewMode,
    setViewMode,
    selectedDevice,
    setSelectedDevice,
    showDeviceModal,
    setShowDeviceModal,
    searchQuery,
    setSearchQuery,
    handleResetSearch,
    layoutType,
    setLayoutType,
    expandedNodes,
    setExpandedNodes,
    focusedNode,
    setFocusedNode,
    topologyData,
    isLoadingTopology,
    isRefreshing,
    topologyError,
    refreshTopology,
  } = useNetworkTopology();

  const [localSearch, setLocalSearch] = useState(searchQuery || '');

  useEffect(() => {
    setLocalSearch(searchQuery || '');
  }, [searchQuery]);

  const trimmedSearch = localSearch.trim();
  const canSubmitSearch = trimmedSearch.length > 0;

  const handleSearchSubmit = () => {
    if (!canSubmitSearch) return;
    setSearchQuery(trimmedSearch);
  };

  const handleClearSearchInput = () => {
    setLocalSearch('');
    if (searchQuery) setSearchQuery('');
  };

  const handleRemoveSearchFilter = () => {
    setSearchQuery('');
    setLocalSearch('');
  };

  const styles = sharedStyles;
  const showTopologySkeleton = isLoadingTopology && !topologyData;

  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreen]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const { resetFocus, selectDevice } = useCytoscape({
    containerRef,
    cyRef,
    viewMode,
    layoutType,
    topologyData,
    searchQuery,
    focusSpotlight,
    showDeviceModal,
    selectedConnection,
    setSelectedConnection,
    setFocusedNode,
    focusedNode,
    setSelectedDevice,
    setShowDeviceModal,
    setHovered,
  });

  // Zoom around the CENTER of the viewport (not a corner), so content stays put.
  const zoomBy = (factor) => {
    const cy = cyRef.current;
    if (!cy || cy.destroyed()) return;
    cy.animate({
      zoom: {
        level: cy.zoom() * factor,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
      },
      duration: 300,
    });
  };

  const handleZoomIn = () => zoomBy(1.3);

  const handleZoomOut = () => zoomBy(1 / 1.3);

  const handleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
  };

  // On: the core switches; off: all devices. A selected device or a search would hide either
  const handleFocusView = () => {
    handleRemoveSearchFilter();
    resetFocus();
    setFocusSpotlight((prev) => !prev);
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    resetFocus();
    setExpandedNodes({ root: true });
    await refreshTopology(true);
  };

  const handleExportPNG = async () => {
    const cy = cyRef.current;
    if (!cy || cy.destroyed() || cy.elements().length === 0) return;

    const width = cy.width();
    const height = cy.height();
    if (!width || !height) return;

    const bg =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--color-bg-primary')
        .trim() || '#0a0f1a';

    try {
      const pngBlob = await cy.png({
        output: 'blob-promise',
        bg,
        full: false,
        maxWidth: Math.min(Math.round(width * 2), 4096),
        maxHeight: Math.min(Math.round(height * 2), 4096),
      });
      const url = URL.createObjectURL(pngBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `topology-${viewMode}-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Failed to export topology PNG:', error);
    }
  };

  const views = useMemo(() => getTopologyViews(topologyData?.devices || []), [topologyData]);
  const currentView = views.find((v) => v.value === viewMode) || views[0];

  // The devices of the selected type are gone: show all
  useEffect(() => {
    if (topologyData && currentView.value !== viewMode) setViewMode(currentView.value);
  }, [topologyData, currentView, viewMode, setViewMode]);

  const deviceMap = useMemo(
    () => new Map((topologyData?.devices || []).map((d) => [d.id, d])),
    [topologyData]
  );
  const shown = useMemo(() => filterByView(topologyData, viewMode), [topologyData, viewMode]);
  const groups = useMemo(
    () => buildDeviceTree(topologyData?.devices || [], currentView, searchQuery),
    [topologyData, currentView, searchQuery]
  );
  // A search opens the groups with a match
  const isOpen = (id) => (searchQuery ? expandedNodes[id] !== false : Boolean(expandedNodes[id]));
  const toggleFolder = (id) => setExpandedNodes((prev) => ({ ...prev, [id]: !isOpen(id) }));

  const renderFolder = (id, name, count, children) => (
    <div key={id} className={styles.treeNode}>
      <div className={styles.treeNodeLabel} onClick={() => toggleFolder(id)} title={name}>
        <Icon
          icon={isOpen(id) ? 'mdi:chevron-down' : 'mdi:chevron-right'}
          width={16}
          height={16}
          className={styles.treeNodeChevron}
        />
        <Icon icon="mdi:folder" width={16} height={16} className={styles.treeNodeIcon} />
        <span className={styles.treeNodeText}>{name}</span>
        <span className={styles.treeNodeIp}>{count}</span>
      </div>
      {isOpen(id) && <div className={styles.treeNodeChildren}>{children()}</div>}
    </div>
  );

  // Click: the device and its connections on the map. Double click: its details as well
  const renderDevice = (device) => (
    <div key={device.id} className={styles.treeNode}>
      <div
        data-tree-device-id={device.id}
        className={clsx(
          styles.treeNodeLabel,
          styles.treeNodeDevice,
          focusedNode === device.id && styles.treeNodeFocused
        )}
        onClick={() => selectDevice(device.id)}
        onDoubleClick={() => selectDevice(device.id, true)}
      >
        <Icon
          icon={getDeviceIconName(device.type)}
          width={16}
          height={16}
          className={clsx(styles.treeNodeIcon, STATUS_CLASS[device.status])}
        />
        <span className={styles.treeNodeName}>
          <span className={styles.treeNodeText}>{device.name}</span>
          {device.name !== device.ip && <span className={styles.treeNodeIp}>{device.ip}</span>}
        </span>
      </div>
    </div>
  );

  // The selected device: only its group stays open in the list, scrolled to the device
  const focusedGroup = groups.find((g) => g.devices.some((d) => d.id === focusedNode))?.id;
  useEffect(() => {
    if (!focusedNode || !focusedGroup) return undefined;
    setExpandedNodes({ root: true, [focusedGroup]: true });
    const timer = setTimeout(() => {
      deviceTreeRef.current
        ?.querySelector(`[data-tree-device-id="${focusedNode}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 50);
    return () => clearTimeout(timer);
  }, [focusedNode, focusedGroup, setExpandedNodes]);

  // The cables of the selected device; localPort is the port on this device
  const selectedConnections = useMemo(() => {
    if (!selectedDevice) return [];
    return (topologyData?.connections || [])
      .filter((c) => c.source === selectedDevice.id || c.target === selectedDevice.id)
      .map((c) => {
        const isSource = c.source === selectedDevice.id;
        const neighbour = deviceMap.get(isSource ? c.target : c.source);
        return {
          id: c.id,
          target: neighbour.name,
          type: neighbour.type,
          ip: neighbour.ip,
          status: neighbour.status,
          localPort: (isSource ? c.source_port : c.target_port).name,
          remotePort: (isSource ? c.target_port : c.source_port).name,
          bandwidth: c.bandwidth,
        };
      })
      .sort((a, b) => a.target.localeCompare(b.target) || String(a.localPort).localeCompare(String(b.localPort)));
  }, [selectedDevice, topologyData, deviceMap]);

  const currentViewHasDevices = groups.length > 0;
  const statuses = ['online', 'offline', ...(shown.devices.some((d) => d.status === 'unknown') ? ['unknown'] : [])];
  const mapTypes = [...new Set(shown.devices.map((d) => d.type))].sort();

  return (
    <div className={styles.networkTopology}>
      {/* Header */}
      <div className={styles.headerContainer}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <Icon
              icon="mdi:sitemap"
              width={24}
              height={24}
              className={styles.headerIcon}
            />
            <h1 className={styles.title}>Network Topology</h1>
            <div className={styles.headerStats}>
              <span className={styles.statBadge}>
                <Icon icon="mdi:server-network" width={16} height={16} />
                {currentView.count} Devices
              </span>
              <span className={styles.statBadge}>
                <Icon icon="mdi:connection" width={16} height={16} />
                {shown.connections.length} Connections
              </span>
            </div>
          </div>
          <div className={styles.headerRight}>
            <div className={styles.searchBar}>
              <TopologySearchInput
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                onSubmit={handleSearchSubmit}
                onClearInput={handleClearSearchInput}
                placeholder="Search devices..."
                canSubmit={canSubmitSearch}
              />
            </div>
          </div>
        </div>

        {searchQuery && (
          <div className={styles.filterTagsRow}>
            <Icon icon="mdi:filter-check" width={14} className={styles.filterTagsIcon} />
            <span className={styles.filterTagsLabel}>Active Filters:</span>
            <span className={styles.filterTag}>
              <span className={styles.filterTagKey}>Search</span>
              <span className={styles.filterTagValue}>{searchQuery}</span>
              <button
                type="button"
                className={styles.filterTagClose}
                onClick={handleRemoveSearchFilter}
                aria-label="Remove search filter"
              >
                <Icon icon="mdi:close" width={12} />
              </button>
            </span>
            <button
              type="button"
              className={styles.resetAllBtn}
              onClick={() => {
                handleResetSearch();
                setLocalSearch('');
              }}
            >
              <Icon icon="mdi:close-circle-outline" width={13} />
              Reset All
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className={styles.content}>
        {/* Left Sidebar - Device Tree */}
        <div className={styles.leftSidebar}>
          {/* One tab per device type */}
          {views.length > 2 && (
            <div className={styles.viewTabs}>
              {views.map((view) => (
                <Button
                  key={view.value}
                  variant="outline"
                  className={clsx(styles.viewTab, viewMode === view.value && styles.viewTabActive)}
                  onClick={() => setViewMode(view.value)}
                  title={`${view.title} (${view.count})`}
                  aria-label={view.title}
                >
                  <Icon
                    icon={view.value === 'all' ? 'mdi:sitemap' : getDeviceIconName(view.title)}
                    width={20}
                    height={20}
                  />
                  <span className={styles.viewTabName}>{view.value === 'all' ? 'All' : view.title}</span>
                </Button>
              ))}
            </div>
          )}

          {/* Device Tree */}
          <div className={styles.deviceTree} ref={deviceTreeRef}>
            {showTopologySkeleton && <TopologySidebarSkeleton />}
            {!isLoadingTopology && topologyError && (
              <div className={styles.statePanel}>
                <Icon icon="mdi:alert-circle-outline" width={24} height={24} />
                <span>{topologyError}</span>
              </div>
            )}
            {!isLoadingTopology &&
              currentViewHasDevices &&
              renderFolder(
                'root',
                currentView.title,
                groups.reduce((sum, g) => sum + g.devices.length, 0),
                () => groups.map((g) => renderFolder(g.id, g.name, g.devices.length, () => g.devices.map(renderDevice)))
              )}
            {!isLoadingTopology && !topologyError && !currentViewHasDevices && (
              <div style={{ padding: '24px 16px' }}>
                <NoDataFound
                  title="No Devices Found"
                  description="No topology data available for this view."
                  icon="mdi:lan-disconnect"
                />
              </div>
            )}
          </div>

          {/* Legend */}
          <div className={styles.legend}>
            <div className={styles.legendTitle}>Legend</div>
            <div className={styles.legendItems}>
              {statuses.map((status) => (
                <div key={status} className={styles.legendItem}>
                  <span className={styles.legendDot} style={{ backgroundColor: STATUS_COLORS[status] }} />
                  <span className={styles.legendStatus}>{status}</span>
                </div>
              ))}
              {mapTypes.map((type) => (
                <div key={type} className={styles.legendItem}>
                  {/* the same picture as on the map */}
                  <img src={getIconDataUri(type)} alt="" width={14} height={14} />
                  <span>{type}</span>
                </div>
              ))}
            </div>
            <div className={styles.legendNote}>Bigger circle = more connections</div>
          </div>
        </div>

        {/* Center - Topology Canvas */}
        <div
          className={clsx(
            styles.topologyCanvas,
            isFullscreen && styles.topologyCanvasExpanded
          )}
        >
          {/* Top Toolbar */}
          <div className={styles.canvasToolbar}>
            <div className={styles.canvasToolbarLeft}>
              <div className={styles.layoutSelector}>
                <Select
                  value={layoutType}
                  options={LAYOUT_OPTIONS}
                  onChange={(e) => setLayoutType(e.target.value)}
                  isSearchable={false}
                  isClearable={false}
                  placeholder="Select Layout"
                />
              </div>
              <Button
                variant="outline"
                className={clsx(
                  styles.toolbarBtn,
                  isRefreshing && styles.toolbarBtnSpin
                )}
                onClick={handleRefresh}
                title="Refresh topology"
                aria-label="Refresh topology"
                disabled={isRefreshing}
              >
                <Icon icon="mdi:refresh" width={18} height={18} />
              </Button>
            </div>
            <div className={styles.canvasToolbarRight}>
              <button
                type="button"
                className={clsx(
                  styles.focusToggleBtn,
                  focusSpotlight && styles.focusToggleBtnActive
                )}
                onClick={handleFocusView}
                aria-pressed={focusSpotlight}
                title={
                  focusSpotlight
                    ? 'Only the core switches. Select one to see its connections. Click here to show all devices.'
                    : 'All devices. Click to show only the core switches.'
                }
              >
                <Icon icon="mdi:target-variant" width={16} height={16} />
                <span>Focus View</span>
                <span className={styles.focusToggleTrack} aria-hidden="true">
                  <span className={styles.focusToggleThumb} />
                </span>
              </button>
              <Button
                variant="outline"
                className={styles.toolbarBtn}
                onClick={handleExportPNG}
                title="Export current view as PNG"
                aria-label="Export current view as PNG"
                disabled={isLoadingTopology || !currentViewHasDevices}
              >
                <Icon icon="mdi:image-outline" width={18} height={18} />
              </Button>
            </div>
          </div>

          {/* Cytoscape Container */}
          <div className={styles.cytoscape}>
            {/* 
              IMPORTANT: Cytoscape needs an empty, dedicated DOM node. 
              React children must not be inside containerRef because Cytoscape mutates its children.
            */}
            <div ref={containerRef} style={{ position: 'absolute', inset: 0, zIndex: 1 }} />

            <div style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none' }}>
              {hovered && (
                <div
                  className={styles.mapTooltip}
                  style={{
                    left: hovered.left ? hovered.x - hovered.gap : hovered.x,
                    top: hovered.y,
                    transform: `translate(${hovered.left ? '-100%' : '0'}, -50%)`,
                  }}
                >
                  <strong>{hovered.device.name}</strong>
                  <span>{hovered.device.ip}</span>
                  <span>{getDeviceKindName(hovered.device)}</span>
                  <span>
                    <b style={{ color: STATUS_COLORS[hovered.device.status] }}>{hovered.device.status}</b>
                    {` • ${hovered.device.connections} connection${hovered.device.connections === 1 ? '' : 's'}`}
                  </span>
                </div>
              )}
              {topologyData && currentViewHasDevices && (
                <div className={styles.mapHint}>
                  Click a device to see its connections • Double-click for details • Click a line for its traffic
                </div>
              )}
              <Loader show={showTopologySkeleton} fullScreen={false} message="Loading the topology..." />
              {!isLoadingTopology && topologyError && !topologyData && (
                <div className={styles.canvasState} style={{ pointerEvents: 'auto' }}>
                  <Icon icon="mdi:alert-circle-outline" width={32} height={32} />
                  <span>{topologyError}</span>
                </div>
              )}
              {!isLoadingTopology && !topologyError && !currentViewHasDevices && (
                <div
                  style={{
                    display: 'flex',
                    width: '100%',
                    height: '100%',
                    justifyContent: 'center',
                    alignItems: 'center',
                    pointerEvents: 'auto'
                  }}
                >
                  <div style={{ maxWidth: '400px' }}>
                    <NoDataFound
                      title="Topology Empty"
                      description="Try adjusting your filters or switching views to map devices."
                      icon="mdi:sitemap-outline"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Controls */}
          <div className={styles.rightControls}>
            <Button
              variant="outline"
              className={styles.controlBtn}
              onClick={handleZoomIn}
              title="Zoom In"
            >
              <Icon icon="mdi:plus" width={20} height={20} />
            </Button>
            <Button
              variant="outline"
              className={styles.controlBtn}
              onClick={handleZoomOut}
              title="Zoom Out"
            >
              <Icon icon="mdi:minus" width={20} height={20} />
            </Button>
            <Button
              variant="outline"
              className={styles.controlBtn}
              onClick={resetFocus}
              title="Fit & recenter"
            >
              <Icon icon="mdi:target" width={20} height={20} />
            </Button>
            <Button
              variant="outline"
              className={styles.controlBtn}
              onClick={handleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              <Icon
                icon={isFullscreen ? 'mdi:fullscreen-exit' : 'mdi:fullscreen'}
                width={20}
                height={20}
              />
            </Button>
          </div>
        </div>
      </div>

      {/* Device Detail Sidebar */}
      <DeviceDetailSidebar
        device={selectedDevice}
        connections={selectedConnections}
        isOpen={showDeviceModal}
        onClose={() => selectDevice(focusedNode, false)}
      />

      {/* Link Detail Sidebar (opened when clicking a connection line) */}
      <LinkDetailSidebar
        connection={selectedConnection}
        deviceMap={deviceMap}
        isOpen={Boolean(selectedConnection) && !showDeviceModal}
        onInspectDevice={(deviceId) => selectDevice(deviceId, true)}
        onClose={() => setSelectedConnection(null)}
      />
    </div>
  );
};
