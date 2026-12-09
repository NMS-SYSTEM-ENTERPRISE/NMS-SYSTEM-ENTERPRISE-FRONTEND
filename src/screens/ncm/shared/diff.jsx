'use client';

/**
 * DiffView (spec §2.11) — one diff component for every surface — and CompareDrawer.
 * Input: two texts (client line diff, Myers) or a server unified diff string (legacy `diff`).
 */
import {
  getConfigVersionApi,
  listConfigVersionsApi,
  listNcmDevicesApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { NcmDrawer } from './drawer';
import {
  bpAtLeast,
  useHotkeys,
  useLoader,
  useLocalStorage,
  useNcmLayout,
  useUrlParams,
} from './hooks';
import {
  NCM_HREF,
  compareParam,
  formatDateTime,
  parseCompareParam,
  saveText,
  sectionOf,
} from './ncm-utils';
import styles from './ncm.module.css';
import { NcmButton, NcmEmpty, NcmErrorBanner, NcmMenu } from './primitives';

/* ── Engine ────────────────────────────────────────────────────────────────── */

/** Same volatile header lines the backend ignores (config_normalize.py). */
export const VOLATILE_LINE_PATTERNS = [
  /^\s*!\s*System Up Time\b.*$/i,
  /^\s*!\s*Current SNTP Synchronized Time\b.*$/i,
  /^\s*!\s*Time:\s.*$/,
  /^\s*!\s*Last configuration change at\b.*$/,
  /^\s*!\s*NVRAM config last updated at\b.*$/,
];
export const isNoiseLine = (l) => VOLATILE_LINE_PATTERNS.some((p) => p.test(l));

const splitLines = (t) => {
  if (t == null) return [];
  const s = String(t).replace(/\r/g, '');
  const arr = s.split('\n');
  if (arr.length && arr[arr.length - 1] === '') arr.pop();
  return arr.map((l) => l.replace(/\s+$/, ''));
};

/** Myers O(ND) line diff → ops [{ t: 'eq'|'del'|'add', a, b, text }] (a/b: 1-based line numbers). */
export const diffLines = (aLines, bLines) => {
  const A = aLines;
  const B = bLines;
  let pre = 0;
  while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0;
  while (
    suf < A.length - pre &&
    suf < B.length - pre &&
    A[A.length - 1 - suf] === B[B.length - 1 - suf]
  )
    suf++;
  const a = A.slice(pre, A.length - suf);
  const b = B.slice(pre, B.length - suf);
  const N = a.length;
  const M = b.length;
  const mid = [];
  if (N === 0) b.forEach((_, j) => mid.push(['add', -1, j]));
  else if (M === 0) a.forEach((_, i) => mid.push(['del', i, -1]));
  else {
    const max = N + M;
    const off = max;
    let v = new Int32Array(2 * max + 2);
    const trace = [];
    let found = false;
    const LIMIT = 6000;
    for (let d = 0; d <= max && d <= LIMIT; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x =
          k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])
            ? v[off + k + 1]
            : v[off + k - 1] + 1;
        let y = x - k;
        while (x < N && y < M && a[x] === b[y]) {
          x++;
          y++;
        }
        v[off + k] = x;
        if (x >= N && y >= M) {
          found = true;
          break;
        }
      }
      if (found) {
        trace.push(v.slice());
        break;
      }
    }
    if (!found) {
      a.forEach((_, i) => mid.push(['del', i, -1]));
      b.forEach((_, j) => mid.push(['add', -1, j]));
    } else {
      // backtrack
      let x = N;
      let y = M;
      const ops = [];
      for (let d = trace.length - 2; d >= 0 && (x > 0 || y > 0); d--) {
        const vv = trace[d];
        const k = x - y;
        const prevK =
          k === -d || (k !== d && vv[off + k - 1] < vv[off + k + 1])
            ? k + 1
            : k - 1;
        const prevX = d === 0 ? 0 : vv[off + prevK];
        const prevY = prevX - prevK;
        while (x > prevX && y > prevY) {
          ops.push(['eq', x - 1, y - 1]);
          x--;
          y--;
        }
        if (d > 0) {
          if (x === prevX) ops.push(['add', -1, y - 1]);
          else ops.push(['del', x - 1, -1]);
        }
        x = prevX;
        y = prevY;
      }
      while (x > 0 && y > 0) {
        ops.push(['eq', x - 1, y - 1]);
        x--;
        y--;
      }
      ops.reverse().forEach((o) => mid.push(o));
    }
  }
  const out = [];
  for (let i = 0; i < pre; i++)
    out.push({ t: 'eq', a: i + 1, b: i + 1, text: A[i] });
  mid.forEach(([t, i, j]) => {
    if (t === 'eq') out.push({ t, a: pre + i + 1, b: pre + j + 1, text: a[i] });
    else if (t === 'del') out.push({ t, a: pre + i + 1, b: null, text: a[i] });
    else out.push({ t, a: null, b: pre + j + 1, text: b[j] });
  });
  for (let s = suf; s > 0; s--)
    out.push({
      t: 'eq',
      a: A.length - s + 1,
      b: B.length - s + 1,
      text: A[A.length - s],
    });
  return out;
};

