import { useCallback, useEffect, useMemo, useRef } from 'react';
import cytoscape from 'cytoscape';
import { getLayoutPositions } from '@/utils/network-topology/layouts';
import { MAP_STYLE } from '@/utils/network-topology/map-style';
import { buildElements } from '@/utils/network-topology/utils';

const MARK_CLASSES = 'focused near path found muted hidden';
const PANEL_WIDTH = 500; // of the device panel, which covers the right side of the map
const BUTTONS_WIDTH = 60; // of the zoom buttons at the right side
const HINT_HEIGHT = 30; // of the line of help at the bottom
const isAlive = (cy) => Boolean(cy) && !cy.destroyed();
const getLevel = (node) => node.data('level');

/** All ways from the device up to the core: always to a device nearer to it. */
const getPathToCore = (cy, device) => {
  let way = cy.collection();
  let current = device;
  while (current.nonempty()) {
    let above = cy.collection();
    current.forEach((node) => {
      node.connectedEdges().forEach((edge) => {
        const other = edge.connectedNodes().not(node);
        if (other.nonempty() && getLevel(other) < getLevel(node)) {
          way = way.union(edge).union(other);
          above = above.union(other);
        }
      });
    });
    current = above;
  }
  return way;
};

/** Mark the device, its neighbours and the way to the core; the rest fades, or is hidden with Focus View. */
const markDevice = (cy, device, focusView) => {
  const near = device.neighborhood();
  const path = getPathToCore(cy, device).not(near).not(device);
  const shown = device.union(near).union(path);
  cy.batch(() => {
    cy.elements().removeClass(MARK_CLASSES).not(shown).addClass(focusView ? 'hidden' : 'muted');
    device.addClass('focused');
    near.addClass('near');
    path.addClass('path');
  });
  return shown;
};

/** No device selected: everything clear, or with Focus View only the core devices. */
const markOverview = (cy, focusView) => {
  cy.batch(() => cy.elements().removeClass(MARK_CLASSES));
  if (!focusView || cy.edges().empty()) return cy.elements();
  const top = Math.min(...cy.nodes().map(getLevel));
  const core = cy.nodes().filter((node) => getLevel(node) === top);
  cy.batch(() => {
    cy.elements().not(core).addClass('hidden');
    core.addClass('focused');
  });
  return core;
};

