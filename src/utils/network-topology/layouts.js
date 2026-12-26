// Layouts of the Topology map: { device id: { x, y } }.
import cytoscape from 'cytoscape';
import { getNameBox } from './device-look';

const TAU = 2 * Math.PI;
const GAP = 12; // between two devices
const getAverage = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
const compareByConnections = (a, b) => b.data('connections') - a.data('connections') || a.id().localeCompare(b.id());
const getLevel = (node) => node.data('level');

/** { switch: [its endpoints] } and the devices that are not an endpoint of a shown device. */
const groupEndpoints = (cy) => {
  const endpoints = new Map();
  const backbone = [];
  cy.nodes().toArray().sort(compareByConnections).forEach((node) => {
    const [parent] = node.neighborhood('node').toArray();
    if (node.data('endpoint') && parent && !parent.data('endpoint')) {
      endpoints.set(parent.id(), [...(endpoints.get(parent.id()) || []), node]);
    } else {
      backbone.push(node);
    }
  });
  return { endpoints, backbone };
};

/** The room of a device: its name below it and its endpoints with their names in an arc above it.
 * up, down: from the middle of the device to the top and the bottom. */
const createCell = (node, own = []) => {
  const name = getNameBox(node);
  const radius = node.height() / 2;
  const names = own.map(getNameBox);
  const room = Math.max(...names.map((n) => n.w), 34) + 6;
  const orbit = own.length ? Math.max(radius + 24, (own.length * room) / Math.PI) : 0;
  const arc = own.map((endpoint, i) => {
    const angle = -Math.PI * ((i + 0.5) / own.length);
    return { id: endpoint.id(), x: orbit * Math.cos(angle), y: orbit * Math.sin(angle) };
  });
  const half = Math.max(radius, name.w / 2, ...arc.map((e, i) => Math.abs(e.x) + Math.max(14, names[i].w / 2)));
  // A device without a switch on this map is an endpoint itself: its name is above
  const above = node.data('endpoint') ? name.h : 0;
  const up = Math.max(radius + above, ...arc.map((e, i) => 14 + names[i].h - e.y));
  const down = radius + (above ? 0 : name.h);
  return { node, id: node.id(), arc, up, down, w: 2 * half + GAP, h: up + down + GAP };
};

const createCells = (cy) => {
  const { endpoints, backbone } = groupEndpoints(cy);
  return backbone.map((node) => createCell(node, endpoints.get(node.id())));
};

/** Positions of the devices and their endpoints; x and y are the middle of the cell. */
const getPositions = (cells) => {
  const positions = {};
  cells.forEach((cell) => {
    const y = cell.y + (cell.up - cell.down) / 2;
    positions[cell.id] = { x: cell.x, y };
    cell.arc.forEach((e) => { positions[e.id] = { x: cell.x + e.x, y: y + e.y }; });
  });
  return positions;
};

/** Move the cells apart until none covers another one. */
const separateCells = (cells) => {
  for (let round = 0; round < 600; round += 1) {
    let moved = false;
    for (let i = 0; i < cells.length; i += 1) {
      for (let j = i + 1; j < cells.length; j += 1) {
        const a = cells[i];
        const b = cells[j];
        const x = (a.w + b.w) / 2 - Math.abs(b.x - a.x);
        const y = (a.h + b.h) / 2 - Math.abs(b.y - a.y);
        if (x > 0.5 && y > 0.5) {
          const axis = x < y ? 'x' : 'y';
          const move = (Math.min(x, y) / 2) * (b[axis] < a[axis] ? -1 : 1);
          a[axis] -= move;
          b[axis] += move;
          moved = true;
        }
      }
    }
    if (!moved) return;
  }
};

/** The same picture in the form of the screen, and only as large as the devices need. */
const packCells = (cells, aspect) => {
  // Far devices closer to the middle
  const middle = { x: getAverage(cells.map((c) => c.x)), y: getAverage(cells.map((c) => c.y)) };
  cells.forEach((c) => {
    const distance = Math.hypot(c.x - middle.x, c.y - middle.y) || 1;
    c.x = (c.x - middle.x) * distance ** -0.35;
    c.y = (c.y - middle.y) * distance ** -0.35;
  });
  const area = cells.reduce((sum, c) => sum + c.w * c.h, 0);
  const size = { x: Math.sqrt(area * aspect), y: Math.sqrt(area / aspect) };
  ['x', 'y'].forEach((axis) => {
    const values = cells.map((c) => c[axis]);
    const spread = Math.max(...values) - Math.min(...values);
    cells.forEach((c) => { c[axis] *= spread ? size[axis] / spread : 1; });
  });
};