/** Parse a unified diff string → ops (+ 'gap' ops between hunks). */
export const parseUnified = (text) => {
  const out = [];
  let a = 0;
  let b = 0;
  let seen = false;
  splitLines(text).forEach((line) => {
    if (
      line.startsWith('---') ||
      line.startsWith('+++') ||
      line.startsWith('\\')
    )
      return;
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (m) {
      const na = +m[1];
      const nb = +m[2];
      const gap = Math.max(0, na - a - 1);
      if (gap > 0 || seen)
        out.push({ t: 'gap', count: gap, a: a + 1, b: b + 1 });
      a = na - 1;
      b = nb - 1;
      seen = true;
      return;
    }
    if (line.startsWith('+'))
      out.push({ t: 'add', a: null, b: ++b, text: line.slice(1) });
    else if (line.startsWith('-'))
      out.push({ t: 'del', a: ++a, b: null, text: line.slice(1) });
    else
      out.push({
        t: 'eq',
        a: ++a,
        b: ++b,
        text: line.startsWith(' ') ? line.slice(1) : line,
      });
  });
  return out;
};

/** Pair dels/adds inside a change block as modified lines; word-level changed range. */
const wordRange = (x, y) => {
  let p = 0;
  while (p < x.length && p < y.length && x[p] === y[p]) p++;
  let s = 0;
  while (
    s < x.length - p &&
    s < y.length - p &&
    x[x.length - 1 - s] === y[y.length - 1 - s]
  )
    s++;
  return [p, s];
};

/**
 * Build hunks: [{ rows: [{ kind:'eq'|'del'|'add'|'mod'|'collapse'|'gap', ... }], section }]
 * context = 3 lines; unchanged runs > 6 collapse.
 */
const buildModel = (ops, { context = 3, bLines }) => {
  // group change blocks
  const blocks = [];
  let i = 0;
  while (i < ops.length) {
    const o = ops[i];
    if (o.t === 'eq' || o.t === 'gap') {
      blocks.push({ type: o.t, op: o });
      i++;
      continue;
    }
    const dels = [];
    const adds = [];
    while (i < ops.length && (ops[i].t === 'del' || ops[i].t === 'add')) {
      if (ops[i].t === 'del') dels.push(ops[i]);
      else adds.push(ops[i]);
      i++;
    }
    blocks.push({ type: 'change', dels, adds });
  }
  let added = 0;
  let removed = 0;
  let modified = 0;
  blocks.forEach((bk) => {
    if (bk.type !== 'change') return;
    const pairs = Math.min(bk.dels.length, bk.adds.length);
    modified += pairs;
    added += bk.adds.length - pairs;
    removed += bk.dels.length - pairs;
  });
  // segments: runs of eq between changes
  const items = []; // sequence of {eq:[ops]} | {change} | {gap}
  blocks.forEach((bk) => {
    if (bk.type === 'eq') {
      const last = items[items.length - 1];
      if (last && last.eq) last.eq.push(bk.op);
      else items.push({ eq: [bk.op] });
    } else if (bk.type === 'gap') items.push({ gap: bk.op });
    else items.push({ change: bk });
  });
  const hunks = [];
  let cur = null;
  const flush = () => {
    if (cur && cur.rows.length) hunks.push(cur);
    cur = null;
  };
  items.forEach((it, idx) => {
    if (it.change) {
      if (!cur) cur = { rows: [], changed: true, firstB: null };
      cur.changed = true;
      const { dels, adds } = it.change;
      const pairs = Math.min(dels.length, adds.length);
      const firstB = adds[0]?.b ?? dels[0]?.a;
      if (cur.firstB == null) cur.firstB = firstB;
      for (let k = 0; k < Math.max(dels.length, adds.length); k++) {
        const d = dels[k];
        const ad = adds[k];
        if (k < pairs)
          cur.rows.push({
            kind: 'mod',
            del: d,
            add: ad,
            range: wordRange(d.text, ad.text),
          });
        else if (d) cur.rows.push({ kind: 'del', del: d });
        else cur.rows.push({ kind: 'add', add: ad });
      }
    } else if (it.gap) {
      flush();
      hunks.push({
        rows: [{ kind: 'gap', count: it.gap.count }],
        changed: false,
      });
    } else {
      const eq = it.eq;
      const prevChange = idx > 0 && items[idx - 1].change;
      const nextChange = idx < items.length - 1 && items[idx + 1].change;
      const head = prevChange ? eq.slice(0, context) : [];
      const tail = nextChange
        ? eq.slice(Math.max(head.length, eq.length - context))
        : [];
      const middle = eq.slice(head.length, eq.length - tail.length);
      if (cur) head.forEach((o) => cur.rows.push({ kind: 'eq', op: o }));
      else if (head.length) {
        cur = {
          rows: head.map((o) => ({ kind: 'eq', op: o })),
          changed: false,
        };
      }
      if (middle.length > 6) {
        flush();
        hunks.push({
          rows: [{ kind: 'collapse', ops: middle }],
          changed: false,
        });
      } else if (middle.length) {
        if (!cur) cur = { rows: [], changed: false };
        middle.forEach((o) => cur.rows.push({ kind: 'eq', op: o }));
      }
      if (tail.length) {
        if (!cur || middle.length > 6) {
          flush();
          cur = { rows: [], changed: false };
        }
        tail.forEach((o) => cur.rows.push({ kind: 'eq', op: o }));
      }
    }
  });
  flush();
  // merge adjacent non-collapse hunks so a hunk = context + change(s) + context
  const merged = [];
  hunks.forEach((h) => {
    const last = merged[merged.length - 1];
    const isBar = h.rows[0].kind === 'collapse' || h.rows[0].kind === 'gap';
    const lastBar =
      last && (last.rows[0].kind === 'collapse' || last.rows[0].kind === 'gap');
    if (last && !isBar && !lastBar) {
      last.rows.push(...h.rows);
      last.changed = last.changed || h.changed;
      if (last.firstB == null) last.firstB = h.firstB;
    } else merged.push({ ...h });
  });
  merged.forEach((h) => {
    if (h.changed && bLines) {
      const idx = Math.max(0, (h.firstB || 1) - 1);
      h.section = sectionOf(bLines, idx);
    }
  });
  return { hunks: merged, added, removed, modified };
};

