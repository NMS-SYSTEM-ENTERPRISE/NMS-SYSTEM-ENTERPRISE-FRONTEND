// Look of the Topology map: green = online, red = offline, larger = more connections.
// Everything else (cable speed, ports, traffic) is shown for the selected device or cable.
import { getDeviceSize, NAME_STYLE } from './device-look';
import { getIconDataUri, STATUS_COLORS } from './utils';

const LINE_COLOR = '#64748b';
const FOCUS_COLOR = '#00c8ff';
const TEXT_STYLE = { color: '#ffffff', 'text-outline-width': 2, 'text-outline-color': '#0a0f1a' };

const getSizeStyle = (factor) => {
  const value = (node) => getDeviceSize(node) * factor;
  return { width: value, height: value };
};
const getStatusColor = (node) => STATUS_COLORS[node.data('status')] || STATUS_COLORS.unknown;

export const MAP_STYLE = [
  {
    selector: 'node',
    style: {
      ...TEXT_STYLE,
      ...getSizeStyle(1),
      shape: 'ellipse',
      'background-color': getStatusColor,
      'background-opacity': 0.18,
      'background-image': (n) => getIconDataUri(n.data('type'), n.data('status')),
      'background-fit': 'none',
      'background-width': '55%',
      'background-height': '55%',
      'border-width': 2,
      'border-color': getStatusColor,
      'border-opacity': 0.7,
      ...NAME_STYLE,
      'transition-property': 'opacity', // not the size: the layouts measure it
      'transition-duration': '0.25s',
    },
  },
  {
    selector: 'edge',
    style: {
      width: 2.5,
      'line-color': (e) => (e.data('status') === 'down' ? STATUS_COLORS.offline : LINE_COLOR),
      'line-style': (e) => (e.data('status') === 'down' ? 'dashed' : 'solid'),
      'curve-style': 'bezier',
      'control-point-step-size': 18,
      opacity: 0.6,
      'z-index': 1,
      'transition-property': 'opacity',
      'transition-duration': '0.25s',
    },
  },
  // The way from a selected device up to the core
  { selector: 'node.path', style: { 'min-zoomed-font-size': 0, 'z-index': 20 } },
  {
    selector: 'node.near',
    style: {
      ...getSizeStyle(1.05),
      'border-opacity': 1,
      'min-zoomed-font-size': 0,
      'z-index': 30,
    },
  },
  {
    selector: 'node.focused, node.found',
    style: {
      ...getSizeStyle(1.25),
      'background-opacity': 0.3,
      'border-color': FOCUS_COLOR,
      'border-opacity': 1,
      'border-width': 4,
      'min-zoomed-font-size': 0,
      'z-index': 40,
    },
  },
  {
    selector: 'edge.near, edge.path, edge:selected',
    style: {
      ...TEXT_STYLE,
      opacity: 1,
      width: 3,
      'line-color': (e) => STATUS_COLORS[e.data('status') === 'down' ? 'offline' : 'online'],
      label: 'data(label)',
      'text-rotation': 'autorotate',
      'font-size': 13,
      'z-index': 25,
    },
  },
  { selector: 'edge.path', style: { opacity: 0.6 } },
  { selector: 'edge:selected', style: { 'line-color': FOCUS_COLOR, width: 5, 'z-index': 50 } },
  { selector: 'node.muted', style: { opacity: 0.15, 'text-opacity': 0 } },
  { selector: 'edge.muted', style: { opacity: 0.06 } },
  // Focus View: only the core devices, or the selected device with its connections
  { selector: '.hidden', style: { opacity: 0, events: 'no' } },
];
