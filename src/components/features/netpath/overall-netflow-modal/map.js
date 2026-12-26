// Data, look and views of the Network map. The path of the page is the blue line; green = up, red = down.
import { getDeviceSize, NAME_STYLE } from '@/utils/network-topology/device-look';
import { getDeviceIcon } from '../helpers';

const LINE_COLOR = '#475569';
const PATH_COLOR = '#22d3ee';
const STATUS_COLORS = { UP: '#4ade80', DOWN: '#f87171' };
const NETWORK_TYPE_PATTERN = /switch|router|firewall|gateway|access point|controller/i;
const CORE_PATTERN = /core|router|firewall|gateway/i;

/** { device: cables to the nearest core device }; parts without a cable to it start below. */
const calculateLevels = (nodes, neighbours) => {
  const levels = new Map();
  const assignLevels = (start, first) => {
    let current = start;
    current.forEach((id) => levels.set(id, first));
    for (let level = first + 1; current.length; level += 1) {
      const next = new Set(current.flatMap((id) => neighbours.get(id)).filter((id) => !levels.has(id)));
      next.forEach((id) => levels.set(id, level));
      current = [...next];
    }
  };
  assignLevels(nodes.filter((n) => CORE_PATTERN.test(`${n.device_type} ${n.device_group}`)).map((n) => n.id), 0);
  const below = levels.size ? Math.max(...levels.values()) + 1 : 0;
  [...nodes]
    .sort((a, b) => neighbours.get(b.id).length - neighbours.get(a.id).length)
    .forEach((n) => !levels.has(n.id) && assignLevels([n.id], below));
  return levels;
};

/** cytoscape elements; `path`: IP addresses from the source to the destination. */
export const buildMapElements = ({ nodes, links }, path) => {
  const neighbours = new Map(nodes.map((n) => [n.id, []]));
  links.forEach((l) => {
    neighbours.get(l.source).push(l.target);
    neighbours.get(l.target).push(l.source);
  });
  const levels = calculateLevels(nodes, neighbours);
  const idOf = new Map(nodes.map((n) => [n.ip_address, n.id]));
  const pathIds = path.map((ip) => idOf.get(ip));
  const steps = new Set(pathIds.slice(1).flatMap((id, i) => [`${pathIds[i]}>${id}`, `${id}>${pathIds[i]}`]));
  return [
    ...nodes.map((n) => ({
      data: {
        id: n.id,
        name: n.name,
        ip: n.ip_address,
        status: n.status,
        type: n.device_type || 'Other',
        group: n.device_group,
        connections: neighbours.get(n.id).length,
        endpoint: neighbours.get(n.id).length <= 1 && !NETWORK_TYPE_PATTERN.test(n.device_type || ''),
        level: levels.get(n.id),
      },
      classes: pathIds.includes(n.id) ? 'onPath' : '',
    })),
    ...links.map((l) => ({
      data: { id: `cable-${l.id}`, source: l.source, target: l.target, status: l.status },
      classes: steps.has(`${l.source}>${l.target}`) ? 'onPath' : '',
    })),
  ];
};

const getStatusColor = (node) => STATUS_COLORS[node.data('status')] || '#94a3b8';

export const MAP_STYLE = [
  {
    selector: 'node',
    style: {
      width: getDeviceSize, // more cables, bigger device
      height: getDeviceSize,
      'background-color': '#1e293b',
      'background-image': (n) => getDeviceIcon(n.data('type'), n.data('status')),
      'background-width': '56%',
      'background-height': '56%',
      'border-width': 2.5,
      'border-color': getStatusColor,
      ...NAME_STYLE,
      color: '#e2e8f0',
      'text-outline-width': 2,
      'text-outline-color': '#080b12',
      'transition-property': 'opacity',
      'transition-duration': '0.2s',
    },
  },
  {
    selector: 'edge',
    style: {
      width: 2,
      'line-color': (e) => (e.data('status') === 'down' ? STATUS_COLORS.DOWN : LINE_COLOR),
      'line-style': (e) => (e.data('status') === 'down' ? 'dashed' : 'solid'),
      'curve-style': 'bezier',
      'control-point-step-size': 18,
      opacity: 0.7,
      'transition-property': 'opacity',
      'transition-duration': '0.2s',
    },
  },
  {
    selector: 'node.onPath',
    style: { 'background-color': '#0e7490', 'border-width': 5, 'min-zoomed-font-size': 0, 'z-index': 20 },
  },
  {
    selector: 'edge.onPath',
    style: {
      width: 7,
      'line-color': (e) => (e.data('status') === 'down' ? STATUS_COLORS.DOWN : PATH_COLOR),
      opacity: 1,
      'z-index': 15,
    },
  },
  { selector: 'node.shown', style: { 'min-zoomed-font-size': 0, 'z-index': 30 } },
  { selector: 'edge.shown', style: { opacity: 1, width: 4, 'line-color': (e) => (e.data('status') === 'down' ? STATUS_COLORS.DOWN : PATH_COLOR) } },
  { selector: 'node.selected', style: { 'border-color': '#f8fafc', 'border-width': 6, 'z-index': 40 } },
  { selector: 'node.faded', style: { opacity: 0.12, 'text-opacity': 0 } },
  { selector: 'edge.faded', style: { opacity: 0.06 } },
];

const MARK_CLASSES = 'shown selected faded';

/** Mark what the view shows and return it: a clicked device or cable, the path (Focus View), or all. */
export const markView = (cy, selectedId, focusPath) => {
  const selected = selectedId ? cy.getElementById(selectedId) : cy.collection();
  const path = cy.elements('.onPath');
  let shown = cy.collection();
  if (selected.nonempty()) shown = selected.isNode() ? selected.closedNeighborhood() : selected.union(selected.connectedNodes());
  else if (focusPath) shown = path;
  cy.batch(() => {
    cy.elements().removeClass(MARK_CLASSES);
    if (shown.empty()) return;
    cy.elements().not(shown).addClass('faded');
    shown.addClass('shown');
    selected.addClass('selected');
  });
  return shown.empty() ? cy.elements() : shown;
};

// The title, the "Show all devices" bar and the legend lie over the map
const TOP_INSET = 90;
const TOP_INSET_WITH_BAR = 145;
const BOTTOM_INSET = 90;

export const zoomTo = (cy, elements) => {
  if (elements.empty()) return;
  const box = elements.boundingBox();
  const top = elements.length < cy.elements().length ? TOP_INSET_WITH_BAR : TOP_INSET;
  const height = Math.max(cy.height() - top - BOTTOM_INSET, 100);
  const zoom = Math.min(
    (cy.width() - 100) / Math.max(box.w, 1),
    height / Math.max(box.h, 1),
    1.3
  );
  cy.stop();
  cy.animate({
    zoom,
    pan: { x: cy.width() / 2 - zoom * (box.x1 + box.w / 2), y: top + height / 2 - zoom * (box.y1 + box.h / 2) },
    duration: 350,
    easing: 'ease-in-out-cubic',
  });
};