/** Unified diff text (for Copy / Download) from ops. */
export const toUnifiedText = (ops, nameA = 'a', nameB = 'b', context = 3) => {
  const out = [`--- ${nameA}`, `+++ ${nameB}`];
  const changed = ops.map((o) => o.t === 'add' || o.t === 'del');
  let i = 0;
  while (i < ops.length) {
    if (!changed[i]) {
      i++;
      continue;
    }
    let start = Math.max(0, i - context);
    let end = i;
    while (end < ops.length) {
      if (changed[end]) {
        end++;
        continue;
      }
      let run = 0;
      while (end + run < ops.length && !changed[end + run]) run++;
      if (end + run >= ops.length || run > context * 2) {
        end = Math.min(ops.length, end + context);
        break;
      }
      end += run;
    }
    const slice = ops.slice(start, end).filter((o) => o.t !== 'gap');
    const aStart = slice.find((o) => o.a != null)?.a || 0;
    const bStart = slice.find((o) => o.b != null)?.b || 0;
    const aLen = slice.filter((o) => o.t !== 'add').length;
    const bLen = slice.filter((o) => o.t !== 'del').length;
    out.push(`@@ -${aStart},${aLen} +${bStart},${bLen} @@`);
    slice.forEach((o) =>
      out.push(`${o.t === 'add' ? '+' : o.t === 'del' ? '-' : ' '}${o.text}`)
    );
    i = end;
  }
  return out.join('\n') + '\n';
};

/* ── View ──────────────────────────────────────────────────────────────────── */

const Text = ({ text, range }) => {
  if (!range) return <>{text || ' '}</>;
  const [p, s] = range;
  const midEnd = text.length - s;
  if (midEnd <= p) return <>{text || ' '}</>;
  return (
    <>
      {text.slice(0, p)}
      <span className={styles.dWord}>{text.slice(p, midEnd)}</span>
      {text.slice(midEnd)}
    </>
  );
};

/**
 * <DiffView left={{ text, label: 'core-sw-12 · v40' }} right={{ text, label: '… · v41' }}
 *           header={node} footer={node} fill counts={{ added, removed }} downloadName="core-sw-12_v40_v41" />
 * <DiffView diff={unifiedText} emptyText="No diff stored." />   // legacy / server diff
 * Options: mode ('split'|'unified'; default remembered, split ≥1280px), changesOnly, ignoreNoise (texts only),
 * onIgnoreNoiseChange (server-backed callers refetch with ignore_volatile), hideToolbar, maxHeight.
 * Keys: n / p = next / previous change.
 */
