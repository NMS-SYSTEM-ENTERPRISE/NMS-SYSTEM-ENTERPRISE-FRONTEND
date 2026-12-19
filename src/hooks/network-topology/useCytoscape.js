import { useCallback, useEffect, useMemo, useRef } from 'react';
import cytoscape from 'cytoscape';
import { generateElements, getIconDataUri } from '@/utils/network-topology/utils';

const getNodeTier = (node) => {
  const raw = node.data('tier');
  return Number.isInteger(raw) ? raw : 3;
};

const getHierarchyRoots = (cy) => {
  const allNodes = cy.nodes();
  if (allNodes.length === 0) return cy.collection();

  const connectedNodes = allNodes.filter((n) => n.connectedEdges().length > 0);
  const pool = connectedNodes.length > 0 ? connectedNodes : allNodes;

  let minTier = Infinity;
  pool.forEach((n) => {
    const t = getNodeTier(n);
    if (t < minTier) minTier = t;
  });

  return pool.filter((n) => getNodeTier(n) === minTier);
};

// Walk strictly upward (lower tier) from `startNode` to trace the full
// parent -> child -> ... -> sub-child path back to the Main Core root(s).
const getUpstreamLineage = (cy, startNode) => {
  let ancestorNodes = cy.collection();
  let ancestorEdges = cy.collection();
  if (!cy || !startNode || startNode.length === 0) {
    return { ancestorNodes, ancestorEdges };
  }

  const visited = new Set([startNode.id()]);
  const queue = [startNode];

  while (queue.length > 0) {
    const cur = queue.shift();
    const curTier = getNodeTier(cur);

    cur.connectedEdges().forEach((edge) => {
      const other = edge.source().id() === cur.id() ? edge.target() : edge.source();
      if (getNodeTier(other) < curTier) {
        ancestorEdges = ancestorEdges.union(edge);
        if (!visited.has(other.id())) {
          visited.add(other.id());
          ancestorNodes = ancestorNodes.union(other);
          queue.push(other);
        }
      }
    });
  }

  return { ancestorNodes, ancestorEdges };
};