const zoomTo = (cy, elements, { rightInset = BUTTONS_WIDTH, padding = 24, maxZoom = 1.4 } = {}) => {
  if (elements.empty()) return;
  const box = elements.boundingBox();
  const width = cy.width() - Math.min(rightInset, cy.width() * 0.6);
  const height = cy.height() - HINT_HEIGHT;
  const zoom = Math.min(
    Math.max(width - 2 * padding, 100) / Math.max(box.w, 1),
    Math.max(height - 2 * padding, 100) / Math.max(box.h, 1),
    maxZoom
  );
  cy.stop();
  cy.animate({
    zoom,
    pan: { x: width / 2 - zoom * (box.x1 + box.w / 2), y: height / 2 - zoom * (box.y1 + box.h / 2) },
    duration: 400,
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
  focusSpotlight,
  showDeviceModal,
  selectedConnection,
  setSelectedConnection,
  setFocusedNode,
  focusedNode,
  setSelectedDevice,
  setShowDeviceModal,
  setHovered,
}) => {
  const graph = useMemo(() => {
    const { nodes, edges } = buildElements(topologyData, viewMode);
    return { nodes, edges, key: [...nodes, ...edges].map((e) => e.data.id).sort().join('|') };
  }, [topologyData, viewMode]);

  // The current values for the handlers of the map
  const latest = useRef({});
  latest.current = { graph, focusSpotlight, searchQuery, showDeviceModal, selectedConnection, focusedNode };

  const closePanels = useCallback(() => {
    setSelectedConnection(null);
    setSelectedDevice(null);
    setShowDeviceModal(false);
  }, [setSelectedConnection, setSelectedDevice, setShowDeviceModal]);

  /** Show what is selected or searched; all devices when nothing is. */
  const showSelection = useCallback((cy) => {
    const { focusSpotlight: focusView, searchQuery: search, showDeviceModal: panel, focusedNode: id } = latest.current;
    const device = id ? cy.getElementById(id) : cy.collection();
    if (device.nonempty()) {
      const shown = markDevice(cy, device, focusView);
      // A camera, UPS or server, and with Focus View: the whole way to the core fits the screen
      zoomTo(cy, device.data('endpoint') || focusView ? shown : device.closedNeighborhood(), { rightInset: panel ? PANEL_WIDTH : BUTTONS_WIDTH });
      return;
    }
    const query = (search || '').trim().toLowerCase();
    const found = query
      ? cy.nodes().filter((n) => n.data('name').toLowerCase().includes(query) || n.data('ip').includes(query))
      : cy.collection();
    if (query) {
      cy.batch(() => {
        cy.elements().removeClass(MARK_CLASSES).not(found).addClass('muted');
        found.addClass('found');
      });
      if (found.nonempty()) zoomTo(cy, found);
      return;
    }
    zoomTo(cy, markOverview(cy, focusView));
  }, []);

  const selectDevice = useCallback((id, openPanel = latest.current.showDeviceModal) => {
    const cy = cyRef.current;
    const device = isAlive(cy) ? cy.getElementById(id) : null;
    if (!device?.nonempty()) return;
    cy.elements().unselect();
    setSelectedConnection(null);
    setFocusedNode(id);
    setShowDeviceModal(openPanel);
    setSelectedDevice(openPanel ? { ...device.data() } : null);
    latest.current = { ...latest.current, focusedNode: id, showDeviceModal: openPanel };
    showSelection(cy);
  }, [cyRef, setFocusedNode, setSelectedConnection, setSelectedDevice, setShowDeviceModal, showSelection]);

  const resetFocus = useCallback(() => {
    const cy = cyRef.current;
    closePanels();
    setFocusedNode(null);
    latest.current = { ...latest.current, focusedNode: null, showDeviceModal: false };
    if (!isAlive(cy)) return;
    cy.elements().unselect();
    showSelection(cy);
  }, [cyRef, closePanels, setFocusedNode, showSelection]);

  // Draw the map: only when other devices or cables are shown, or another layout is chosen
  useEffect(() => {
    const { graph: { nodes, edges }, focusedNode: id } = latest.current;
    if (!containerRef.current || !nodes.length) return undefined;
    const cy = cytoscape({
      container: containerRef.current,
      elements: [...nodes, ...edges],
      style: MAP_STYLE,
      layout: { name: 'preset' },
      minZoom: 0.05,
      maxZoom: 5,
      wheelSensitivity: 0.15,
      boxSelectionEnabled: false,
    });
    cyRef.current = cy;
    const positions = getLayoutPositions(cy, layoutType);
    cy.layout({ name: 'preset', positions: (node) => positions[node.id()], fit: true, padding: 50 }).run();
    if (id && cy.getElementById(id).empty()) {
      closePanels();
      setFocusedNode(null);
      latest.current.focusedNode = null;
    }
    showSelection(cy);

    cy.on('tap', 'node', (event) => selectDevice(event.target.id()));
    cy.on('dbltap', 'node', (event) => selectDevice(event.target.id(), true));
    cy.on('tap', 'edge', (event) => {
      setShowDeviceModal(false);
      setSelectedDevice(null);
      setSelectedConnection({ ...event.target.data() });
    });
    // Beside the devices: closes the open panel first, then the selection
    cy.on('tap', (event) => {
      if (event.target !== cy) return;
      const { selectedConnection: cable, showDeviceModal: panel, focusedNode: device } = latest.current;
      if (cable) setSelectedConnection(null);
      else if (panel && device) selectDevice(device, false);
      else resetFocus();
    });
    cy.on('mouseover', 'node, edge', () => { cy.container().style.cursor = 'pointer'; });
    cy.on('mouseout', 'node, edge', () => { cy.container().style.cursor = ''; });
    cy.on('mouseover', 'node', ({ target }) => {
      const { x, y } = target.renderedPosition();
      setHovered({
        device: target.data(),
        x: x + target.renderedWidth() / 2 + 10,
        y,
        left: x > cy.width() / 2, // on the right half of the map the box is left of the device
        gap: target.renderedWidth() + 20,
      });
    });
    cy.on('mouseout tap', 'node', () => setHovered(null));
    cy.on('viewport', () => setHovered(null));

    const observer = new ResizeObserver(() => {
      if (!isAlive(cy)) return;
      cy.resize();
      showSelection(cy);
    });
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      setHovered(null);
      cy.stop();
      cy.destroy();
      cyRef.current = null;
    };
  }, [graph.key, layoutType, containerRef, cyRef, closePanels, resetFocus, selectDevice, setFocusedNode,
    setSelectedConnection, setSelectedDevice, setShowDeviceModal, setHovered, showSelection]);

  // New values every minute: the map, the selection and the zoom stay as they are
  useEffect(() => {
    const cy = cyRef.current;
    if (!isAlive(cy)) return;
    cy.batch(() => [...graph.nodes, ...graph.edges].forEach(({ data }) => cy.getElementById(data.id).data(data)));
    const { showDeviceModal: panel, focusedNode: device, selectedConnection: cable } = latest.current;
    if (panel && device) setSelectedDevice({ ...cy.getElementById(device).data() });
    if (cable) setSelectedConnection({ ...cy.getElementById(cable.id).data() });
  }, [graph, cyRef, setSelectedConnection, setSelectedDevice]);

  useEffect(() => {
    if (isAlive(cyRef.current)) showSelection(cyRef.current);
  }, [focusSpotlight, searchQuery, cyRef, showSelection]);

  // The cable of the closed panel is not selected any more
  useEffect(() => {
    if (!selectedConnection && isAlive(cyRef.current)) cyRef.current.edges().unselect();
  }, [selectedConnection, cyRef]);

  return { resetFocus, selectDevice };
};