export const DiffView = ({
  diff,
  left,
  right,
  before,
  after,
  header,
  footer,
  emptyText,
  fill,
  counts,
  downloadName = 'config',
  ignoreNoise: ignoreNoiseProp,
  onIgnoreNoiseChange,
  hideToolbar,
  maxHeight,
  keyboard = true,
  loading,
}) => {
  const { bp } = useNcmLayout();
  const [modePref, setModePref] = useLocalStorage('ncm.diff.mode', null);
  const mode = modePref || (bpAtLeast('m', bp) ? 'split' : 'unified');
  const [changesOnly, setChangesOnly] = useState(false);
  const [noiseLocal, setNoiseLocal] = useState(true);
  const ignoreNoise = ignoreNoiseProp ?? noiseLocal;
  const [opened, setOpened] = useState(() => new Set());
  const [cur, setCur] = useState(0);
  const bodyRef = useRef(null);

  const leftText = left?.text ?? before;
  const rightText = right?.text ?? after;
  const textMode = diff == null && (leftText != null || rightText != null);

  const model = useMemo(() => {
    let ops;
    let bLines = null;
    if (textMode) {
      let a = splitLines(leftText);
      let b = splitLines(rightText);
      if (ignoreNoise) {
        a = a.filter((l) => !isNoiseLine(l));
        b = b.filter((l) => !isNoiseLine(l));
      }
      bLines = b;
      ops = diffLines(a, b);
    } else {
      ops = parseUnified(diff || '');
      bLines = ops
        .filter((o) => o.t !== 'del' && o.t !== 'gap')
        .map((o) => o.text);
    }
    const m = buildModel(ops, { bLines });
    return { ...m, ops };
  }, [textMode, leftText, rightText, diff, ignoreNoise]);

  const changeHunks = model.hunks
    .map((h, i) => (h.changed ? i : -1))
    .filter((i) => i >= 0);
  const nHunks = changeHunks.length;
  useEffect(() => setCur(0), [model]);
  const go = (delta) => {
    if (!nHunks) return;
    const next = (cur + delta + nHunks) % nHunks;
    setCur(next);
    const el = bodyRef.current?.querySelector(
      `[data-hunk="${changeHunks[next]}"]`
    );
    el?.scrollIntoView?.({ block: 'center' });
  };
  useHotkeys(keyboard ? { n: () => go(1), p: () => go(-1) } : {}, [
    keyboard,
    cur,
    nHunks,
    model,
  ]);

  const sections = [
    ...new Set(model.hunks.filter((h) => h.section).map((h) => h.section)),
  ];
  const add = counts?.added ?? model.added;
  const rem = counts?.removed ?? model.removed;
  const summary = `+${add} −${rem}${counts ? '' : ` ~${model.modified}`}${
    sections.length
      ? ` · ${sections.length} section${sections.length > 1 ? 's' : ''}: ${sections.slice(0, 3).join(', ')}${sections.length > 3 ? ', …' : ''}`
      : ''
  }`;
  const nothing = nHunks === 0;
  const unifiedText = () =>
    textMode
      ? toUnifiedText(model.ops, left?.label || 'left', right?.label || 'right')
      : diff || '';

  const glyph = (k) =>
    k === 'add' ? '+' : k === 'del' ? '−' : k === 'mod' ? '~' : ' ';
  const cls = (k) =>
    k === 'add'
      ? styles.dAdd
      : k === 'del'
        ? styles.dDel
        : k === 'mod'
          ? styles.dMod
          : undefined;

  const renderRows = (h, hi) =>
    h.rows.map((r, ri) => {
      const key = `${hi}-${ri}`;
      if (r.kind === 'gap')
        return (
          <tr key={key} className={styles.dCollapse}>
            <td colSpan={mode === 'split' ? 6 : 4}>
              {r.count
                ? `⋯ ${r.count} unchanged lines (not in this diff)`
                : '⋯'}
            </td>
          </tr>
        );
      if (r.kind === 'collapse') {
        if (changesOnly) return null;
        if (!opened.has(hi))
          return (
            <tr
              key={key}
              className={styles.dCollapse}
              onClick={() => setOpened((s) => new Set(s).add(hi))}
              title="Show these lines"
            >
              <td colSpan={mode === 'split' ? 6 : 4}>
                ⋯ {r.ops.length} unchanged lines (expand)
              </td>
            </tr>
          );
        return r.ops.map((o, oi) =>
          mode === 'split' ? (
            <tr key={`${key}-${oi}`}>
              <td className={styles.dNo}>{o.a}</td>
              <td className={styles.dGlyph} />
              <td className={styles.dText}>{o.text || ' '}</td>
              <td className={clsx(styles.dNo, styles.dSplitSep)}>{o.b}</td>
              <td className={styles.dGlyph} />
              <td className={styles.dText}>{o.text || ' '}</td>
            </tr>
          ) : (
            <tr key={`${key}-${oi}`}>
              <td className={styles.dNo}>{o.a}</td>
              <td className={styles.dNo}>{o.b}</td>
              <td className={styles.dGlyph} />
              <td className={styles.dText}>{o.text || ' '}</td>
            </tr>
          )
        );
      }
      if (r.kind === 'eq' && changesOnly) return null;
      if (mode === 'split') {
        const L = r.kind === 'eq' ? r.op : r.del;
        const R = r.kind === 'eq' ? r.op : r.add;
        const lk =
          r.kind === 'eq'
            ? 'eq'
            : r.kind === 'mod'
              ? 'mod'
              : L
                ? 'del'
                : 'empty';
        const rk =
          r.kind === 'eq'
            ? 'eq'
            : r.kind === 'mod'
              ? 'mod'
              : R
                ? 'add'
                : 'empty';
        return (
          <tr key={key}>
            <td className={styles.dNo}>{L?.a}</td>
            <td
              className={clsx(
                styles.dGlyph,
                cls(lk),
                lk === 'empty' && styles.dEmpty
              )}
            >
              {L ? glyph(lk) : ''}
            </td>
            <td
              className={clsx(
                styles.dText,
                cls(lk),
                lk === 'empty' && styles.dEmpty
              )}
            >
              {L ? (
                <Text text={L.text} range={r.kind === 'mod' ? r.range : null} />
              ) : (
                ''
              )}
            </td>
            <td className={clsx(styles.dNo, styles.dSplitSep)}>{R?.b}</td>
            <td
              className={clsx(
                styles.dGlyph,
                cls(rk),
                rk === 'empty' && styles.dEmpty
              )}
            >
              {R ? glyph(rk) : ''}
            </td>
            <td
              className={clsx(
                styles.dText,
                cls(rk),
                rk === 'empty' && styles.dEmpty
              )}
            >
              {R ? (
                <Text text={R.text} range={r.kind === 'mod' ? r.range : null} />
              ) : (
                ''
              )}
            </td>
          </tr>
        );
      }
      if (r.kind === 'mod')
        return (
          <Fragment key={key}>
            <tr className={styles.dMod}>
              <td className={styles.dNo}>{r.del.a}</td>
              <td className={styles.dNo} />
              <td className={styles.dGlyph}>−</td>
              <td className={styles.dText}>
                <Text text={r.del.text} range={r.range} />
              </td>
            </tr>
            <tr className={styles.dMod}>
              <td className={styles.dNo} />
              <td className={styles.dNo}>{r.add.b}</td>
              <td className={styles.dGlyph}>~</td>
              <td className={styles.dText}>
                <Text text={r.add.text} range={r.range} />
              </td>
            </tr>
          </Fragment>
        );
      const o = r.kind === 'eq' ? r.op : r.kind === 'del' ? r.del : r.add;
      return (
        <tr key={key} className={cls(r.kind)}>
          <td className={styles.dNo}>{o.a}</td>
          <td className={styles.dNo}>{o.b}</td>
          <td className={styles.dGlyph}>{glyph(r.kind)}</td>
          <td className={styles.dText}>{o.text || ' '}</td>
        </tr>
      );
    });

  return (
    <div
      className={clsx(styles.diff, fill && styles.diffFill)}
      style={fill ? { minHeight: 0 } : undefined}
    >
      {header && <div className={styles.diffHeader}>{header}</div>}
      {!header && textMode && (left?.label || right?.label) && (
        <div className={styles.diffHeader}>
          <span className={styles.diffSide}>
            <span className={styles.diffSideLabel}>Left</span>
            <span className={styles.mono}>{left?.label}</span>
          </span>
          <Icon
            icon="lucide:arrow-left-right"
            width={14}
            className={styles.muted}
          />
          <span className={styles.diffSide}>
            <span className={styles.diffSideLabel}>Right</span>
            <span className={styles.mono}>{right?.label}</span>
          </span>
        </div>
      )}
      {!hideToolbar && (
        <div className={styles.diffToolbar}>
          <span className={styles.diffSummary} title={sections.join('\n')}>
            <span className={styles.plus}>+{add}</span>{' '}
            <span className={styles.minus}>−{rem}</span>
            {!counts && (
              <span style={{ color: 'var(--color-chart-orange)' }}>
                {' '}
                ~{model.modified}
              </span>
            )}
            {sections.length > 0 &&
              ` · ${summary.split(' · ').slice(1).join(' · ')}`}
          </span>
          <span
            className={clsx(styles.segmented, styles.segSm)}
            role="group"
            aria-label="Diff layout"
          >
            <button
              type="button"
              className={clsx(
                styles.segment,
                mode === 'split' && styles.segmentActive
              )}
              onClick={() => setModePref('split')}
            >
              Side-by-side
            </button>
            <button
              type="button"
              className={clsx(
                styles.segment,
                mode === 'unified' && styles.segmentActive
              )}
              onClick={() => setModePref('unified')}
            >
              Unified
            </button>
          </span>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={changesOnly}
              onChange={(e) => setChangesOnly(e.target.checked)}
            />
            Changes only
          </label>
          {(textMode || onIgnoreNoiseChange) && (
            <label
              className={styles.checkLabel}
              title="Ignore lines that change on every backup (uptime, clock)"
            >
              <input
                type="checkbox"
                checked={ignoreNoise}
                onChange={(e) =>
                  onIgnoreNoiseChange
                    ? onIgnoreNoiseChange(e.target.checked)
                    : setNoiseLocal(e.target.checked)
                }
              />
              Ignore noise
            </label>
          )}
          <span className={styles.toolbarGroup}>
            <button
              type="button"
              className={clsx(styles.toolBtn, styles.toolBtnSm)}
              onClick={() => go(-1)}
              disabled={!nHunks}
              title="Previous change (p)"
            >
              ‹
            </button>
            <span className={styles.updatedAge}>
              {nHunks ? cur + 1 : 0}/{nHunks}
            </span>
            <button
              type="button"
              className={clsx(styles.toolBtn, styles.toolBtnSm)}
              onClick={() => go(1)}
              disabled={!nHunks}
              title="Next change (n)"
            >
              ›
            </button>
          </span>
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnSm)}
            title="Copy diff"
            onClick={() => navigator.clipboard?.writeText(unifiedText())}
          >
            <Icon icon="lucide:copy" width={13} /> Copy
          </button>
          <NcmMenu
            label={
              <>
                <Icon icon="lucide:download" width={13} /> Download
              </>
            }
            small={false}
            title="Download"
            items={[
              {
                label: 'Diff (.diff)',
                onClick: () => saveText(unifiedText(), `${downloadName}.diff`),
              },
              textMode &&
                leftText != null && {
                  label: `Left (${left?.label || 'left'}.cfg)`,
                  onClick: () =>
                    saveText(
                      leftText,
                      `${(left?.file || left?.label || 'left').replace(/[^\w.-]+/g, '_')}.cfg`
                    ),
                },
              textMode &&
                rightText != null && {
                  label: `Right (${right?.label || 'right'}.cfg)`,
                  onClick: () =>
                    saveText(
                      rightText,
                      `${(right?.file || right?.label || 'right').replace(/[^\w.-]+/g, '_')}.cfg`
                    ),
                },
            ]}
          />
        </div>
      )}
      <div
        ref={bodyRef}
        className={clsx(styles.diffBody, !fill && styles.diffBodyCapped)}
        style={maxHeight ? { maxHeight } : undefined}
      >
        {loading ? (
          <div className={styles.diffEmpty}>Loading…</div>
        ) : nothing ? (
          <div className={styles.diffEmpty}>
            {emptyText ||
              (left?.label && right?.label
                ? `No differences: ${left.label} and ${right.label} are identical${textMode && ignoreNoise ? ' (noise ignored)' : ''}.`
                : `No differences${textMode && ignoreNoise ? ' (noise ignored)' : ''}.`)}
          </div>
        ) : (
          <table className={styles.diffTable}>
            <colgroup>
              {mode === 'split' ? (
                <>
                  <col style={{ width: 48 }} />
                  <col style={{ width: 18 }} />
                  <col />
                  <col style={{ width: 48 }} />
                  <col style={{ width: 18 }} />
                  <col />
                </>
              ) : (
                <>
                  <col style={{ width: 48 }} />
                  <col style={{ width: 48 }} />
                  <col style={{ width: 18 }} />
                  <col />
                </>
              )}
            </colgroup>
            {model.hunks.map((h, hi) => (
              <tbody
                key={hi}
                data-hunk={hi}
                className={clsx(
                  h.changed && changeHunks[cur] === hi && styles.dHunkCurrent
                )}
              >
                {h.changed && h.section && (
                  <tr className={styles.dHunkHead}>
                    <td colSpan={mode === 'split' ? 6 : 4}>{h.section}</td>
                  </tr>
                )}
                {renderRows(h, hi)}
              </tbody>
            ))}
          </table>
        )}
      </div>
      {footer && <div className={styles.diffFooter}>{footer}</div>}
    </div>
  );
};