// Top-Down Subtree-Grouped Hierarchy layout:
// - Main Parent(s) sit at the top and step downward tier by tier.
// - Each parent's own children stay clustered beneath it; large leaf fan-outs
//   wrap into compact mini-grids under their parent so the entire hierarchy
//   fits comfortably inside the screen without stretching thousands of px wide.
const layoutTopDownHierarchy = (cy, { animate = true, fit = true } = {}) => {
  const allNodes = cy.nodes();
  if (allNodes.length === 0) return null;

  const COL_W = 145;
  const SUBROW_H = 112;
  const TIER_GAP = 145;
  const BRANCH_GAP = 36;
  const positions = {};

  // No connections in this view (e.g. CCTV / UPS / Servers): lay out all
  // devices in a balanced grid that fits cleanly inside the viewport.
  if (cy.edges().length === 0) {
    const aspect = cy.width() > 0 && cy.height() > 0 ? cy.width() / cy.height() : 1.6;
    const cols = Math.min(allNodes.length, Math.max(4, Math.ceil(Math.sqrt(allNodes.length * aspect))));
    allNodes.forEach((n, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const rowCount = Math.min(cols, allNodes.length - row * cols);
      positions[n.id()] = {
        x: (col - (rowCount - 1) / 2) * COL_W,
        y: row * SUBROW_H,
      };
    });

    const gridLayout = cy.layout({
      name: 'preset',
      positions,
      animate,
      animationDuration: animate ? 450 : 0,
      fit: true,
      padding: 50,
    });
    gridLayout.one('layoutstop', () => {
      if (cy && !cy.destroyed()) {
        cy.resize();
        cy.fit(cy.elements(), 50);
      }
    });
    gridLayout.run();
    return gridLayout;
  }

  const roots = getHierarchyRoots(cy);
  const rootIds = new Set(roots.map((r) => r.id()));

  // Build spanning forest from roots ordered by tier
  const childrenByParent = new Map();
  const visited = new Set();
  const queue = [];

  allNodes.forEach((n) => childrenByParent.set(n.id(), []));

  roots.forEach((r) => {
    visited.add(r.id());
    queue.push(r);
  });

  while (queue.length > 0) {
    const cur = queue.shift();
    const curId = cur.id();
    const curTier = getNodeTier(cur);

    const neighbors = cur
      .connectedEdges()
      .connectedNodes()
      .filter((nb) => nb.id() !== curId && !visited.has(nb.id()))
      .sort((a, b) => getNodeTier(a) - getNodeTier(b));

    neighbors.forEach((nb) => {
      if (!visited.has(nb.id()) && getNodeTier(nb) >= curTier) {
        visited.add(nb.id());
        childrenByParent.get(curId).push(nb);
        queue.push(nb);
      }
    });
  }

  let branchParentCount = 0;
  childrenByParent.forEach((kids) => {
    if (kids.length > 0) branchParentCount += 1;
  });
  const MAX_LEAF_COLS = branchParentCount >= 3 ? 3 : branchParentCount === 2 ? 4 : 5;

  const widthCache = new Map();
  const measureSubtree = (nodeId) => {
    if (widthCache.has(nodeId)) return widthCache.get(nodeId);
    const kids = childrenByParent.get(nodeId) || [];
    if (kids.length === 0) {
      widthCache.set(nodeId, COL_W);
      return COL_W;
    }

    const branchKids = kids.filter((k) => (childrenByParent.get(k.id()) || []).length > 0);
    const leafKids = kids.filter((k) => (childrenByParent.get(k.id()) || []).length === 0);

    const parts = branchKids.map((k) => measureSubtree(k.id()));
    if (leafKids.length > 0) {
      const leafCols = Math.min(leafKids.length, MAX_LEAF_COLS);
      parts.push(leafCols * COL_W);
    }

    const totalPartsW =
      parts.reduce((sum, w) => sum + w, 0) + Math.max(0, parts.length - 1) * BRANCH_GAP;
    const finalW = Math.max(COL_W, totalPartsW);
    widthCache.set(nodeId, finalW);
    return finalW;
  };

  roots.forEach((r) => measureSubtree(r.id()));

  let maxY = 0;

  const placeSubtree = (node, centerX, y) => {
    positions[node.id()] = { x: centerX, y };
    if (y > maxY) maxY = y;

    const kids = childrenByParent.get(node.id()) || [];
    if (kids.length === 0) return;

    const branchKids = kids.filter((k) => (childrenByParent.get(k.id()) || []).length > 0);
    const leafKids = kids.filter((k) => (childrenByParent.get(k.id()) || []).length === 0);

    const blocks = branchKids.map((k) => ({
      kind: 'branch',
      node: k,
      w: measureSubtree(k.id()),
    }));

    if (leafKids.length > 0) {
      const leafCols = Math.min(leafKids.length, MAX_LEAF_COLS);
      blocks.push({
        kind: 'leaves',
        nodes: leafKids,
        cols: leafCols,
        w: leafCols * COL_W,
      });
    }

    const totalW =
      blocks.reduce((sum, b) => sum + b.w, 0) + Math.max(0, blocks.length - 1) * BRANCH_GAP;
    let cursorX = centerX - totalW / 2;
    const childY = y + TIER_GAP;

    blocks.forEach((block) => {
      const blockCenterX = cursorX + block.w / 2;
      if (block.kind === 'branch') {
        placeSubtree(block.node, blockCenterX, childY);
      } else {
        block.nodes.forEach((leaf, idx) => {
          const row = Math.floor(idx / block.cols);
          const col = idx % block.cols;
          const rowCount = Math.min(block.cols, block.nodes.length - row * block.cols);
          const lx = blockCenterX + (col - (rowCount - 1) / 2) * COL_W;
          const ly = childY + row * SUBROW_H;
          if (ly > maxY) maxY = ly;
          positions[leaf.id()] = { x: lx, y: ly };
        });
      }
      cursorX += block.w + BRANCH_GAP;
    });
  };

  // Place roots side-by-side at the top row, each centered over its subtree
  const rootWidths = roots.map((r) => measureSubtree(r.id()));
  const totalRootW =
    rootWidths.reduce((sum, w) => sum + w, 0) + Math.max(0, roots.length - 1) * BRANCH_GAP;
  let rootCursorX = -totalRootW / 2;
  roots.forEach((r, idx) => {
    const rw = rootWidths[idx];
    placeSubtree(r, rootCursorX + rw / 2, 0);
    rootCursorX += rw + BRANCH_GAP;
  });

  // Place any truly disconnected/isolated devices in a neat grid below the tree
  const isolated = allNodes.filter((n) => !visited.has(n.id()) && !rootIds.has(n.id()));
  if (isolated.length > 0) {
    const isoCols = Math.min(isolated.length, 7);
    const isoStartY = maxY + TIER_GAP;
    isolated.forEach((n, idx) => {
      const row = Math.floor(idx / isoCols);
      const col = idx % isoCols;
      const rowCount = Math.min(isoCols, isolated.length - row * isoCols);
      positions[n.id()] = {
        x: (col - (rowCount - 1) / 2) * COL_W,
        y: isoStartY + row * SUBROW_H,
      };
    });
  }

  const layout = cy.layout({
    name: 'preset',
    positions,
    animate,
    animationDuration: animate ? 450 : 0,
    fit,
    padding: 50,
  });
  if (fit) {
    layout.one('layoutstop', () => {
      if (cy && !cy.destroyed() && cy.elements('.focused').length === 0) {
        cy.resize();
        cy.fit(cy.elements(), 50);
      }
    });
  }
  layout.run();
  return layout;
};

