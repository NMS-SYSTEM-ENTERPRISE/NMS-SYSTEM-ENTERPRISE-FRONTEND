'use client';

/**
 * Ctrl/Cmd+K command palette (spec §2.17). Mounted by NcmPage.
 * Groups: Devices (GET /devices?search=) → device page; Pages (nav); Actions registered by the
 * current screen via `paletteActions` on NcmPage — each must open its normal confirm/wizard (S10),
 * never run directly. Recent items (5) in localStorage.
 */
import { listNcmDevicesApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NCM_TABS } from './nav';
import { NCM_HREF } from './ncm-utils';
import styles from './ncm.module.css';

const RECENT_KEY = 'ncm.palette.recent';
const readRecent = () => {
  try {
    return JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
};

const GLOBAL_ACTIONS = [
  {
    id: 'a-deploy',
    label: 'New Deployment',
    icon: 'lucide:rocket',
    href: NCM_HREF.deploy(),
  },
  {
    id: 'a-restore',
    label: 'New Restore',
    icon: 'lucide:history',
    href: NCM_HREF.restore(),
  },
];

/**
 * <NcmCommandPalette actions={[{ id, label, icon, onSelect | href, hint }]} />
 * Rendered by NcmPage; screens pass `paletteActions` there.
 */
export const NcmCommandPalette = ({ actions = [] }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [devices, setDevices] = useState([]);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    const on = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => {
    if (!open) return;
    setQ('');
    setActive(0);
    setRecent(readRecent());
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);
  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setDevices([]);
      return undefined;
    }
    let alive = true;
    const t = setTimeout(() => {
      listNcmDevicesApi({
        search: q.trim(),
        page_size: 10,
        fields: 'device_id,device_name,device_ip,ncm_status',
      })
        .then((r) => alive && setDevices(r?.devices || []))
        .catch(() => alive && setDevices([]));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, open]);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    const match = (l) => !s || l.toLowerCase().includes(s);
    const groups = [];
    if (!s && recent.length) groups.push({ label: 'Recent', items: recent });
    const devs = devices.slice(0, 5).map((d) => ({
      id: `d-${d.device_id}`,
      label: d.device_name || d.device_ip,
      hint: d.device_ip,
      icon: 'lucide:server',
      href: NCM_HREF.device(d.device_id),
    }));
    if (devs.length) groups.push({ label: 'Devices', items: devs });
    const pages = NCM_TABS.filter((t) => match(t.label))
      .slice(0, 5)
      .map((t) => ({
        id: `p-${t.path}`,
        label: t.label,
        icon: t.icon,
        href: t.path,
      }));
    if (pages.length) groups.push({ label: 'Pages', items: pages });
    const acts = [...actions, ...GLOBAL_ACTIONS]
      .filter((a) => match(a.label))
      .slice(0, 5);
    if (acts.length) groups.push({ label: 'Actions', items: acts });
    return groups;
  }, [q, devices, actions, recent]);
  const flat = items.flatMap((g) => g.items);

  const choose = (it) => {
    if (!it) return;
    setOpen(false);
    try {
      const rec = [
        {
          id: it.id,
          label: it.label,
          icon: it.icon,
          href: it.href,
          hint: it.hint,
        },
        ...readRecent().filter((r) => r.id !== it.id),
      ]
        .filter((r) => r.href)
        .slice(0, 5);
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(rec));
    } catch {
      /* ignore */
    }
    if (it.onSelect) it.onSelect();
    else if (it.href) router.push(it.href);
  };

  if (!open) return null;
  let n = -1;
  return (
    <div className={styles.paletteScrim} onMouseDown={() => setOpen(false)}>
      <div
        className={styles.palette}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          className={styles.paletteInput}
          placeholder="Search devices, pages and actions…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(flat.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(flat[active]);
            }
          }}
        />
        <div className={styles.paletteList} role="listbox">
          {!flat.length && (
            <div className={styles.paletteEmpty}>
              No devices or pages match &lsquo;{q}&rsquo;
            </div>
          )}
          {items.map((g) => (
            <div key={g.label}>
              <div className={styles.paletteGroup}>{g.label}</div>
              {g.items.map((it) => {
                n += 1;
                const idx = n;
                return (
                  <div
                    key={`${g.label}-${it.id}`}
                    role="option"
                    aria-selected={idx === active}
                    className={clsx(
                      styles.paletteItem,
                      idx === active && styles.paletteItemActive
                    )}
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => choose(it)}
                  >
                    {it.icon && <Icon icon={it.icon} width={15} />}
                    <span>{it.label}</span>
                    {it.hint && (
                      <span className={styles.paletteHint}>{it.hint}</span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