/* ── Compare drawer (§2.11, §0.30) ─────────────────────────────────────────── */

const vLabel = (v) =>
  v
    ? `v${v.version_number}${v.is_baseline ? ' ★' : ''} · ${formatDateTime(v.collected_at)}${v.created_by ? ` · ${v.created_by}` : ''}${
        v.lines_added || v.lines_removed
          ? ` · +${v.lines_added || 0}/−${v.lines_removed || 0}`
          : ''
      }`
    : '';

const VersionSelect = ({ versions, value, onChange, ariaLabel }) => (
  <select
    className={clsx(styles.nativeSelect)}
    style={{ height: 30, padding: '0 8px', width: 'auto', maxWidth: 320 }}
    value={value ?? ''}
    aria-label={ariaLabel}
    onChange={(e) => onChange(Number(e.target.value))}
  >
    {versions.map((v) => (
      <option key={v.id} value={v.id}>
        {vLabel(v)}
      </option>
    ))}
  </select>
);

const useDeviceVersions = (deviceId) =>
  useLoader(async () => {
    if (!deviceId) return [];
    const rows = await listConfigVersionsApi(deviceId);
    return [...(rows || [])].sort(
      (a, b) => b.version_number - a.version_number
    );
  }, [deviceId]);

const useVersionText = (deviceId, versionId) =>
  useLoader(async () => {
    if (!deviceId || !versionId) return null;
    return getConfigVersionApi(deviceId, versionId);
  }, [deviceId, versionId]);