// Apply idle (no active node clicked) visual state:
// - When transparentFocus is ON and the view has connections: Main Core Switch(es)
//   & links between them stay focused while remaining devices/links sit transparent.
// - When transparentFocus is OFF OR the view has no connections (e.g. CCTV/UPS):
//   show all devices clearly at 100%.
const applyIdleSpotlightState = (cy, transparentFocus) => {
  if (!cy || cy.destroyed()) return cy?.collection?.();
  cy.elements().removeClass('focused neighbor ancestor dimmed highlighted ancestor-edge hierarchy-root hierarchy-muted');
  if (transparentFocus && cy.edges().length > 0) {
    const roots = getHierarchyRoots(cy);
    const coreLinks = roots.edgesWith(roots);
    roots.addClass('hierarchy-root');
    coreLinks.addClass('highlighted');
    cy.nodes().not(roots).addClass('hierarchy-muted');
    cy.edges().not(coreLinks).addClass('hierarchy-muted');
    return roots;
  }
  return cy.collection();
};

const animateFitElements = (cy, eles, { rightInset = 0, padding = 90, maxZoom = 1.15 } = {}) => {
  if (!cy || cy.destroyed() || !eles || eles.length === 0) return;
  const inset = Math.min(rightInset, cy.width() * 0.6);
  const availW = Math.max(cy.width() - inset - padding * 2, 160);
  const availH = Math.max(cy.height() - padding * 2, 160);
  const bb = eles.boundingBox({ includeLabels: true });

  let zoom = Math.max(cy.zoom(), 1.0);
  let cx = bb.x1 + bb.w / 2;
  let cyCenter = bb.y1 + bb.h / 2;

  if (bb.w > 0 && bb.h > 0) {
    const fitZoom = Math.min(availW / bb.w, availH / bb.h);
    zoom = Math.max(0.35, Math.min(fitZoom, maxZoom));
  }

  const targetX = (cy.width() - inset) / 2;
  const targetY = cy.height() / 2;
  cy.animate({
    zoom,
    pan: { x: targetX - zoom * cx, y: targetY - zoom * cyCenter },
    duration: 450,
    easing: 'ease-in-out-cubic',
  });
};