/** The switches spread by their cables. */
const arrangeClusters = (cy, aspect) => {
  const cells = createCells(cy);
  // Start: every device on the ring of its level, in the direction of the one above it. The same start
  // gives the same map at every opening.
  const angles = new Map();
  const start = new Map();
  cells.map((c) => c.node).sort((a, b) => getLevel(a) - getLevel(b) || compareByConnections(a, b)).forEach((node, i) => {
    const above = node.neighborhood('node').toArray().map((n) => angles.get(n.id())).filter((a) => a !== undefined);
    const angle = above.length ? above[0] + ((i % 9) - 4) * (0.9 / (getLevel(node) + 1)) : i * 2.4;
    angles.set(node.id(), angle);
    start.set(node.id(), { x: 260 * getLevel(node) * Math.cos(angle) + i, y: 260 * getLevel(node) * Math.sin(angle) });
  });

  const model = cytoscape({
    headless: true,
    styleEnabled: true,
    layout: { name: 'preset' }, // keep the start; without it cytoscape puts all devices on one point
    style: [{ selector: 'node', style: { width: 'data(size)', height: 'data(size)' } }],
    elements: [
      ...cells.map((c) => ({ data: { id: c.id, size: Math.sqrt(c.w * c.h) }, position: start.get(c.id) })),
      ...cy.edges().toArray()
        .filter((e) => start.has(e.source().id()) && start.has(e.target().id()))
        .map((e) => ({ data: { id: e.id(), source: e.source().id(), target: e.target().id() } })),
    ],
  });
  model.layout({
    name: 'cose', animate: false, fit: false, randomize: false, numIter: 600,
    nodeRepulsion: 60000, idealEdgeLength: 60, gravity: 0.6, nodeOverlap: 20, componentSpacing: 60,
  }).run();
  cells.forEach((c) => Object.assign(c, model.getElementById(c.id).position()));
  model.destroy();
  packCells(cells, aspect);
  separateCells(cells);
  return getPositions(cells);
};

/** Boxes in rows; returns the size of the whole. Sets x and y (left top) of every box. */
const arrangeInRows = (boxes, width, gap) => {
  let x = 0;
  let y = 0;
  let height = 0;
  let used = 0;
  boxes.forEach((box) => {
    if (x && x + box.w > width) {
      x = 0;
      y += height + gap;
      height = 0;
    }
    Object.assign(box, { x, y });
    x += box.w + gap;
    used = Math.max(used, x - gap);
    height = Math.max(height, box.h);
  });
  return { w: used, h: y + height };
};

/** Boxes one after the other, each at the highest free place; returns the size of the whole. */
const arrangeInGaps = (boxes, width, gap) => {
  let floor = [{ x: 0, end: width, y: 0 }]; // how far down each part of the width is filled
  let used = 0;
  let height = 0;
  boxes.forEach((box) => {
    const place = floor
      .map(({ x }) => ({
        x,
        y: Math.max(...floor.filter((f) => f.end > x && f.x < x + box.w).map((f) => f.y)),
      }))
      .filter(({ x }) => x + box.w <= width + 0.5)
      .reduce((best, p) => (p.y < best.y ? p : best), { x: 0, y: height + gap });
    Object.assign(box, place);
    const end = Math.min(place.x + box.w + gap, width);
    floor = [
      ...floor.filter((f) => f.x < place.x).map((f) => ({ ...f, end: Math.min(f.end, place.x) })),
      { x: place.x, end, y: place.y + box.h + gap },
      ...floor.filter((f) => f.end > end).map((f) => ({ ...f, x: Math.max(f.x, end) })),
    ];
    used = Math.max(used, place.x + box.w);
    height = Math.max(height, place.y + box.h);
  });
  return { w: used, h: height };
};

/** `arrange` the boxes in the width that fits the screen best. */
const fitToScreen = (arrange, boxes, aspect, gap) => {
  const widest = Math.max(...boxes.map((b) => b.w));
  const all = boxes.reduce((sum, b) => sum + b.w + gap, 0);
  let best = null;
  for (let width = widest; ; width = Math.min(width * 1.15, all)) {
    const size = arrange(boxes, width, gap);
    const scale = Math.min(aspect / size.w, 1 / size.h);
    if (!best || scale > best.scale * 1.001) best = { width, scale };
    if (width >= all) break;
  }
  return arrange(boxes, best.width, gap);
};

