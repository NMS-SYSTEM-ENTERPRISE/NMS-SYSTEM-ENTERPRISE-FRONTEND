'use client';

/**
 * CodeView (spec §2.12): mono 13/20, 48px gutter, no wrap by default (Wrap toggle),
 * toolbar (file name, size, collected, captured by, search ‹ ›, Wrap, Copy, Download),
 * folding of top-level blocks + Jump to section, highlight (comments muted, top-level keyword
 * bold, IPs cyan), highlightLines [{ line, tone }] scrolls to the first and draws a tone bar.
 */
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDateTimeFull, saveText, timeAgo } from './ncm-utils';
import styles from './ncm.module.css';
import { NcmPill } from './primitives';

const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g;
const TONE_VAR = {
  critical: 'var(--ncm-st-critical)',
  high: 'var(--ncm-st-high)',
  medium: 'var(--ncm-st-medium)',
  ok: 'var(--ncm-st-ok)',
  info: 'var(--ncm-st-info)',
  active: 'var(--ncm-st-active)',
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Split a line into highlighted pieces (search matches win over syntax). */
const renderLine = (line, query, isCurrentLine, curMatchInLine) => {
  if (!line) return ' ';
  const trimmed = line.trimStart();
  if (trimmed.startsWith('!') || trimmed.startsWith('#'))
    return (
      <span className={styles.cComment}>
        {withSearch(line, query, isCurrentLine, curMatchInLine)}
      </span>
    );
  if (query) return withSearch(line, query, isCurrentLine, curMatchInLine);
  const parts = [];
  let first = null;
  if (!/^\s/.test(line)) {
    const m = /^(\S+)/.exec(line);
    if (m) {
      first = m[1];
      parts.push(
        <span key="kw" className={styles.cKeyword}>
          {first}
        </span>
      );
    }
  }
  const rest = first ? line.slice(first.length) : line;
  let last = 0;
  rest.replace(IP_RE, (ip, idx) => {
    if (idx > last) parts.push(rest.slice(last, idx));
    parts.push(
      <span key={`ip${idx}`} className={styles.cIp}>
        {ip}
      </span>
    );
    last = idx + ip.length;
    return ip;
  });
  if (last < rest.length) parts.push(rest.slice(last));
  return parts;
};

const withSearch = (line, query, isCurrentLine, curMatchInLine) => {
  if (!query) return line;
  const re = new RegExp(escapeRe(query), 'gi');
  const out = [];
  let last = 0;
  let n = 0;
  let m;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    out.push(
      <mark
        key={m.index}
        className={clsx(
          styles.cMatch,
          isCurrentLine && n === curMatchInLine && styles.cMatchCurrent
        )}
      >
        {m[0]}
      </mark>
    );
    last = m.index + m[0].length;
    n++;
    if (!m[0].length) re.lastIndex++;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
};

/**
 * <CodeView text={raw} filename="core-sw-12_v41_running.cfg" collectedAt={ts} capturedBy="Scheduled"
 *           highlightLines={[{ line: 120, tone: 'critical' }]} fill />
 * Legacy: <CodeView text={…} /> still works. hideToolbar for tiny snippets.
 */
export const CodeView = ({
  text,
  filename,
  collectedAt,
  capturedBy,
  highlightLines,
  fill,
  hideToolbar,
  maxHeight,
  wrap: wrapDefault = false,
  emptyText = 'Empty configuration.',
}) => {
  const lines = useMemo(
    () =>
      String(text ?? '')
        .replace(/\r/g, '')
        .split('\n'),
    [text]
  );
  const [wrap, setWrap] = useState(wrapDefault);
  const [query, setQuery] = useState('');
  const [cur, setCur] = useState(0);
  const [folded, setFolded] = useState(() => new Set());
  const bodyRef = useRef(null);

  // top-level blocks: start line index → end (exclusive)
  const blocks = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l || /^\s/.test(l) || /^[!#]/.test(l)) continue;
      let j = i + 1;
      while (j < lines.length && lines[j] && /^\s/.test(lines[j])) j++;
      if (j - i > 1) map.set(i, j);
    }
    return map;
  }, [lines]);
  const sections = useMemo(
    () =>
      [...blocks.keys()]
        .slice(0, 300)
        .map((i) => ({ i, label: lines[i].trim().slice(0, 60) })),
    [blocks, lines]
  );

  const matches = useMemo(() => {
    if (!query) return [];
    const re = new RegExp(escapeRe(query), 'gi');
    const out = [];
    lines.forEach((l, i) => {
      let k = 0;
      re.lastIndex = 0;
      while (re.exec(l)) {
        out.push({ i, k: k++ });
        if (re.lastIndex === 0) break;
      }
    });
    return out;
  }, [query, lines]);
  useEffect(() => setCur(0), [query]);

  const hl = useMemo(() => {
    const m = new Map();
    (highlightLines || []).forEach((h) =>
      m.set(Number(h.line) - 1, TONE_VAR[h.tone] || TONE_VAR.active)
    );
    return m;
  }, [highlightLines]);

  const scrollToLine = (i) => {
    // unfold the block that hides it
    for (const [s, e] of blocks) {
      if (folded.has(s) && i > s && i < e) {
        setFolded((f) => {
          const n = new Set(f);
          n.delete(s);
          return n;
        });
      }
    }
    setTimeout(() => {
      const el = bodyRef.current?.querySelector(`[data-line="${i}"]`);
      el?.scrollIntoView?.({ block: 'center' });
    }, 0);
  };

  useEffect(() => {
    const first = highlightLines?.[0]?.line;
    if (first) scrollToLine(Number(first) - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightLines, text]);

  const goMatch = (d) => {
    if (!matches.length) return;
    const n = (cur + d + matches.length) % matches.length;
    setCur(n);
    scrollToLine(matches[n].i);
  };

  const bytes = text ? new Blob([text]).size : 0;
  const size = bytes > 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const end = blocks.get(i);
    const isFolded = end && folded.has(i);
    const curM = matches[cur];
    rows.push(
      <div
        key={i}
        data-line={i}
        className={clsx(styles.cRow, hl.has(i) && styles.cHl)}
        style={hl.has(i) ? { '--hl': hl.get(i) } : undefined}
      >
        <span className={styles.cNo}>{i + 1}</span>
        <span
          className={styles.cFold}
          onClick={
            end
              ? () =>
                  setFolded((f) => {
                    const n = new Set(f);
                    if (n.has(i)) n.delete(i);
                    else n.add(i);
                    return n;
                  })
              : undefined
          }
          title={end ? (isFolded ? 'Expand block' : 'Fold block') : undefined}
        >
          {end ? (isFolded ? '▸' : '▾') : ''}
        </span>
        <span className={styles.cText}>
          {renderLine(lines[i], query, curM?.i === i, curM?.k)}
          {isFolded && (
            <span className={styles.muted}>{`  ⋯ ${end - i - 1} lines`}</span>
          )}
        </span>
      </div>
    );
    if (isFolded) i = end - 1;
  }

  return (
    <div
      className={clsx(
        styles.code,
        fill && styles.codeFill,
        wrap && styles.codeWrapOn
      )}
    >
      {!hideToolbar && (
        <div className={styles.codeToolbar}>
          <span className={styles.codeFile} title={filename}>
            {filename || `${lines.length} lines`}
          </span>
          {filename && <span className={styles.codeMeta}>{size}</span>}
          {collectedAt && (
            <span
              className={styles.codeMeta}
              title={formatDateTimeFull(collectedAt)}
            >
              {timeAgo(collectedAt)}
            </span>
          )}
          {capturedBy && <NcmPill>{capturedBy}</NcmPill>}
          {sections.length > 1 && (
            <select
              className={styles.nativeSelect}
              style={{ height: 26, padding: '0 6px', width: 150 }}
              aria-label="Jump to section"
              value=""
              onChange={(e) =>
                e.target.value !== '' && scrollToLine(Number(e.target.value))
              }
            >
              <option value="">Jump to section…</option>
              {sections.map((s) => (
                <option key={s.i} value={s.i}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
          <span className={styles.codeSearch}>
            <input
              className={styles.input}
              placeholder="Search in file"
              aria-label="Search in file"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  goMatch(e.shiftKey ? -1 : 1);
                }
              }}
            />
            {query && (
              <span className={styles.codeMeta}>
                {matches.length ? `${cur + 1}/${matches.length}` : '0'}
              </span>
            )}
            <button
              type="button"
              className={clsx(styles.toolBtn, styles.toolBtnSm)}
              disabled={!matches.length}
              onClick={() => goMatch(-1)}
              aria-label="Previous match"
            >
              ‹
            </button>
            <button
              type="button"
              className={clsx(styles.toolBtn, styles.toolBtnSm)}
              disabled={!matches.length}
              onClick={() => goMatch(1)}
              aria-label="Next match"
            >
              ›
            </button>
          </span>
          <button
            type="button"
            className={clsx(
              styles.toolBtn,
              styles.toolBtnSm,
              wrap && styles.toolBtnActive
            )}
            onClick={() => setWrap((w) => !w)}
            aria-pressed={wrap}
          >
            <Icon icon="lucide:wrap-text" width={13} /> Wrap
          </button>
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnSm)}
            onClick={() => navigator.clipboard?.writeText(text || '')}
            title="Copy"
          >
            <Icon icon="lucide:copy" width={13} /> Copy
          </button>
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnSm)}
            onClick={() => saveText(text || '', filename || 'config.cfg')}
            title="Download"
          >
            <Icon icon="lucide:download" width={13} />
          </button>
        </div>
      )}
      <div
        ref={bodyRef}
        className={clsx(styles.codeBody, !fill && styles.codeBodyCapped)}
        style={maxHeight ? { maxHeight } : undefined}
      >
        {text ? rows : <div className={styles.diffEmpty}>{emptyText}</div>}
      </div>
    </div>
  );
};
