'use client';

import { copyToClipboard } from '@/utils/copyToClipboard';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { saveText } from './ncm-utils';
import styles from './ncm.module.css';

const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/g;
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

/** A configuration with line numbers, folding, search, jump to section, copy and download. */
export const CodeView = ({ text }) => {
  const lines = useMemo(
    () =>
      String(text ?? '')
        .replace(/\r/g, '')
        .split('\n'),
    [text]
  );
  const [wrap, setWrap] = useState(false);
  const [query, setQuery] = useState('');
  const [currentMatch, setCurrentMatch] = useState(0);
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
  useEffect(() => setCurrentMatch(0), [query]);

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

  const goMatch = (d) => {
    if (!matches.length) return;
    const n = (currentMatch + d + matches.length) % matches.length;
    setCurrentMatch(n);
    scrollToLine(matches[n].i);
  };

  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const end = blocks.get(i);
    const isFolded = end && folded.has(i);
    const curM = matches[currentMatch];
    rows.push(
      <div key={i} data-line={i} className={styles.cRow}>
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
    <div className={clsx(styles.code, wrap && styles.codeWrapOn)}>
        <div className={styles.codeToolbar}>
          <span className={styles.codeFile}>{lines.length} lines</span>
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
                {matches.length ? `${currentMatch + 1}/${matches.length}` : '0'}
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
            disabled={!text}
            onClick={async () => {
              if (await copyToClipboard(text)) toast.success('Copied');
              else toast.error('Could not copy');
            }}
            title="Copy"
          >
            <Icon icon="lucide:copy" width={13} /> Copy
          </button>
          <button
            type="button"
            className={clsx(styles.toolBtn, styles.toolBtnSm)}
            onClick={() => saveText(text || '', 'config.cfg')}
            title="Download"
          >
            <Icon icon="lucide:download" width={13} />
          </button>
        </div>
      <div
        ref={bodyRef}
        className={clsx(styles.codeBody, styles.codeBodyCapped)}
      >
        {text ? rows : <div className={styles.diffEmpty}>Empty configuration.</div>}
      </div>
    </div>
  );
};