export const useCytoscape = ({
  containerRef,
  cyRef,
  viewMode,
  layoutType,
  topologyData,
  searchQuery,
  focusSpotlight = false,
  showDeviceModal = false,
  selectedConnection = null,
  setSelectedConnection,
  setFocusedNode,
  focusedNode,
  setSelectedDevice,
  setShowDeviceModal,
}) => {
  const focusSpotlightRef = useRef(focusSpotlight);
  focusSpotlightRef.current = focusSpotlight;
  const prevFocusSpotlightRef = useRef(focusSpotlight);
  const showDeviceModalRef = useRef(showDeviceModal);
  showDeviceModalRef.current = showDeviceModal;
  const selectedConnectionRef = useRef(selectedConnection);
  selectedConnectionRef.current = selectedConnection;
  const focusedNodeRef = useRef(focusedNode);
  focusedNodeRef.current = focusedNode;
  const syncedTopologyRef = useRef(null);

  // Build Cytoscape elements and a structural signature so background auto-reloads
  // update metrics/statuses in place without destroying the graph or resetting focus.
  const graphData = useMemo(() => {
    if (!topologyData) return { nodes: [], edges: [], structureKey: '' };
    const { nodes, edges } = generateElements(topologyData, viewMode);
    const nodeKey = nodes
      .map((n) => `${n.data.id}:${n.data.tier ?? ''}`)
      .sort()
      .join('|');
    const edgeKey = edges
      .map((e) => `${e.data.id}:${e.data.source}->${e.data.target}`)
      .sort()
      .join('|');
    return {
      nodes,
      edges,
      structureKey: `${viewMode}::${layoutType}::${nodeKey}::${edgeKey}`,
    };
  }, [topologyData, viewMode, layoutType]);

  const latestGraphDataRef = useRef(graphData);
  latestGraphDataRef.current = graphData;
  const latestTopologyRef = useRef(topologyData);
  latestTopologyRef.current = topologyData;

  // Apply focus styling on `node` without changing pan/zoom:
  // highlights all direct connections (parent, peers, and children) PLUS the full
  // upstream parent -> ... -> node lineage so you always see where a sub-child comes from.
  const applyNodeHighlight = useCallback((cy, node, transparentFocus) => {
    if (!cy || cy.destroyed() || !node || node.length === 0) return;
    cy.elements().removeClass(
      'focused neighbor ancestor dimmed highlighted ancestor-edge hierarchy-root hierarchy-muted'
    );
    node.addClass('focused');

    const focusTargets = node.neighborhood('node');
    const activeEdges = node.connectedEdges();
    const { ancestorNodes, ancestorEdges } = getUpstreamLineage(cy, node);

    const lineageOnlyNodes = ancestorNodes.not(node).not(focusTargets);
    const lineageOnlyEdges = ancestorEdges.not(activeEdges);

    focusTargets.addClass('neighbor');
    activeEdges.addClass('highlighted');
    lineageOnlyNodes.addClass('ancestor');
    lineageOnlyEdges.addClass('ancestor-edge');

    const visibleNodes = node.union(focusTargets).union(lineageOnlyNodes);
    const visibleEdges = activeEdges.union(lineageOnlyEdges);

    if (transparentFocus) {
      cy.nodes().not(visibleNodes).addClass('hierarchy-muted');
      cy.edges().not(visibleEdges).addClass('hierarchy-muted');
    } else {
      cy.nodes().not(visibleNodes).addClass('dimmed');
      cy.edges().not(visibleEdges).addClass('dimmed');
    }

    return focusTargets.union(lineageOnlyNodes);
  }, []);

  // Focus on a node, highlight its direct connections, and fit it cleanly inside the visible area
  const focusOnNode = (cy, node, rightInset = 0) => {
    if (!cy || cy.destroyed()) return;
    cy.elements().unselect();
    const hasConnections = cy.edges().length > 0;
    const spotlight = focusSpotlightRef.current && hasConnections;
    const focusTargets = applyNodeHighlight(cy, node, spotlight);

    const focusGroup = focusTargets ? node.union(focusTargets) : node;
    animateFitElements(cy, focusGroup, { rightInset, padding: 56, maxZoom: 1.35 });
  };

  // Reset focus:
  // - Focus View ON + has connections -> zoom & focus onto Main Core Switches
  // - Focus View ON + no connections -> keep all devices normal & fit to screen (no zoom-in)
  // - Focus View OFF -> show all devices clearly & fit to screen
  const resetFocus = (cy) => {
    if (!cy || cy.destroyed()) return;
    cy.elements().unselect();
    const roots = applyIdleSpotlightState(cy, focusSpotlightRef.current);
    if (focusSpotlightRef.current && cy.edges().length > 0 && roots && roots.length > 0) {
      animateFitElements(cy, roots, { padding: 110, maxZoom: 1.15 });
    } else {
      cy.animate({
        fit: { eles: cy.elements(), padding: 50 },
        duration: 400,
        easing: 'ease-in-out-cubic',
      });
    }
  };

  // Get layout configuration
  const getLayoutConfig = (type) => {
    const baseConfig = {
      animate: true,
      animationDuration: 1000,
      animationEasing: 'ease-in-out-cubic',
      padding: 80,
    };

    switch (type) {
      case 'cose':
        return {
          ...baseConfig,
          name: 'cose',
          nodeRepulsion: 400000,
          idealEdgeLength: 200,
          edgeElasticity: 200,
          nestingFactor: 1.2,
          gravity: 1,
          numIter: 1000,
          initialTemp: 200,
          coolingFactor: 0.95,
          minTemp: 1.0,
        };
      case 'circle':
        return {
          ...baseConfig,
          name: 'circle',
          radius: 300,
          spacingFactor: 1.5,
        };
      case 'concentric':
        return {
          ...baseConfig,
          name: 'concentric',
          minNodeSpacing: 100,
          levelWidth: () => 2,
        };
      case 'grid':
        return {
          ...baseConfig,
          name: 'grid',
          rows: undefined,
          cols: undefined,
          spacingFactor: 1.5,
        };
      case 'breadthfirst':
        return {
          ...baseConfig,
          name: 'breadthfirst',
          directed: false,
          spacingFactor: 1.75,
          avoidOverlap: true,
        };
      default:
        return baseConfig;
    }
  };

  useEffect(() => {
    if (!containerRef.current || !graphData.structureKey) return;

    const { nodes, edges } = latestGraphDataRef.current;
    syncedTopologyRef.current = latestTopologyRef.current;

    const cy = cytoscape({
      container: containerRef.current,
      elements: [...nodes, ...edges],
      style: [
        {
          selector: 'node',
          style: {
            'background-color': (ele) => {
              const status = ele.data('status');
              switch (status) {
                case 'online': return '#4ade80';
                case 'warning': return '#fb923c';
                case 'offline': return '#f87171';
                case 'group': return '#60a5fa';
                default: return '#8e8e93';
              }
            },
            'background-image': (ele) => getIconDataUri(ele.data('type'), ele.data('status')),
            'background-fit': 'none',
            'background-width': '60%',
            'background-height': '60%',
            'background-position-x': '50%',
            'background-position-y': '50%',
            'background-opacity': 0.15, // Subtle background
            'border-width': 2,
            'border-color': (ele) => {
              const status = ele.data('status');
              switch (status) {
                case 'online': return '#4ade80';
                case 'warning': return '#fb923c';
                case 'offline': return '#f87171';
                case 'group': return '#60a5fa';
                default: return '#8e8e93';
              }
            },
            'border-opacity': 0.5,
            label: 'data(label)',
            'text-valign': 'bottom',
            'text-halign': 'center',
            'text-margin-y': 8,
            color: '#ffffff',
            'font-size': '12px',
            'font-weight': 'bold',
            'text-outline-width': 2.5,
            'text-outline-color': '#0a0f1a',
            'text-wrap': 'wrap',
            'text-max-width': '120px',
            width: 50,
            height: 50,
            shape: 'ellipse', // Circular background
            'overlay-padding': 10,
            'transition-property': 'width, height, background-color, border-width',
            'transition-duration': '0.3s',
          },
        },
        {
          selector: 'node:selected',
          style: {
            width: 65,
            height: 65,
            'z-index': 999,
            'border-width': 3,
            'background-opacity': 0.25,
            'border-opacity': 1
          },
        },
        {
          selector: 'node.focused',
          style: {
            width: 66,
            height: 66,
            'z-index': 999,
            'border-width': 3.5,
            'border-color': '#00c8ff',
            'background-opacity': 0.3,
            'border-opacity': 1,
          },
        },
        {
          selector: 'node.neighbor',
          style: {
            'border-width': 3.5,
            'border-color': '#4ade80',
            'border-opacity': 1,
            'z-index': 998,
            width: 58,
            height: 58,
          },
        },
        {
          selector: 'node.ancestor',
          style: {
            'border-width': 2.5,
            'border-opacity': 0.9,
            'background-opacity': 0.2,
            'z-index': 997,
            width: 54,
            height: 54,
          },
        },
        {
          selector: 'node.highlighted',
          style: {
            'border-width': 4,
            'border-color': '#00c8ff',
            'border-opacity': 1,
            'z-index': 999,
            width: 60,
            height: 60,
          },
        },
        {
          selector: 'node.dimmed',
          style: {
            opacity: 0.28,
            'z-index': 10,
          },
        },
        {
          selector: 'node.hierarchy-root',
          style: {
            width: 62,
            height: 62,
            'border-width': 3.5,
            'border-color': '#00c8ff',
            'border-opacity': 1,
            'background-opacity': 0.28,
            'z-index': 999,
          },
        },
        {
          selector: 'node.hierarchy-muted',
          style: {
            opacity: 0.22,
            'text-opacity': 0.45,
            'z-index': 5,
          },
        },
        {
          selector: 'edge',
          style: {
            width: 2,
            'line-color': '#475569',
            'target-arrow-color': '#475569',
            'target-arrow-shape': 'triangle',
            'source-arrow-color': '#475569',
            'source-arrow-shape': (ele) =>
              ele.data('is_bidirectional') || ele.data('flow_direction') === 'bidirectional'
                ? 'triangle'
                : 'none',
            'curve-style': 'bezier',
            opacity: 0.45,
            'z-index': 1,
            'transition-property': 'line-color, width, opacity',
            'transition-duration': '0.25s',
          },
        },
        {
          selector: 'edge.hierarchy-muted',
          style: {
            opacity: 0.08,
            'z-index': 1,
          },
        },
        {
          selector: 'edge.highlighted',
          style: {
            'line-color': '#4ade80',
            'target-arrow-color': '#4ade80',
            'source-arrow-color': '#4ade80',
            width: 3,
            'z-index': 9999,
            opacity: 0.95,
            label: 'data(label)',
            color: '#ffffff',
            'font-size': '10px',
            'text-background-color': '#0a0f1a',
            'text-background-opacity': 0.85,
            'text-background-padding': 2,
          },
        },
        {
          selector: 'edge.ancestor-edge',
          style: {
            'line-color': '#4ade80',
            'target-arrow-color': '#4ade80',
            'source-arrow-color': '#4ade80',
            width: 2.5,
            'z-index': 9998,
            opacity: 0.65,
            label: 'data(label)',
            color: '#ffffff',
            'font-size': '10px',
            'text-background-color': '#0a0f1a',
            'text-background-opacity': 0.85,
            'text-background-padding': 2,
          },
        },
        {
          selector: 'edge:selected',
          style: {
            'line-color': '#00c8ff',
            'target-arrow-color': '#00c8ff',
            'source-arrow-color': '#00c8ff',
            width: 3.5,
            'z-index': 10000,
            opacity: 1,
            label: 'data(label)',
            color: '#ffffff',
            'font-size': '10px',
            'text-background-color': '#0a0f1a',
            'text-background-opacity': 0.85,
            'text-background-padding': 2,
          },
        },
        {
          selector: 'edge.dimmed',
          style: {
            opacity: 0.12,
          },
        },
      ],
      minZoom: 0.05,
      maxZoom: 5,
      wheelSensitivity: 0.15,
    });

    const hasConnections = cy.edges().length > 0;
    const savedFocusId = focusedNodeRef.current;
    const savedFocusNode = savedFocusId ? cy.getElementById(savedFocusId) : null;
    const hasSavedFocus = Boolean(savedFocusNode && savedFocusNode.length > 0);
    const shouldFocusRootsOnLoad = !hasSavedFocus && focusSpotlightRef.current && hasConnections;

    if (savedFocusId && !hasSavedFocus) {
      setFocusedNode(null);
      setSelectedDevice(null);
      setShowDeviceModal(false);
    }

    // "Hierarchical" layout: step-by-step top-down subtree tree (or balanced grid
    // when there are no connections), always fitted cleanly inside the screen.
    let layout = null;
    if (layoutType === 'breadthfirst') {
      layout = layoutTopDownHierarchy(cy, {
        animate: true,
        fit: !shouldFocusRootsOnLoad && !hasSavedFocus,
      });
    } else {
      layout = cy.layout(getLayoutConfig(layoutType));
      layout.run();
    }

    if (hasSavedFocus) {
      // Preserve the user's active child/sub-child selection across structural reloads
      applyNodeHighlight(cy, savedFocusNode, focusSpotlightRef.current && hasConnections);
      layout?.one('layoutstop', () => {
        if (cy && !cy.destroyed()) {
          const panelWidth =
            showDeviceModalRef.current && savedFocusNode.data('ip') ? 500 : 0;
          focusOnNode(cy, savedFocusNode, panelWidth);
        }
      });
    } else {
      const initialRoots = applyIdleSpotlightState(cy, focusSpotlightRef.current);
      if (shouldFocusRootsOnLoad && initialRoots && initialRoots.length > 0 && layoutType === 'breadthfirst') {
        layout?.one('layoutstop', () => {
          if (cy && !cy.destroyed() && cy.elements('.focused').length === 0) {
            animateFitElements(cy, initialRoots, { padding: 110, maxZoom: 1.15 });
          }
        });
      }
    }

    // Fit to view after layout with animation (skip for preset which already fits,
    // and never override if the user already focused a node)
    const fitTimeout =
      layoutType === 'breadthfirst'
        ? null
        : setTimeout(() => {
          if (cy && !cy.destroyed() && cy.elements('.focused').length === 0) {
            cy.resize();
            if (shouldFocusRootsOnLoad) {
              const roots = getHierarchyRoots(cy);
              if (roots.length > 0) {
                animateFitElements(cy, roots, { padding: 110, maxZoom: 1.15 });
                return;
              }
            }
            cy.fit(cy.elements(), 50);
            cy.center();
          }
        }, 800);

    let layoutDone = false;
    layout?.one('layoutstop', () => {
      layoutDone = true;
    });

    // Keep Cytoscape sized accurately when the container actually changes size
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      let prevW = containerRef.current.clientWidth;
      let prevH = containerRef.current.clientHeight;
      resizeObserver = new ResizeObserver((entries) => {
        if (!cy || cy.destroyed()) return;
        const rect = entries[0]?.contentRect;
        const nextW = rect ? Math.round(rect.width) : containerRef.current?.clientWidth || 0;
        const nextH = rect ? Math.round(rect.height) : containerRef.current?.clientHeight || 0;
        if (nextW === prevW && nextH === prevH) return;
        prevW = nextW;
        prevH = nextH;
        cy.resize();
        if (layoutDone && cy.elements('.focused').length === 0) {
          if (focusSpotlightRef.current && cy.edges().length > 0) {
            const roots = getHierarchyRoots(cy);
            if (roots.length > 0) {
              animateFitElements(cy, roots, { padding: 110, maxZoom: 1.15 });
              return;
            }
          }
          cy.fit(cy.elements(), 50);
        }
      });
      resizeObserver.observe(containerRef.current);
    }

    // Single-click node: focus device & its direct connections only (no Overview drawer)
    cy.on('tap', 'node', (evt) => {
      const node = evt.target;
      const deviceData = node.data();

      setSelectedConnection?.(null);
      const panelWidth = showDeviceModalRef.current && deviceData.ip ? 500 : 0;
      focusOnNode(cy, node, panelWidth);
      setFocusedNode(deviceData.id);
    });

    // Single-click edge (line): open Link Detail Sidebar with live TX/RX traffic & port details
    cy.on('tap', 'edge', (evt) => {
      const edge = evt.target;
      const connData = edge.data();
      cy.elements('edge').unselect();
      edge.select();
      setShowDeviceModal(false);
      setSelectedDevice(null);
      setSelectedConnection?.({ ...connData });
    });

    // Double-click node: focus device and open its Overview sidebar
    cy.on('dbltap', 'node', (evt) => {
      const node = evt.target;
      const deviceData = node.data();

      setSelectedConnection?.(null);
      const panelWidth = deviceData.ip ? 500 : 0;
      focusOnNode(cy, node, panelWidth);
      setFocusedNode(deviceData.id);

      if (deviceData.ip) {
        setSelectedDevice({
          ...deviceData,
          label: deviceData.label || deviceData.name,
        });
        setShowDeviceModal(true);
      }
    });

    // Click on background:
    // - If Link sidebar is open: close it and unselect the edge (keeping any focused node)
    // - If Overview is open: close Overview first while keeping device connections focused
    // - If both are already closed: reset focus back to default view (2 Core switches in Focus View, or all devices in Normal view)
    cy.on('tap', (evt) => {
      if (evt.target === cy) {
        if (selectedConnectionRef.current) {
          cy.elements('edge').unselect();
          setSelectedConnection?.(null);
        } else if (showDeviceModalRef.current) {
          setShowDeviceModal(false);
          setSelectedDevice(null);
          const focused = cy.elements('node.focused');
          if (focused.length > 0) {
            focusOnNode(cy, focused.first(), 0);
          }
        } else {
          resetFocus(cy);
          setFocusedNode(null);
          setSelectedDevice(null);
          setShowDeviceModal(false);
          setSelectedConnection?.(null);
        }
      }
    });

    // Subtle pointer cursor on hover without marking unselected nodes as focused/neighbor
    cy.on('mouseover', 'node, edge', () => {
      const ctr = cy.container();
      if (ctr) ctr.style.cursor = 'pointer';
    });

    cy.on('mouseout', 'node, edge', () => {
      const ctr = cy.container();
      if (ctr) ctr.style.cursor = '';
    });

    cyRef.current = cy;

    return () => {
      if (fitTimeout) clearTimeout(fitTimeout);
      if (resizeObserver) {
        try { resizeObserver.disconnect(); } catch (e) { }
      }
      if (layout) {
        try { layout.stop(); } catch (e) { }
      }
      if (cy && !cy.destroyed()) {
        try {
          cy.stop(true, true);
          cy.destroy();
        } catch (error) {
          console.error('Error destroying cytoscape:', error);
        }
      }
      cyRef.current = null;
    };
  }, [graphData.structureKey]);

  // Background auto-reload sync: update node/edge metrics and statuses in place
  // without rebuilding Cytoscape or resetting the user's selected branch/zoom.
  useEffect(() => {
    const cy = cyRef.current;
    if (!topologyData || !cy || cy.destroyed()) return;
    if (syncedTopologyRef.current === topologyData) return;
    syncedTopologyRef.current = topologyData;

    const { nodes, edges } = latestGraphDataRef.current;
    cy.batch(() => {
      nodes.forEach((n) => {
        const existing = cy.getElementById(n.data.id);
        if (existing && existing.length > 0) {
          existing.data(n.data);
        }
      });
      edges.forEach((e) => {
        const existing = cy.getElementById(e.data.id);
        if (existing && existing.length > 0) {
          existing.data(e.data);
        }
      });
    });

    if (showDeviceModalRef.current && focusedNodeRef.current) {
      const liveNode = cy.getElementById(focusedNodeRef.current);
      if (liveNode && liveNode.length > 0) {
        const d = liveNode.data();
        if (d.ip) {
          setSelectedDevice({ ...d, label: d.label || d.name });
        }
      }
    }

    if (selectedConnectionRef.current?.id) {
      const liveEdge = cy.getElementById(selectedConnectionRef.current.id);
      if (liveEdge && liveEdge.length > 0) {
        setSelectedConnection?.({ ...liveEdge.data() });
      }
    }
  }, [topologyData, viewMode, cyRef, setSelectedDevice, setSelectedConnection]);

  // Live-toggle Focus View across ALL layout modes (only when the toggle itself changes):
  // - ON + has connections: focus & zoom onto Main Core Switches, mute rest
  // - ON + no connections (e.g. CCTV/UPS): keep all devices normal & fit to screen (no zoom-in)
  // - OFF: show all devices clearly & fit to screen
  useEffect(() => {
    if (prevFocusSpotlightRef.current === focusSpotlight) return;
    prevFocusSpotlightRef.current = focusSpotlight;

    const cy = cyRef.current;
    if (!cy || cy.destroyed()) return;

    const hasConnections = cy.edges().length > 0;
    const focused = cy.elements('node.focused');
    if (focused.length > 0) {
      applyNodeHighlight(cy, focused.first(), focusSpotlight && hasConnections);
    } else {
      const roots = applyIdleSpotlightState(cy, focusSpotlight);
      if (focusSpotlight && hasConnections && roots && roots.length > 0) {
        animateFitElements(cy, roots, { padding: 110, maxZoom: 1.15 });
      } else {
        cy.animate({
          fit: { eles: cy.elements(), padding: 50 },
          duration: 400,
          easing: 'ease-in-out-cubic',
        });
      }
    }
  }, [focusSpotlight, layoutType, cyRef, applyNodeHighlight]);

  useEffect(() => {
    if (!cyRef.current || cyRef.current.destroyed()) return;

    const query = (searchQuery || '').trim().toLowerCase();
    cyRef.current.elements().removeClass('dimmed highlighted');

    if (!query) {
      if (cyRef.current.elements('.focused').length === 0) {
        applyIdleSpotlightState(cyRef.current, focusSpotlightRef.current);
      }
      return;
    }

    const matches = cyRef.current.nodes().filter((node) => {
      const label = String(node.data('label') || '').toLowerCase();
      const ip = String(node.data('ip') || '').toLowerCase();
      return label.includes(query) || ip.includes(query);
    });

    if (focusSpotlightRef.current && cyRef.current.edges().length > 0) {
      cyRef.current.nodes().removeClass('hierarchy-muted');
      cyRef.current.nodes().not(matches).addClass('hierarchy-muted');
      cyRef.current.edges().addClass('hierarchy-muted');
    } else {
      cyRef.current.nodes().not(matches).addClass('dimmed');
    }
    matches.addClass('highlighted');
  }, [searchQuery, cyRef, layoutType]);

  return { getLayoutConfig, resetFocus, focusOnNode };
};
