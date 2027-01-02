// Collects the icons the app uses into src/assets/icons/icons.json, so they show without internet.
// Runs before every "npm run dev" and "npm run build"; by hand: npm run icons
import { getIcons } from '@iconify/utils';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'src/assets/icons/icons.json');
// The API sends some icon names too. This folder can be absent, e.g. when only the website is checked out
const BACKEND = join(ROOT, '../NMS-SYSTEM-ENTERPRISE-BACKEND-UPDATED/app');
const SETS = ['mdi', 'lucide', 'ph', 'line-md', 'eos-icons'];
const NAME = new RegExp(`['"\`](${SETS.join('|')}):([a-z0-9]+(?:-[a-z0-9]+)*)['"\`]`, 'g');

const used = Object.fromEntries(SETS.map((set) => [set, new Set()]));

const collect = (folder, extensions) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) collect(path, extensions);
    else if (extensions.includes(extname(entry.name))) {
      for (const [, set, name] of readFileSync(path, 'utf8').matchAll(NAME)) used[set].add(name);
    }
  }
};

collect(join(ROOT, 'src'), ['.js', '.jsx']);
if (existsSync(BACKEND)) collect(BACKEND, ['.py']);
else if (existsSync(TARGET)) {
  // Without the backend its names are unknown: keep the icons already in the file
  for (const { prefix, icons, aliases } of JSON.parse(readFileSync(TARGET, 'utf8'))) {
    Object.keys({ ...icons, ...aliases }).forEach((name) => used[prefix]?.add(name));
  }
}

const require = createRequire(import.meta.url);
const sorted = (items) => Object.fromEntries(Object.entries(items).sort(([a], [b]) => (a < b ? -1 : 1)));
const missing = [];
const collections = SETS.filter((set) => used[set].size).map((set) => {
  const names = [...used[set]].sort();
  const data = getIcons(require(`@iconify-json/${set}/icons.json`), names, true);
  missing.push(...(data?.not_found || []).map((name) => `${set}:${name}`));
  if (!data) return null;
  delete data.not_found;
  data.icons = sorted(data.icons);
  if (data.aliases) data.aliases = sorted(data.aliases);
  return data;
}).filter(Boolean);

const content = `${JSON.stringify(collections)}\n`;
if (!existsSync(TARGET) || readFileSync(TARGET, 'utf8') !== content) writeFileSync(TARGET, content);

const count = collections.reduce((sum, { icons, aliases }) => sum + Object.keys({ ...icons, ...aliases }).length, 0);
console.log(`Icons: ${count} in the app, ${Math.round(content.length / 1024)} KB`);
if (missing.length) console.warn(`Icons that do not exist, use another name: ${missing.join(', ')}`);
