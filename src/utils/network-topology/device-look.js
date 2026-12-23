// Size and name of a device on the maps (Topology and Path Analysis). The layouts keep room for both.

/** 1 connection 40, 4 = 62, 9 = 84, 24 = 126. A camera, UPS or server is always small. */
export const deviceSize = (node) =>
  node.data('endpoint') ? 28 : Math.min(18 + 22 * Math.sqrt(Math.max(node.data('connections'), 1)), 140);

const fontSize = (node) => (node.data('endpoint') ? 9 : Math.max(28, deviceSize(node) / 3));

/** The name in short lines, split after a space, "-" or "_". Of an endpoint two lines; all of it is in the hover box. */
const nameLines = (node) => {
  const longest = node.data('endpoint') ? 11 : 13;
  const lines = [];
  (node.data('name').match(/[^\s_-]+[\s_-]*|[\s_-]+/g) || []).forEach((word) => {
    const last = lines.length - 1;
    if (lines.length && (lines[last] + word).trimEnd().length <= longest) lines[last] += word;
    else lines.push(word);
  });
  const shown = lines.map((line) => line.trimEnd());
  return node.data('endpoint') && shown.length > 2 ? [shown[0], `${shown[1]}…`] : shown;
};

/** cytoscape style of the name. One text size per device: cytoscape cuts names whose text style changes with a class. */
export const NAME_STYLE = {
  label: (n) => nameLines(n).join('\n'),
  'text-wrap': 'wrap',
  'text-max-width': '1000px', // nameLines makes the lines
  'font-size': fontSize,
  'font-weight': 600,
  // Names too small to read are left out until zoomed in: those of endpoints, on a small screen also of small switches
  'min-zoomed-font-size': (n) => (n.data('endpoint') ? 12 : 10),
  'text-valign': (n) => (n.data('endpoint') ? 'top' : 'bottom'), // endpoints are above their switch
  'text-halign': 'center',
  'text-margin-y': (n) => (n.data('endpoint') ? -4 : 5),
};

let pen;
/** Width and height of the name on the map. */
export const nameBox = (node) => {
  pen ||= document.createElement('canvas').getContext('2d');
  pen.font = `600 ${fontSize(node)}px Helvetica Neue, Helvetica, sans-serif`;
  const lines = nameLines(node);
  return {
    w: Math.max(...lines.map((line) => pen.measureText(line).width), 0) + 4,
    h: lines.length * fontSize(node) * 1.05 + 7,
  };
};
