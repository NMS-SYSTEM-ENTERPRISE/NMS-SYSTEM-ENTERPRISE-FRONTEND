'use client';

import sharedStyles from '@/components/features/network-topology/shared/styles.module.css';
import { DeviceDetailSidebar } from '@/components/features/topology/device-detail-sidebar';
import { LinkDetailSidebar } from '@/components/features/topology/link-detail-sidebar';
import { Button } from '@/components/ui/button';
import { NoDataFound } from '@/components/ui/no-data-found';
import { SelectComponent as Select } from '@/components/ui/select';
import {
  TopologyCanvasSkeleton,
  TopologySidebarSkeleton,
} from '@/components/ui/skeleton-loaders/network-topology-skeleton';
import { useNetworkTopology } from '@/hooks/network-topology';
import { useCytoscape } from '@/hooks/network-topology/useCytoscape';
import { getDeviceIconName, isNodeInViewMode } from '@/utils/network-topology/utils';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const LAYOUT_OPTIONS = [
  { value: 'cose', label: 'Force-Directed' },
  { value: 'circle', label: 'Circle' },
  { value: 'concentric', label: 'Concentric' },
  { value: 'grid', label: 'Grid' },
  { value: 'breadthfirst', label: 'Hierarchical' },
];

const TIME_OPTIONS = [
  { value: 1, label: 'Last 1 Hour' },
  { value: 6, label: 'Last 6 Hours' },
  { value: 12, label: 'Last 12 Hours' },
  { value: 24, label: 'Last 24 Hours' },
  { value: 168, label: 'Last 7 Days' },
];

// View tabs are built DYNAMICALLY from the device categories the backend actually
// returns (views: all, switch, cctv, ups, server, …) — not a fixed Network/SDN/Cloud
// set — so every client sees tabs for its own device types, and nothing is hidden.
const VIEW_META = {
  all: { title: 'All Devices', icon: 'mdi:sitemap' },
  switch: { title: 'Switches', icon: 'mdi:lan' },
  router: { title: 'Routers', icon: 'mdi:router' },
  firewall: { title: 'Firewalls', icon: 'mdi:security' },
  gateway: { title: 'Gateways', icon: 'mdi:gate' },
  cctv: { title: 'CCTV', icon: 'mdi:cctv' },
  camera: { title: 'Cameras', icon: 'mdi:cctv' },
  ups: { title: 'UPS', icon: 'mdi:battery-charging' },
  server: { title: 'Servers', icon: 'mdi:server' },
  storage: { title: 'Storage', icon: 'mdi:database' },
  'access-point': { title: 'Access Points', icon: 'mdi:access-point' },
  'access_point': { title: 'Access Points', icon: 'mdi:access-point' },
  controller: { title: 'Controllers', icon: 'mdi:server-network' },
  printer: { title: 'Printers', icon: 'mdi:printer' },
  wireless: { title: 'Wireless', icon: 'mdi:wifi' },
};

// Icon chosen by exact key, else by a keyword in the key, else a neutral shape —
// so a brand-new device category still gets a sensible icon automatically.
const KEYWORD_ICONS = [
  ['switch', 'mdi:lan'], ['router', 'mdi:router'], ['firewall', 'mdi:security'],
  ['cctv', 'mdi:cctv'], ['camera', 'mdi:cctv'], ['ups', 'mdi:battery-charging'],
  ['server', 'mdi:server'], ['storage', 'mdi:database'], ['access', 'mdi:access-point'],
  ['wireless', 'mdi:wifi'], ['wifi', 'mdi:wifi'], ['printer', 'mdi:printer'],
  ['gateway', 'mdi:gate'], ['controller', 'mdi:server-network'],
];

const prettyViewLabel = (key) =>
  VIEW_META[key]?.title ||
  String(key || '')
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase());

