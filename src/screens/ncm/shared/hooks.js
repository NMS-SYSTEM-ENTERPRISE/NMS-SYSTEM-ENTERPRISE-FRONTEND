'use client';

/**
 * Shared NCM hooks. Read-only: nothing here calls a device-changing endpoint.
 */
import { listNcmDevicesApi } from '@/networking/ncm/ncm-apis';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/* ── Generic loaders ───────────────────────────────────────────────────────── */

/** Polls fn every `interval` ms while `enabled` is true. */
export const usePolling = (fn, interval, enabled) => {
  const callbackRef = useRef(fn);
  useEffect(() => {
    callbackRef.current = fn;
  }, [fn]);
  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => callbackRef.current(), interval);
    return () => clearInterval(id);
  }, [interval, enabled]);
};

/**
 * Loads data with loading/error state; reload(silent) re-runs it.
 * Returns { data, loading, error, reload, updatedAt, refreshing }.
 * `refreshing` is true during a silent reload (keep rows, dim + top progress line).
 */
export const useLoader = (loader, deps = []) => {
  const [state, setState] = useState({
    data: null,
    loading: true,
    error: null,
    updatedAt: null,
    refreshing: false,
  });
  // Only the newest request may write state: when deps change quickly (e.g. switching
  // device), an older, slower response must not overwrite the newer one.
  const requestNumber = useRef(0);
  // A reload kept by a running action must ask for what is selected now, not for the
  // selection of the moment the action started.
  const latestLoader = useRef(loader);
  latestLoader.current = loader;
  const reload = useCallback(
    (silent = false) => {
      const id = ++requestNumber.current;
      setState((s) =>
        silent ? { ...s, refreshing: true } : { ...s, loading: true }
      );
      return latestLoader.current()
        .then(
          (data) =>
            id === requestNumber.current &&
            setState({
              data,
              loading: false,
              error: null,
              updatedAt: Date.now(),
              refreshing: false,
            })
        )
        .catch(
          (error) =>
            id === requestNumber.current &&
            setState((s) => ({
              ...s,
              loading: false,
              refreshing: false,
              error,
            }))
        );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps
  );
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...state, reload };
};

/** Map of device_id -> { name, ip } for labelling job tables. */
export const useDeviceNames = () => {
  const { data } = useLoader(
    () =>
      listNcmDevicesApi({
        page_size: 500,
        fields: 'device_id,device_ip,device_name',
      }),
    []
  );
  return useMemo(() => {
    const map = {};
    (data?.devices || []).forEach((d) => {
      map[d.device_id] = {
        name: d.device_name || d.device_ip,
        ip: d.device_ip,
      };
    });
    return map;
  }, [data]);
};

/* ── Local storage ─────────────────────────────────────────────────────────── */

const readLocalStorage = (key, fallback) => {
  if (typeof window === 'undefined') return fallback;
  try {
    const v = window.localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
};

/** useLocalStorage('ncm.density', 'compact') → [value, setValue]; synced across NCM components. */
export const useLocalStorage = (key, fallback) => {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    setValue(readLocalStorage(key, fallback));
    const on = (e) => {
      if (e.detail?.key === key) setValue(e.detail.value);
    };
    window.addEventListener('ncm-ls', on);
    return () => window.removeEventListener('ncm-ls', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (v) => {
      setValue((prev) => {
        const next = typeof v === 'function' ? v(prev) : v;
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
          setTimeout(() =>
            window.dispatchEvent(
              new window.CustomEvent('ncm-ls', { detail: { key, value: next } })
            )
          );
        } catch {
          /* quota / private mode */
        }
        return next;
      });
    },
    [key]
  );
  return [value, set];
};

/* ── URL state ────────────── */

/**
 * All query params as an object + a patch setter.
 * const [params, setParams] = useUrlParams();
 * setParams({ tab: 'drift', device: null })   // null/'' removes a key; replace by default
 * setParams({ q: 'core' }, { push: true })     // push a history entry (Back returns)
 */
export const useUrlParams = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const params = useMemo(() => {
    const o = {};
    if (searchParams) for (const [k, v] of searchParams.entries()) o[k] = v;
    return o;
  }, [searchParams]);
  const latest = useRef(params);
  latest.current = params;
  const setParams = useCallback(
    (patch, { push = false } = {}) => {
      const next = new URLSearchParams();
      const merged = {
        ...latest.current,
        ...(typeof patch === 'function' ? patch(latest.current) : patch),
      };
      Object.entries(merged).forEach(([k, v]) => {
        if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
        next.set(k, Array.isArray(v) ? v.join(',') : String(v));
      });
      const s = next.toString();
      const url = `${pathname || ''}${s ? `?${s}` : ''}`;
      latest.current = Object.fromEntries(next.entries());
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [router, pathname]
  );
  return [params, setParams];
};

/* ── Layout (width class of the page, set by NcmPage) ──────────────────────── */

export const NcmLayoutContext = createContext({ bp: 'xl' });
export const useNcmLayout = () => useContext(NcmLayoutContext);

/** Width class from the width of the NCM page. */
export const breakpointOf = (w) =>
  w >= 1600 ? 'xl' : w >= 1440 ? 'l' : w >= 1280 ? 'm' : w >= 1024 ? 's' : 'xs';
export const BP_RANK = { xs: 0, s: 1, m: 2, l: 3, xl: 4 };
/** bpAtLeast('m', bp) → true when bp is M or wider. */
export const bpAtLeast = (min, bp) => BP_RANK[bp] >= BP_RANK[min];

/* ── Keyboard ──────────────────────────────────────────────────────────────── */

const isTyping = (e) => {
  const t = e.target;
  if (!t) return false;
  const tag = (t.tagName || '').toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    t.isContentEditable
  );
};

/**
 * Global key bindings while mounted, ignored while typing (except Escape).
 * useHotkeys({ '/': focusSearch, j: next, k: prev, Escape: close }, [deps])
 */
export const useHotkeys = (map, deps = []) => {
  const callbackRef = useRef(map);
  callbackRef.current = map;
  useEffect(() => {
    const on = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const fn = callbackRef.current[e.key];
      if (!fn) return;
      if (e.key !== 'Escape' && isTyping(e)) return;
      fn(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
};