/** Top down: every device above the devices behind it, each branch in its own block. */
const arrangeHierarchy = (cy, aspect) => {
  const cells = createCells(cy);
  const cellOf = new Map(cells.map((c) => [c.id, c]));
  const children = new Map(cells.map((c) => [c.id, []]));
  const tops = [];
  cells.forEach((cell) => {
    const [parent] = cell.node.neighborhood('node').toArray()
      .filter((n) => cellOf.has(n.id()) && getLevel(n) < getLevel(cell.node))
      .sort(compareByConnections);
    if (parent) children.get(parent.id()).push(cell);
    else tops.push(cell);
  });
  /** The devices of `row` side by side, everything behind them below. `shape`: width / height of a branch. */
  const createBlock = (row, shape) => {
    const rowWidth = row.reduce((sum, c) => sum + c.w, 0);
    const up = Math.max(...row.map((c) => c.up));
    const rowHeight = up + Math.max(...row.map((c) => c.down)) + GAP;
    const inner = row.flatMap((c) => children.get(c.id)).map((c) => createBlock([c], shape)).sort((a, b) => b.h - a.h);
    const body = inner.length ? fitToScreen(arrangeInGaps, inner, shape, 4) : { w: 0, h: 0 };
    const w = Math.max(rowWidth, body.w);
    return {
      w,
      h: rowHeight + (inner.length ? 20 + body.h : 0),
      place: (x, y) => {
        let left = x + (w - rowWidth) / 2;
        row.forEach((c) => {
          // The devices of a row on one line
          Object.assign(c, { x: left + c.w / 2, y: y + up + (c.down - c.up) / 2 });
          left += c.w;
        });
        inner.forEach((b) => b.place(x + (w - body.w) / 2 + b.x, y + rowHeight + 20 + b.y));
      },
    };
  };
  // The core devices together at the top; parts without a cable to them in their own block
  const first = Math.min(...tops.map((c) => getLevel(c.node)));
  const core = tops.filter((c) => getLevel(c.node) === first);
  const others = tops.filter((c) => getLevel(c.node) !== first);
  // Wide or narrow branches: what fills the screen best
  const [best] = [0.6, 0.8, 1, 1.3, 1.7, 2.2, 3, 4]
    .map((shape) => {
      const blocks = [createBlock(core, shape), ...others.map((c) => createBlock([c], shape))];
      const size = fitToScreen(arrangeInGaps, blocks, aspect, 30);
      return { blocks, scale: Math.min(aspect / size.w, 1 / size.h) };
    })
    .sort((a, b) => b.scale - a.scale);
  best.blocks.forEach((b) => b.place(b.x, b.y));
  return getPositions(cells);
};

/** Full rings around the core: the more cables between a device and the core, the further outside. */
const arrangeCircle = (cy, aspect) => {
  const wide = Math.min(Math.max(aspect, 1), 1.8);
  const cells = createCells(cy).sort((a, b) => getLevel(a.node) - getLevel(b.node) || compareByConnections(a.node, b.node));
  const waiting = [...cells];
  const angles = new Map();
  let radius = 0;
  let previous = 0;
  while (waiting.length) {
    const core = waiting.filter((c) => getLevel(c.node) === getLevel(waiting[0].node));
    const next = previous ? waiting.slice(0, 40) : core;
    const height = getAverage(next.map((c) => c.h));
    radius += previous ? (previous + height) / 2 : (core.length > 1 ? height / 2 : 0);
    const room = Math.floor((TAU * radius * Math.sqrt((1 + wide * wide) / 2)) / getAverage(next.map((c) => c.w)));
    const ring = waiting.splice(0, previous ? Math.max(room, 1) : Math.min(core.length, Math.max(room, 1)));
    previous = height;
    const step = TAU / ring.length;
    // Every device in the direction of the ones it is connected to
    const wanted = new Map(ring.map((c, i) => {
      const near = c.node.neighborhood('node').toArray().filter((m) => angles.has(m.id())).map((m) => angles.get(m.id()));
      return [c, near.length ? Math.atan2(getAverage(near.map(Math.sin)), getAverage(near.map(Math.cos))) : i * step - Math.PI];
    }));
    ring.sort((a, b) => wanted.get(a) - wanted.get(b));
    const offsets = ring.map((c, i) => wanted.get(c) - i * step);
    const turn = Math.atan2(getAverage(offsets.map(Math.sin)), getAverage(offsets.map(Math.cos)));
    ring.forEach((c, i) => {
      const angle = turn + i * step;
      angles.set(c.id, angle);
      Object.assign(c, { x: wide * radius * Math.cos(angle), y: radius * Math.sin(angle) });
    });
  }
  separateCells(cells);
  return getPositions(cells);
};

/** The device types one after the other, most connections first. */
const arrangeGrid = (cy, aspect) => {
  const cells = createCells(cy);
  const types = [...new Set(cells.map((c) => c.node.data('type')))];
  const boxes = types.flatMap((type) => cells.filter((c) => c.node.data('type') === type));
  fitToScreen(arrangeInRows, boxes, aspect, 6);
  boxes.forEach((c) => {
    c.x += c.w / 2;
    c.y += c.h / 2;
  });
  return getPositions(boxes);
};

const LAYOUTS = { clusters: arrangeClusters, hierarchical: arrangeHierarchy, circular: arrangeCircle, grid: arrangeGrid };

export const LAYOUT_OPTIONS = [
  { value: 'clusters', label: 'Force-Directed' },
  { value: 'hierarchical', label: 'Hierarchical' },
  { value: 'circular', label: 'Circular' },
  { value: 'grid', label: 'Grid' },
];

export const getLayoutPositions = (cy, type) => {
  if (cy.nodes().empty()) return {};
  return (LAYOUTS[type] || arrangeClusters)(cy, cy.width() / Math.max(cy.height(), 1));
};
