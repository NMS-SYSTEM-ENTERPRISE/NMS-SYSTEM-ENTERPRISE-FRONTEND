'use client';

import { copyToClipboard } from '@/utils/copyToClipboard';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { bpAtLeast, useHotkeys, useLocalStorage, useNcmLayout } from './hooks';
import { saveText, getSectionLine } from './ncm-utils';
import styles from './ncm.module.css';

const splitLines = (t) => {
  if (t == null) return [];
  const s = String(t).replace(/\r/g, '');
  const arr = s.split('\n');
  if (arr.length && arr[arr.length - 1] === '') arr.pop();
  return arr.map((l) => l.replace(/\s+$/, ''));
};

/** Unified diff text → [{ t: 'eq'|'del'|'add'|'gap', a, b, text }] (a/b: line numbers) */
const parseUnified = (text) => {
  const out = [];
  let a = 0;
  let b = 0;
  let seen = false;
  splitLines(text).forEach((line) => {
    // "---" / "+++" are the file names only above the first change; below it they are
    // changed lines that begin with "--" / "++" (e.g. a banner)
    if (
      (!seen && (line.startsWith('---') || line.startsWith('+++'))) ||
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
const buildModel = (ops) => {
  const context = 3;
  const bLines = ops
    .filter((o) => o.t !== 'del' && o.t !== 'gap')
    .map((o) => o.text);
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
  let currentHunk = null;
  const flush = () => {
    if (currentHunk && currentHunk.rows.length) hunks.push(currentHunk);
    currentHunk = null;
  };
  items.forEach((it, idx) => {
    if (it.change) {
      if (!currentHunk) currentHunk = { rows: [], changed: true, firstB: null };
      currentHunk.changed = true;
      const { dels, adds } = it.change;
      const pairs = Math.min(dels.length, adds.length);
      const firstB = adds[0]?.b ?? dels[0]?.a;
      if (currentHunk.firstB == null) currentHunk.firstB = firstB;
      for (let k = 0; k < Math.max(dels.length, adds.length); k++) {
        const d = dels[k];
        const ad = adds[k];
        if (k < pairs)
          currentHunk.rows.push({
            kind: 'mod',
            del: d,
            add: ad,
            range: wordRange(d.text, ad.text),
          });
        else if (d) currentHunk.rows.push({ kind: 'del', del: d });
        else currentHunk.rows.push({ kind: 'add', add: ad });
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
      if (currentHunk) head.forEach((o) => currentHunk.rows.push({ kind: 'eq', op: o }));
      else if (head.length) {
        currentHunk = {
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
        if (!currentHunk) currentHunk = { rows: [], changed: false };
        middle.forEach((o) => currentHunk.rows.push({ kind: 'eq', op: o }));
      }
      if (tail.length) {
        if (!currentHunk || middle.length > 6) {
          flush();
          currentHunk = { rows: [], changed: false };
        }
        tail.forEach((o) => currentHunk.rows.push({ kind: 'eq', op: o }));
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
    if (h.changed) {
      const idx = Math.max(0, (h.firstB || 1) - 1);
      h.section = getSectionLine(bLines, idx);
    }
  });
  return { hunks: merged, added, removed, modified };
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
 * <DiffView diff={unifiedText} emptyText="…" />: side by side or unified (the choice is
 * remembered); unchanged lines are folded. Keys: n / p = next / previous change.
 */
export const DiffView = ({ diff = '', emptyText = 'No differences.' }) => {
  const { bp } = useNcmLayout();
  const [modePref, setModePref] = useLocalStorage('ncm.diff.mode', null);
  const mode = modePref || (bpAtLeast('m', bp) ? 'split' : 'unified');
  const [changesOnly, setChangesOnly] = useState(false);
  const [opened, setOpened] = useState(() => new Set());
  const [currentHunk, setCurrentHunk] = useState(0);
  const bodyRef = useRef(null);

  const model = useMemo(() => buildModel(parseUnified(diff)), [diff]);

  const changeHunks = model.hunks
    .map((h, i) => (h.changed ? i : -1))
    .filter((i) => i >= 0);
  const nHunks = changeHunks.length;
  useEffect(() => setCurrentHunk(0), [model]);
  const goToChange = (delta) => {
    if (!nHunks) return;
    const next = (currentHunk + delta + nHunks) % nHunks;
    setCurrentHunk(next);
    const el = bodyRef.current?.querySelector(
      `[data-hunk="${changeHunks[next]}"]`
    );
    el?.scrollIntoView?.({ block: 'center' });
  };
  useHotkeys({ n: () => goToChange(1), p: () => goToChange(-1) });

  const sections = [
    ...new Set(model.hunks.filter((h) => h.section).map((h) => h.section)),
  ];
  const glyph = (k) =>
    k === 'add' ? '+' : k === 'del' ? '−' : k === 'mod' ? '~' : ' ';
  const getRowClass = (k) =>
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
                getRowClass(lk),
                lk === 'empty' && styles.dEmpty
              )}
            >
              {L ? glyph(lk) : ''}
            </td>
            <td
              className={clsx(
                styles.dText,
                getRowClass(lk),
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
                getRowClass(rk),
                rk === 'empty' && styles.dEmpty
              )}
            >
              {R ? glyph(rk) : ''}
            </td>
            <td
              className={clsx(
                styles.dText,
                getRowClass(rk),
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
        <tr key={key} className={getRowClass(r.kind)}>
          <td className={styles.dNo}>{o.a}</td>
          <td className={styles.dNo}>{o.b}</td>
          <td className={styles.dGlyph}>{glyph(r.kind)}</td>
          <td className={styles.dText}>{o.text || ' '}</td>
        </tr>
      );
    });

  return (
    <div className={styles.diff}>
        <div className={styles.diffToolbar}>
          <span className={styles.diffSummary} title={sections.join('\n')}>
            <span className={styles.plus}>+{model.added}</span>{' '}
            <span className={styles.minus}>−{model.removed}</span>{' '}
            <span className={styles.modified}>~{model.modified}</span>
            {sections.length > 0 &&
              ` · ${sections.length} section${sections.length > 1 ? 's' : ''}: ${sections.slice(0, 3).join(', ')}${sections.length > 3 ? ', …' : ''}`}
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
          <span className={styles.toolbarGroup}>
            <button
              type="button"
              className={clsx(styles.toolBtn, styles.toolBtnSm)}
              onClick={() => goToChange(-1)}
              disabled={!nHunks}
              title="Previous change (p)"
            >
              ‹
            </button>
            <span className={styles.updatedAge}>
              {nHunks ? currentHunk + 1 : 0}/{nHunks}
            </span>
            <button
              type="button"
              className={clsx(styles.toolBtn, styles.toolBtnSm)}
              onClick={() => goToChange(1)}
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
            disabled={!diff}
            onClick={async () => {
              if (await copyToClipboard(diff)) toast.success('Copied');
              else toast.error('Could not copy');
            }}
          >
            <Icon icon="lucide:copy" width={13} /> Copy
          </button>
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnSm)}
            title="Download the diff"
            onClick={() => saveText(diff, 'config.diff')}
          >
            <Icon icon="lucide:download" width={13} /> Download
          </button>
        </div>
      <div
        ref={bodyRef}
        className={clsx(styles.diffBody, styles.diffBodyCapped)}
      >
        {nHunks === 0 ? (
          <div className={styles.diffEmpty}>{emptyText}</div>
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
                  h.changed && changeHunks[currentHunk] === hi && styles.dHunkCurrent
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
    </div>
  );
};