const viewIcon = (key) => {
  if (VIEW_META[key]?.icon) return VIEW_META[key].icon;
  const k = String(key || '').toLowerCase();
  const hit = KEYWORD_ICONS.find(([kw]) => k.includes(kw));
  return hit ? hit[1] : 'mdi:shape-outline';
};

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
  const prevFocusedTreeIdRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusSpotlight, setFocusSpotlight] = useState(false);
  const [selectedConnection, setSelectedConnection] = useState(null);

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
    timeRange,
    setTimeRange,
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

  const syncCanvasLayout = useCallback(() => {
    const resizeCanvas = () => {
      if (cyRef.current && !cyRef.current.destroyed()) {
        cyRef.current.resize();
        cyRef.current.fit(null, 60);
      }
    };

    requestAnimationFrame(() => {
      requestAnimationFrame(resizeCanvas);
    });
    setTimeout(resizeCanvas, 50);
    setTimeout(resizeCanvas, 200);
  }, []);

  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    syncCanvasLayout();

    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreen, syncCanvasLayout]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const { resetFocus, focusOnNode } = useCytoscape({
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

  const handleFitView = () => {
    const cy = cyRef.current;
    if (cy && !cy.destroyed()) {
      cy.animate({
        fit: { padding: 60 },
        duration: 500,
        easing: 'ease-in-out-cubic',
      });
    }
  };

  const handleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
  };

  const handleResetView = () => {
    if (cyRef.current && !cyRef.current.destroyed()) {
      resetFocus(cyRef.current);
      setFocusedNode(null);
      setSelectedDevice(null);
      setShowDeviceModal(false);
      setSelectedConnection(null);
    }
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;

    setFocusedNode(null);
    setSelectedDevice(null);
    setShowDeviceModal(false);
    setSelectedConnection(null);
    setExpandedNodes({});

    if (cyRef.current && !cyRef.current.destroyed()) {
      resetFocus(cyRef.current);
    }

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

  // Render device tree recursively
  const renderTreeNode = (node, depth = 0) => {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expandedNodes[node.name];
    const isDevice = !!node.id;

    const getStatusColor = (status) => {
      switch (status) {
        case 'online':
          return styles.statusOnline;
        case 'offline':
          return styles.statusOffline;
        case 'warning':
          return styles.statusWarning;
        default:
          return '';
      }
    };

    const handleNodeClick = () => {
      if (hasChildren) {
        setExpandedNodes((prev) => ({
          ...prev,
          [node.name]: !prev[node.name],
        }));
      } else if (isDevice && cyRef.current && !cyRef.current.destroyed()) {
        // Single-click: focus this device & its direct connections on canvas
        const cyNode = cyRef.current.getElementById(node.id);
        if (cyNode && cyNode.length > 0) {
          const deviceData = cyNode.data();
          const panelWidth = showDeviceModal && deviceData.ip ? 500 : 0;
          focusOnNode(cyRef.current, cyNode, panelWidth);
          setFocusedNode(node.id);
        }
      }
    };

    const handleNodeDoubleClick = () => {
      if (!hasChildren && isDevice && cyRef.current && !cyRef.current.destroyed()) {
        // Double-click: focus and open Overview sidebar
        const cyNode = cyRef.current.getElementById(node.id);
        if (cyNode && cyNode.length > 0) {
          const deviceData = cyNode.data();
          const panelWidth = deviceData.ip ? 500 : 0;
          focusOnNode(cyRef.current, cyNode, panelWidth);
          setFocusedNode(node.id);
          if (deviceData.ip) {
            setSelectedDevice({
              ...deviceData,
              label: deviceData.label || deviceData.name,
            });
            setShowDeviceModal(true);
          }
        }
      }
    };

    return (
      <div key={node?.name || node?.id} className={styles.treeNode}>
        <div
          data-tree-device-id={!hasChildren && isDevice ? node.id : undefined}
          title={isDevice ? `${node?.name}${node?.ip ? ` (${node.ip})` : ''}` : node?.name}
          className={`${styles.treeNodeLabel} ${isDevice ? styles.treeNodeDevice : ''
            } ${focusedNode === node?.id ? styles.treeNodeFocused : ''}`}
          onClick={handleNodeClick}
          onDoubleClick={handleNodeDoubleClick}
        >
          {hasChildren && (
            <Icon
              icon={isExpanded ? 'mdi:chevron-down' : 'mdi:chevron-right'}
              width={16}
              height={16}
              className={styles.treeNodeChevron}
            />
          )}
          {!hasChildren && <span className={styles.treeNodeSpacer}></span>}
          <Icon
            icon={getDeviceIconName(node?.type)}
            width={16}
            height={16}
            className={`${styles.treeNodeIcon} ${isDevice ? getStatusColor(node.status) : ''
              }`}
          />
          <span className={styles.treeNodeText}>{node?.name}</span>
          {isDevice && node.ip && (
            <span className={styles.treeNodeIp}>{node.ip}</span>
          )}
        </div>
        {hasChildren && isExpanded && (
          <div className={styles.treeNodeChildren}>
            {node.children.map((child) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const filterTree = (node, query) => {
    if (!node) return null;
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return node;

    const matchesNode =
      String(node.name || '')
        .toLowerCase()
        .includes(normalizedQuery) ||
      String(node.ip || '')
        .toLowerCase()
        .includes(normalizedQuery);
    const children = (node.children || [])
      .map((child) => filterTree(child, query))
      .filter(Boolean);

    if (matchesNode || children.length > 0) {
      return { ...node, children };
    }
    return null;
  };

  // Set of device ids that have at least one real link (used only to pick the
  // default view — the connected backbone — not to hide anything).
  const connectedIds = useMemo(() => {
    const ids = new Set();
    (topologyData?.connections || []).forEach((c) => {
      ids.add(c.source);
      ids.add(c.target);
    });
    return ids;
  }, [topologyData]);

  const deviceLookupMap = useMemo(
    () => new Map((topologyData?.devices || []).map((d) => [d.id, d])),
    [topologyData]
  );

  // Tabs = the real category views the backend returns, non-empty only.
  // Order: "All" first, then categories by device count (largest first).
  const availableViews = useMemo(() => {
    const views = topologyData?.views || {};
    const keys = Object.keys(views).filter(
      (k) => (views[k]?.children?.length || 0) > 0
    );
    const cats = keys
      .filter((k) => k !== 'all')
      .sort(
        (a, b) => (views[b].children?.length || 0) - (views[a].children?.length || 0)
      );
    const ordered = [];
    if (views.all?.children?.length) ordered.push('all');
    ordered.push(...cats);
    return ordered.map((key) => ({
      value: key,
      title: prettyViewLabel(key),
      icon: viewIcon(key),
    }));
  }, [topologyData]);

  // The default view = the category whose devices carry the most links (the
  // connected topology, i.e. Switches here). Chosen once per load; the user can
  // freely switch afterwards.
  const primaryView = useMemo(() => {
    const views = topologyData?.views || {};
    const cats = Object.keys(views).filter(
      (k) => k !== 'all' && views[k]?.children?.length
    );
    if (!cats.length) return views.all?.children?.length ? 'all' : null;
    let best = cats[0];
    let bestN = -1;
    cats.forEach((k) => {
      const n = (views[k].children || []).filter((c) => connectedIds.has(c.id)).length;
      if (n > bestN) {
        bestN = n;
        best = k;
      }
    });
    return best;
  }, [topologyData, connectedIds]);

  const didInitViewRef = useRef(false);

  // Pick the primary view once when data first arrives.
  useEffect(() => {
    if (didInitViewRef.current) return;
    if (!availableViews.length || !primaryView) return;
    didInitViewRef.current = true;
    if (viewMode !== primaryView) setViewMode(primaryView);
  }, [availableViews, primaryView, viewMode, setViewMode]);

  // Safety: if the selected view no longer exists, fall back to the first tab.
  useEffect(() => {
    if (!availableViews.length) return;
    if (!availableViews.some((v) => v.value === viewMode)) {
      setViewMode(availableViews[0].value);
    }
  }, [availableViews, viewMode, setViewMode]);

  const currentTopologyData = useMemo(() => {
    let viewData = topologyData?.views?.[viewMode] || topologyData?.views?.all;
    if (!viewData) return null;

    if (viewData.children && topologyData?.devices) {
      const deviceMap = new Map(topologyData.devices.map(d => [d.id, d]));
      const groupedChildren = {};
      const ungroupedChildren = [];

      const processNodes = (nodes) => {
        const result = [];
        nodes.forEach(node => {
          // If the node is already a group from the backend, keep it intact
          if (node.type === 'group' || node.children?.length > 0) {
            result.push({
              ...node,
              children: processNodes(node.children || [])
            });
            return;
          }

          const deviceDetail = deviceMap.get(node.id);
          const groupName = (deviceDetail?.group && deviceDetail.group.length > 0)
            ? deviceDetail.group[0]
            : null;

          // Ensure we are filtering out nodes that don't match the active view tab
          if (!isNodeInViewMode(deviceDetail || node, viewMode)) {
            return;
          }

          if (groupName) {
            if (!groupedChildren[groupName]) {
              groupedChildren[groupName] = [];
            }
            groupedChildren[groupName].push({
              ...node,
              ...deviceDetail, // enrich with full device detail
              label: node.name || deviceDetail?.name || deviceDetail?.label
            });
          } else {
            ungroupedChildren.push({
              ...node,
              ...deviceDetail,
              label: node.name || deviceDetail?.name || deviceDetail?.label
            });
          }
        });
        return result;
      };

      const existingGroups = processNodes(viewData.children);

      const newGroupNodes = Object.keys(groupedChildren).sort().map(gName => ({
        id: `group-by-${gName}`,
        name: gName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()), // Format name nicely
        type: 'group',
        children: groupedChildren[gName]
      }));

      viewData = {
        ...viewData,
        name: prettyViewLabel(viewMode),
        children: [...existingGroups, ...newGroupNodes, ...ungroupedChildren]
      };
    }

    return filterTree(viewData, searchQuery);
  }, [topologyData, viewMode, searchQuery]);

  // Auto-expand the category + device group in the left sidebar and scroll
  // to the selected device whenever a device is clicked on the topology canvas.
  useEffect(() => {
    if (!focusedNode || !currentTopologyData) {
      prevFocusedTreeIdRef.current = focusedNode || null;
      return;
    }
    if (prevFocusedTreeIdRef.current === focusedNode) return;
    prevFocusedTreeIdRef.current = focusedNode;

    const findAncestorFolderNames = (node, targetId, path = []) => {
      if (!node) return null;
      if (node.id === targetId && (!node.children || node.children.length === 0)) {
        return path;
      }
      const nextPath = node.children?.length ? [...path, node.name] : path;
      for (const child of node.children || []) {
        const hit = findAncestorFolderNames(child, targetId, nextPath);
        if (hit) return hit;
      }
      return null;
    };

    const ancestors = findAncestorFolderNames(currentTopologyData, focusedNode);
    if (ancestors && ancestors.length > 0) {
      const nextExpanded = {};
      ancestors.forEach((name) => {
        if (name) nextExpanded[name] = true;
      });
      setExpandedNodes(nextExpanded);
    }

    const rafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const container = deviceTreeRef.current;
        if (!container) return;
        const targetEl = Array.from(
          container.querySelectorAll('[data-tree-device-id]')
        ).find((el) => el.getAttribute('data-tree-device-id') === String(focusedNode));
        if (targetEl) {
          targetEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      });
    });

    return () => cancelAnimationFrame(rafId);
  }, [focusedNode, currentTopologyData, setExpandedNodes]);

  const selectedConnections = useMemo(() => {
    if (!selectedDevice || !topologyData) return [];

    const deviceMap = new Map((topologyData.devices || []).map((d) => [d.id, d]));
    const conns = Array.isArray(topologyData.connections)
      ? topologyData.connections
      : [];

    // One entry per real physical link touching this device (redundant/parallel
    // links to the same neighbour are listed separately, each with its own ports).
    // localPort is always THIS device's port; remotePort is the neighbour's.
    const result = [];
    conns.forEach((conn) => {
      let neighborId;
      let localPort;
      let remotePort;
      if (conn.source === selectedDevice.id) {
        neighborId = conn.target;
        localPort = conn.source_port;
        remotePort = conn.target_port;
      } else if (conn.target === selectedDevice.id) {
        neighborId = conn.source;
        localPort = conn.target_port;
        remotePort = conn.source_port;
      } else {
        return;
      }

      const nb = deviceMap.get(neighborId);
      result.push({
        target: nb?.label || nb?.name || neighborId,
        type: nb?.type || null,
        ip: nb?.ip || null,
        status: nb?.status || null,
        localPort: localPort || null,
        remotePort: remotePort || null,
        bandwidth: conn.bandwidth || null,
        linkType: conn.link_type || conn.connection_type || null,
      });
    });

    // Stable order: by neighbour name, then local port.
    result.sort(
      (a, b) =>
        String(a.target).localeCompare(String(b.target)) ||
        String(a.localPort).localeCompare(String(b.localPort))
    );
    return result;
  }, [selectedDevice, topologyData]);

  // Device + link counts for the view currently selected, so the header matches
  // the canvas (e.g. the CCTV view shows its cameras and 0 links).
  const visibleDeviceCount = useMemo(() => {
    const views = topologyData?.views || {};
    const v = views[viewMode] || views.all;
    return v?.children?.length || 0;
  }, [topologyData, viewMode]);

  const visibleConnectionCount = useMemo(() => {
    const views = topologyData?.views || {};
    const v = views[viewMode] || views.all;
    const ids = new Set((v?.children || []).map((c) => c.id));
    return (topologyData?.connections || []).filter(
      (c) => ids.has(c.source) && ids.has(c.target)
    ).length;
  }, [topologyData, viewMode]);

  const currentViewHasDevices =
    (currentTopologyData?.children || []).length > 0;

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
                {visibleDeviceCount} Devices
              </span>
              <span className={styles.statBadge}>
                <Icon icon="mdi:connection" width={16} height={16} />
                {visibleConnectionCount} Connections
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
          {/* View Mode Tabs — only views that have connected devices are shown */}
          {availableViews.length > 1 && (
            <div className={styles.viewTabs}>
              {availableViews.map((tab) => (
                <Button
                  key={tab.value}
                  variant="outline"
                  className={`${styles.viewTab} ${viewMode === tab.value ? styles.viewTabActive : ''
                    }`}
                  onClick={() => setViewMode(tab.value)}
                  title={tab.title}
                >
                  <Icon icon={tab.icon} width={20} height={20} />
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
              !topologyError &&
              currentViewHasDevices &&
              renderTreeNode(currentTopologyData)}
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
            <div className={styles.legendTitle}>Status Legend</div>
            <div className={styles.legendItems}>
              <div className={styles.legendItem}>
                <div
                  className={`${styles.legendDot} ${styles.legendOnline}`}
                ></div>
                <span>Online</span>
              </div>
              <div className={styles.legendItem}>
                <div
                  className={`${styles.legendDot} ${styles.legendWarning}`}
                ></div>
                <span>Warning</span>
              </div>
              <div className={styles.legendItem}>
                <div
                  className={`${styles.legendDot} ${styles.legendOffline}`}
                ></div>
                <span>Offline</span>
              </div>
            </div>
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
              <div className={styles.layoutSelector} style={{ marginLeft: '12px' }}>
                <Select
                  value={timeRange}
                  options={TIME_OPTIONS}
                  onChange={(e) => setTimeRange(e.target.value)}
                  isSearchable={false}
                  isClearable={false}
                  placeholder="Time Range"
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
                onClick={() => setFocusSpotlight((prev) => !prev)}
                aria-pressed={focusSpotlight}
                title={
                  focusSpotlight
                    ? 'Focus Mode ON (Main Parent clear, unselected devices transparent). Click to show all clearly.'
                    : 'Show All Mode (all devices clear). Click to start with Main Parent focused & rest transparent.'
                }
              >
                <Icon
                  icon={focusSpotlight ? 'mdi:target-variant' : 'mdi:eye-outline'}
                  width={16}
                  height={16}
                />
                <span>{focusSpotlight ? 'Focus View' : 'Show All'}</span>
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
              {showTopologySkeleton && <TopologyCanvasSkeleton />}
              {!isLoadingTopology && topologyError && (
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
              onClick={handleResetView}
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
        onClose={() => {
          setShowDeviceModal(false);
          setSelectedDevice(null);
          const cy = cyRef.current;
          if (cy && !cy.destroyed()) {
            const focused = cy.elements('node.focused');
            if (focused.length > 0) {
              focusOnNode(cy, focused.first(), 0);
            }
          }
        }}
      />

      {/* Link Detail Sidebar (opened when clicking a connection line) */}
      <LinkDetailSidebar
        connection={selectedConnection}
        deviceMap={deviceLookupMap}
        isOpen={Boolean(selectedConnection) && !showDeviceModal}
        onInspectDevice={(deviceId) => {
          setSelectedConnection(null);
          const cy = cyRef.current;
          if (cy && !cy.destroyed()) {
            cy.elements('edge').unselect();
            const cyNode = cy.getElementById(deviceId);
            if (cyNode && cyNode.length > 0) {
              const deviceData = cyNode.data();
              const panelWidth = deviceData.ip ? 500 : 0;
              focusOnNode(cy, cyNode, panelWidth);
              setFocusedNode(deviceId);
              if (deviceData.ip) {
                setSelectedDevice({
                  ...deviceData,
                  label: deviceData.label || deviceData.name,
                });
                setShowDeviceModal(true);
              }
            }
          }
        }}
        onClose={() => {
          setSelectedConnection(null);
          const cy = cyRef.current;
          if (cy && !cy.destroyed()) {
            cy.elements('edge').unselect();
          }
        }}
      />
    </div>
  );
};