/**
 * Compare drawer (720px, Expand to full screen).
 * Controlled: <CompareDrawer open deviceId={12} deviceName="core-sw-12" leftVersionId={381} rightVersionId={395}
 *   against="previous|baseline" onClose={…}
 *   onSetBaseline={(version, deviceId) => …}   // footer "Set vN as Baseline" (when right = latest, not baseline)
 *   onRestore={(version, deviceId) => …}       // default: link to /ncm/jobs/restore/new?device=&version=
 *   onMarkReviewed={(left, right) => …}        // footer "Mark Reviewed…" (Change log context)
 * URL mode: <CompareDrawer urlSync /> opens from ?compare=12:381..12:395 and writes it back.
 */
export const CompareDrawer = ({
  open: openProp,
  onClose,
  deviceId: deviceIdProp,
  deviceName,
  leftVersionId: leftProp,
  rightVersionId: rightProp,
  rightDeviceId: rightDeviceProp,
  against = 'previous',
  onSetBaseline,
  onRestore,
  onMarkReviewed,
  urlSync,
}) => {
  const [params, setParams] = useUrlParams();
  const fromUrl = urlSync ? parseCompareParam(params.compare) : null;
  const open = urlSync ? !!fromUrl || !!openProp : !!openProp;
  const [leftDev, setLeftDev] = useState(null);
  const [rightDev, setRightDev] = useState(null);
  const [leftId, setLeftId] = useState(null);
  const [rightId, setRightId] = useState(null);
  const [chip, setChip] = useState(against);

  useEffect(() => {
    if (!open) return;
    const ld = fromUrl?.left.deviceId ?? deviceIdProp;
    setLeftDev(ld);
    setRightDev(fromUrl?.right.deviceId ?? rightDeviceProp ?? ld);
    setLeftId(fromUrl?.left.versionId ?? leftProp ?? null);
    setRightId(fromUrl?.right.versionId ?? rightProp ?? null);
    setChip(fromUrl || leftProp ? 'any' : against);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    deviceIdProp,
    leftProp,
    rightProp,
    rightDeviceProp,
    params.compare,
  ]);

  const lv = useDeviceVersions(open ? leftDev : null);
  const rv = useDeviceVersions(open && rightDev !== leftDev ? rightDev : null);
  const leftVersions = lv.data || [];
  const rightVersions = rightDev === leftDev ? leftVersions : rv.data || [];
  const latestRight = rightVersions[0];
  const baselineLeft = leftVersions.find((v) => v.is_baseline);

  // defaults: right = latest; left = previous or baseline
  useEffect(() => {
    if (!open || !rightVersions.length) return;
    if (rightId == null) setRightId(rightVersions[0].id);
  }, [open, rightVersions, rightId]);
  useEffect(() => {
    if (!open || !leftVersions.length || leftId != null) return;
    const r = rightVersions.find((v) => v.id === rightId) || rightVersions[0];
    if (chip === 'baseline' && baselineLeft) setLeftId(baselineLeft.id);
    else {
      const prev = leftVersions.find(
        (v) => r && v.version_number < r.version_number
      );
      setLeftId((prev || leftVersions[leftVersions.length - 1])?.id ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, leftVersions, rightId, chip]);

  // keep the URL in sync
  useEffect(() => {
    if (!urlSync || !open || !leftDev || !leftId || !rightId) return;
    const v = compareParam(
      { deviceId: leftDev, versionId: leftId },
      { deviceId: rightDev, versionId: rightId }
    );
    if (v !== params.compare) setParams({ compare: v });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSync, open, leftDev, rightDev, leftId, rightId]);

  const lt = useVersionText(open ? leftDev : null, leftId);
  const rt = useVersionText(open ? rightDev : null, rightId);

  const { data: devices } = useLoader(async () => {
    if (!open) return [];
    const res = await listNcmDevicesApi({
      page_size: 500,
      ncm_status: 'ACTIVE',
      fields: 'device_id,device_name,device_ip',
    });
    return res?.devices || [];
  }, [open]);
  const devName = (id) => {
    const d = (devices || []).find((x) => x.device_id === id);
    return d
      ? d.device_name || d.device_ip
      : id === deviceIdProp && deviceName
        ? deviceName
        : `Device #${id}`;
  };

  const close = () => {
    if (urlSync) setParams({ compare: null });
    onClose?.();
  };

  if (!open) return null;
  const L = leftVersions.find((v) => v.id === leftId);
  const R = rightVersions.find((v) => v.id === rightId);
  const sameDevice = leftDev === rightDev;
  const pickPrev = () => {
    setChip('previous');
    const prev = leftVersions.find(
      (v) => R && v.version_number < R.version_number
    );
    if (prev) setLeftId(prev.id);
  };
  const pickBaseline = () => {
    setChip('baseline');
    if (baselineLeft) setLeftId(baselineLeft.id);
  };
  const err = lv.error || rv.error || lt.error || rt.error;
  const leftLabel = L ? `${devName(leftDev)} · v${L.version_number}` : '';
  const rightLabel = R ? `${devName(rightDev)} · v${R.version_number}` : '';
  const canSetBaseline =
    onSetBaseline &&
    sameDevice &&
    R &&
    latestRight &&
    R.id === latestRight.id &&
    !R.is_baseline;

  return (
    <NcmDrawer
      open
      onClose={close}
      size="wide"
      expandable
      flush
      title={sameDevice ? `Compare · ${devName(leftDev)}` : 'Compare devices'}
      icon="lucide:git-compare"
      ariaLabel="Compare versions"
      footer={
        sameDevice && L && R ? (
          <>
            {onRestore ? (
              <NcmButton
                icon="lucide:history"
                onClick={() => onRestore(L, leftDev)}
              >
                Restore to v{L.version_number}…
              </NcmButton>
            ) : (
              <NcmButton
                icon="lucide:history"
                href={NCM_HREF.restore({ device: leftDev, version: L.id })}
              >
                Restore to v{L.version_number}…
              </NcmButton>
            )}
            {canSetBaseline && (
              <NcmButton
                icon="lucide:star"
                onClick={() => onSetBaseline(R, rightDev)}
              >
                Set v{R.version_number} as Baseline
              </NcmButton>
            )}
            {onMarkReviewed && (
              <NcmButton
                icon="lucide:check-check"
                onClick={() => onMarkReviewed(L, R)}
              >
                Mark Reviewed…
              </NcmButton>
            )}
            <div className={styles.drawerFooterEnd}>
              <NcmButton onClick={close}>Close</NcmButton>
            </div>
          </>
        ) : (
          <div className={styles.drawerFooterEnd}>
            <NcmButton onClick={close}>Close</NcmButton>
          </div>
        )
      }
    >
      {err && (
        <NcmErrorBanner
          title="Couldn't load versions"
          error={err}
          onRetry={() => {
            lv.reload();
            rt.reload();
            lt.reload();
          }}
        />
      )}
      {!lv.loading && !leftVersions.length && !err ? (
        <NcmEmpty
          kind="first-use"
          title="No versions yet"
          text="Back up this device first; then versions can be compared."
          compact
        />
      ) : (
        <DiffView
          fill
          loading={lt.loading || rt.loading}
          left={{
            text: lt.data?.raw_config ?? null,
            label: leftLabel,
            file: `${devName(leftDev)}_v${L?.version_number}`,
          }}
          right={{
            text: rt.data?.raw_config ?? null,
            label: rightLabel,
            file: `${devName(rightDev)}_v${R?.version_number}`,
          }}
          downloadName={`${devName(leftDev)}_v${L?.version_number}_v${R?.version_number}`}
          header={
            <>
              <span className={styles.diffSide}>
                <span className={styles.diffSideLabel}>Left</span>
                <span className={styles.mono}>{devName(leftDev)}</span>
                <VersionSelect
                  versions={leftVersions}
                  value={leftId}
                  ariaLabel="Left version"
                  onChange={(id) => {
                    setChip('any');
                    setLeftId(id);
                  }}
                />
              </span>
              <Icon
                icon="lucide:arrow-left-right"
                width={14}
                className={styles.muted}
              />
              <span className={styles.diffSide}>
                <span className={styles.diffSideLabel}>Right</span>
                <select
                  className={styles.nativeSelect}
                  style={{
                    height: 30,
                    padding: '0 8px',
                    width: 'auto',
                    maxWidth: 200,
                  }}
                  aria-label="Right device"
                  value={rightDev ?? ''}
                  onChange={(e) => {
                    setRightDev(Number(e.target.value));
                    setRightId(null);
                    setChip('any');
                  }}
                >
                  {!(devices || []).some((d) => d.device_id === rightDev) &&
                    rightDev && (
                      <option value={rightDev}>{devName(rightDev)}</option>
                    )}
                  {(devices || []).map((d) => (
                    <option key={d.device_id} value={d.device_id}>
                      {d.device_name || d.device_ip}
                    </option>
                  ))}
                </select>
                <VersionSelect
                  versions={rightVersions}
                  value={rightId}
                  ariaLabel="Right version"
                  onChange={(id) => {
                    setChip('any');
                    setRightId(id);
                  }}
                />
              </span>
              {sameDevice && (
                <span className={styles.chipRow} style={{ marginLeft: 'auto' }}>
                  <button
                    type="button"
                    className={clsx(
                      styles.chip,
                      styles.chipV2,
                      chip === 'previous' && styles.chipActive
                    )}
                    onClick={pickPrev}
                  >
                    vs previous
                  </button>
                  <button
                    type="button"
                    className={clsx(
                      styles.chip,
                      styles.chipV2,
                      chip === 'baseline' && styles.chipActive
                    )}
                    onClick={pickBaseline}
                    disabled={!baselineLeft}
                    title={baselineLeft ? undefined : 'No baseline set'}
                  >
                    vs baseline
                  </button>
                  <button
                    type="button"
                    className={clsx(
                      styles.chip,
                      styles.chipV2,
                      chip === 'any' && styles.chipActive
                    )}
                    onClick={() => setChip('any')}
                  >
                    any two
                  </button>
                </span>
              )}
            </>
          }
        />
      )}
      {!sameDevice && (
        <div className={styles.notice} style={{ margin: 12 }}>
          Comparing two devices: restore and baseline actions are not available
          here.{' '}
          <Link
            className={styles.link}
            href={NCM_HREF.device(rightDev, { tab: 'versions' })}
          >
            Open {devName(rightDev)}
          </Link>
        </div>
      )}
    </NcmDrawer>
  );
};
