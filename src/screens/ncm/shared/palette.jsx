'use client';

/** Ctrl/Cmd+K: search for a device, page or action. */
import { listNcmDevicesApi } from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNcmAdmin } from './admin';
import { NCM_SETTINGS, NCM_TABS } from './nav';
import { NCM_HREF } from './ncm-utils';
import styles from './ncm.module.css';

const RECENT_KEY = 'ncm.recent';
const readRecent = () => {
  try {
    return JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
};

const ADMIN_ACTIONS = [
  {
    id: 'a-deploy',
    label: 'New Deployment',
    icon: 'lucide:rocket',
    href: NCM_HREF.deploy(),
  },
  {
    id: 'a-restore',
    label: 'New Rollback',
    icon: 'lucide:history',
    href: NCM_HREF.restore(),
  },
];

export const NcmCommandPalette = () => {
  const router = useRouter();
  const isAdmin = useNcmAdmin();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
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
    setQuery('');
    setActive(0);
    setRecent(readRecent());
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setDevices([]);
      return undefined;
    }
    let alive = true;
    const t = setTimeout(() => {
      listNcmDevicesApi({
        search: query.trim(),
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
  }, [query, open]);

  const items = useMemo(() => {
    const s = query.trim().toLowerCase();
    const match = (l) => !s || l.toLowerCase().includes(s);
    const groups = [];
    const recentItems = recent.filter(
      (r) => isAdmin || !ADMIN_ACTIONS.some((a) => a.id === r.id)
    );
    if (!s && recentItems.length)
      groups.push({ label: 'Recent', items: recentItems });
    const deviceItems = devices.slice(0, 5).map((d) => ({
      id: `d-${d.device_id}`,
      label: d.device_name || d.device_ip,
      hint: d.device_ip,
      icon: 'lucide:server',
      href: NCM_HREF.device(d.device_id),
    }));
    if (deviceItems.length) groups.push({ label: 'Devices', items: deviceItems });
    const pages = [...NCM_TABS, ...NCM_SETTINGS]
      .filter((t) => match(t.label))
      .slice(0, 5)
      .map((t) => ({
        id: `p-${t.path}`,
        label: t.label,
        icon: t.icon,
        href: t.path,
      }));
    if (pages.length) groups.push({ label: 'Pages', items: pages });
    const actionItems = (isAdmin ? ADMIN_ACTIONS : [])
      .filter((a) => match(a.label))
      .slice(0, 5);
    if (actionItems.length) groups.push({ label: 'Actions', items: actionItems });
    return groups;
  }, [query, devices, recent, isAdmin]);
  const flatItems = items.flatMap((g) => g.items);

  const choose = (it) => {
    if (!it) return;
    setOpen(false);
    try {
      const recentEntries = [
        {
          id: it.id,
          label: it.label,
          icon: it.icon,
          href: it.href,
          hint: it.hint,
        },
        ...readRecent().filter((r) => r.id !== it.id),
      ]
        .slice(0, 5);
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentEntries));
    } catch {
      /* ignore */
    }
    router.push(it.href);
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
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(flatItems.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(flatItems[active]);
            }
          }}
        />
        <div className={styles.paletteList} role="listbox">
          {!flatItems.length && (
            <div className={styles.paletteEmpty}>
              No devices or pages match &lsquo;{query}&rsquo;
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
