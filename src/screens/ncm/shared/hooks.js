'use client';

/**
 * Shared NCM hooks. Read-only: nothing here calls a device-changing endpoint.
 */
import {
  getBackupSummaryApi,
  listComplianceResultsApi,
  listDeploymentsApi,
  listNcmDevicesApi,
  listRollbacksApi,
} from '@/networking/ncm/ncm-apis';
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
import {
  NCM_STALE_HOURS,
  backupHealth,
  isJobTerminal,
  platformMismatch,
  staleness,
} from './ncm-utils';

/* ── Generic loaders ───────────────────────────────────────────────────────── */

/** Polls fn every `interval` ms while `enabled` is true. */
export const usePolling = (fn, interval, enabled) => {
  const saved = useRef(fn);
  useEffect(() => {
    saved.current = fn;
  }, [fn]);
  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => saved.current(), interval);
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
  const seq = useRef(0);
  const reload = useCallback(
    (silent = false) => {
      const id = ++seq.current;
      setState((s) =>
        silent ? { ...s, refreshing: true } : { ...s, loading: true }
      );
      return loader()
        .then(
          (data) =>
            id === seq.current &&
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
            id === seq.current &&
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

const readLS = (key, fallback) => {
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
    setValue(readLS(key, fallback));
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

/* ── URL state (§3.4: every filter round-trips through the URL) ────────────── */

/**
 * All query params as an object + a patch setter.
 * const [params, setParams] = useUrlParams();
 * setParams({ tab: 'drift', device: null })   // null/'' removes a key; replace by default
 * setParams({ q: 'core' }, { push: true })     // push a history entry (Back returns)
 */
export const useUrlParams = () => {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const params = useMemo(() => {
    const o = {};
    if (sp) for (const [k, v] of sp.entries()) o[k] = v;
    return o;
  }, [sp]);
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

/**
 * One URL param as state.
 * const [tab, setTab] = useUrlState('tab', 'overview');
 * const [status, setStatus] = useUrlState('status', [], { multi: true }); // "a,b" ↔ ['a','b']
 * Setting the default value removes the param from the URL.
 */
export const useUrlState = (
  key,
  defaultValue = '',
  { multi = false, push = false } = {}
) => {
  const [params, setParams] = useUrlParams();
  const raw = params[key];
  const value = useMemo(() => {
    if (raw == null || raw === '') return defaultValue;
    return multi ? raw.split(',').filter(Boolean) : raw;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, multi]);
  const set = useCallback(
    (v) => {
      const next = typeof v === 'function' ? v(value) : v;
      const isDefault = multi
        ? !next?.length
        : next === defaultValue || next == null;
      setParams({ [key]: isDefault ? null : next }, { push });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, value, setParams, push, multi]
  );
  return [value, set];
};

/* ── Layout context (breakpoint + density, set by NcmPage) ─────────────────── */

export const NcmLayoutContext = createContext({
  bp: 'xl',
  width: 1600,
  density: 'compact',
  setDensity: () => {},
});
/** { bp: 'xl'|'l'|'m'|'s'|'xs', width, density, setDensity } of the enclosing NcmPage. */
export const useNcmLayout = () => useContext(NcmLayoutContext);

/** §2.10 breakpoints from the NCM shell width. */
export const breakpointOf = (w) =>
  w >= 1600 ? 'xl' : w >= 1440 ? 'l' : w >= 1280 ? 'm' : w >= 1024 ? 's' : 'xs';
export const BP_RANK = { xs: 0, s: 1, m: 2, l: 3, xl: 4 };
/** bpAtLeast('m', bp) → true when bp is M or wider. */
export const bpAtLeast = (min, bp) => BP_RANK[bp] >= BP_RANK[min];

/* ── Device lock (S6) ──────────────────────────────────────────────────────── */

const fetchAllPages = async (fn, params, cap = 2000) => {
  const out = [];
  let page = 1;
  for (;;) {
    const res = await fn({ ...params, page, page_size: 500 });
    const items = res?.items || [];
    out.push(...items);
    const pages = res?.total_pages || 1;
    if (page >= pages || !items.length || out.length >= cap) break;
    page += 1;
  }
  return out;
};

const ACTIVE_JOB_STATUSES =
  'PENDING,VALIDATING,PRE_BACKUP,LOCKING,APPLYING,VERIFYING,POST_DEPLOYMENT,POST_ROLLBACK,RUNNING';

/**
 * Non-terminal deployments / restores → { [deviceId]: { type: 'deployment'|'restore', id, status } }.
 * useJobLocks({ poll: 15000 }) → { locks, loading, reload }
 */
export const useJobLocks = ({ poll = 0, enabled = true } = {}) => {
  const { data, loading, reload } = useLoader(async () => {
    if (!enabled) return {};
    const [deps, rbs] = await Promise.all([
      fetchAllPages(listDeploymentsApi, {}, 500).catch(() => []),
      fetchAllPages(listRollbacksApi, {}, 500).catch(() => []),
    ]);
    const locks = {};
    const add = (type) => (j) => {
      if (isJobTerminal(j.status)) return;
      const id = j.device_id;
      if (id == null || locks[id]) return;
      locks[id] = { type, id: j.job_id ?? j.id, status: j.status };
    };
    deps.forEach(add('deployment'));
    rbs.forEach(add('restore'));
    return locks;
  }, [enabled]);
  usePolling(() => reload(true), poll || 60000, !!poll && enabled);
  return { locks: data || {}, loading, reload };
};
export { ACTIVE_JOB_STATUSES };

/** Lock tooltip text: "🔒 Deployment #881 running". */
export const lockText = (lock) =>
  lock
    ? `🔒 ${lock.type === 'restore' ? 'Restore' : 'Deployment'} #${lock.id} running`
    : '';

/* ── One source of truth per device (§2.19 useDeviceStates) ────────────────── */

/**
 * Joins GET /devices + /backups/summary + /compliance/results?latest_only (+ job locks).
 * useDeviceStates({ deviceIds?, staleHours?, includeCompliance = true, includeLocks = true })
 * → { list, byId, loading, error, reload, updatedAt, refreshing, counts }
 * Each item:
 *   { id, name, ip, vendor, device_type, device_group, platform, ncm_status, device (raw row),
 *     backup: { health: ok|stale|failed|never|unmanaged, at, label, stale },
 *     drift: { status: IN_SYNC|DRIFT|NO_BASELINE|NO_BACKUP, added, removed, latest, baseline },
 *     compliance: { status: failing|passing|errors|not_evaluated, failing, errors, passing, worstSeverity },
 *     lock: { type, id, status } | null, platformMismatch: bool, attention: bool }
 */
export const useDeviceStates = ({
  deviceIds,
  staleHours = NCM_STALE_HOURS,
  includeCompliance = true,
  includeLocks = true,
} = {}) => {
  const key = deviceIds ? [...deviceIds].sort().join(',') : '';
  const loaded = useLoader(async () => {
    const wanted = deviceIds ? new Set(deviceIds.map(Number)) : null;
    const [devices, summary, results] = await Promise.all([
      (async () => {
        const out = [];
        let page = 1;
        for (;;) {
          const res = await listNcmDevicesApi({ page, page_size: 500 });
          const items = res?.devices || [];
          out.push(...items);
          const pages = res?.pagination?.total_pages || 1;
          if (page >= pages || !items.length) break;
          page += 1;
        }
        return out;
      })(),
      getBackupSummaryApi().catch(() => null),
      includeCompliance
        ? fetchAllPages(
            listComplianceResultsApi,
            { latest_only: true },
            20000
          ).catch(() => null)
        : Promise.resolve(null),
    ]);
    return { devices, summary, results, wanted };
  }, [key, includeCompliance]);
  const { locks } = useJobLocks({ enabled: includeLocks });

  const derived = useMemo(() => {
    const d = loaded.data;
    if (!d) return { list: [], byId: {}, counts: {} };
    const sum = {};
    (d.summary?.devices || []).forEach((s) => {
      sum[s.device_id] = s;
    });
    const comp = {};
    (d.results || []).forEach((r) => {
      const c = (comp[r.device_id] ||= {
        failing: 0,
        errors: 0,
        passing: 0,
        worstSeverity: null,
      });
      if (r.status === 'NON_COMPLIANT') {
        c.failing += 1;
        const order = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
        if (
          !c.worstSeverity ||
          order.indexOf(r.severity) < order.indexOf(c.worstSeverity)
        )
          c.worstSeverity = r.severity;
      } else if (r.status === 'ERROR') c.errors += 1;
      else if (r.status === 'COMPLIANT') c.passing += 1;
    });
    const list = [];
    const byId = {};
    const counts = {
      total: 0,
      managed: 0,
      loginFailed: 0,
      backupFailed: 0,
      notManaged: 0,
      stale: 0,
      never: 0,
      drift: 0,
      noBaseline: 0,
      failing: 0,
      attention: 0,
      locked: 0,
    };
    d.devices.forEach((dev) => {
      if (d.wanted && !d.wanted.has(Number(dev.device_id))) return;
      const s = sum[dev.device_id];
      const lastAt = s?.last_backup_at || dev.last_backup_at;
      const health = backupHealth(
        { ncm_status: dev.ncm_status, last_backup_at: lastAt },
        staleHours
      );
      const st = staleness(lastAt, staleHours);
      const ds = s?.drift?.status;
      const drift = {
        status: !s?.latest
          ? 'NO_BACKUP'
          : ds === 'DRIFT'
            ? 'DRIFT'
            : ds === 'IN_SYNC'
              ? 'IN_SYNC'
              : 'NO_BASELINE',
        added: s?.drift?.lines_added || 0,
        removed: s?.drift?.lines_removed || 0,
        latest: s?.latest || null,
        baseline: s?.baseline || null,
        versionCount: s?.version_count || 0,
      };
      const c = comp[dev.device_id];
      const compliance = !c
        ? {
            status: 'not_evaluated',
            failing: 0,
            errors: 0,
            passing: 0,
            worstSeverity: null,
          }
        : {
            ...c,
            status: c.failing ? 'failing' : c.errors ? 'errors' : 'passing',
          };
      const lock = locks[dev.device_id] || null;
      const attention =
        dev.ncm_status === 'ERROR' ||
        dev.ncm_status === 'BACKUP_FAILED' ||
        (dev.ncm_status === 'ACTIVE' &&
          (health === 'stale' || health === 'never')) ||
        drift.status === 'DRIFT' ||
        compliance.status === 'failing';
      const item = {
        id: dev.device_id,
        name: dev.device_name || dev.device_ip,
        ip: dev.device_ip,
        vendor: dev.vendor,
        device_type: dev.device_type,
        device_group: dev.device_group,
        platform: dev.platform,
        ncm_status: dev.ncm_status,
        credential_profile_id: dev.credential_profile_id,
        device: dev,
        backup: {
          health,
          at: lastAt || null,
          label: st.label,
          stale: st.stale,
        },
        drift,
        compliance,
        lock,
        platformMismatch: platformMismatch(dev),
        attention,
      };
      list.push(item);
      byId[item.id] = item;
      counts.total += 1;
      if (dev.ncm_status === 'ACTIVE') counts.managed += 1;
      if (dev.ncm_status === 'ERROR') counts.loginFailed += 1;
      if (dev.ncm_status === 'BACKUP_FAILED') counts.backupFailed += 1;
      if (dev.ncm_status === 'NOT_CONFIGURED') counts.notManaged += 1;
      if (health === 'stale') counts.stale += 1;
      if (health === 'never' && dev.ncm_status !== 'NOT_CONFIGURED')
        counts.never += 1;
      if (drift.status === 'DRIFT') counts.drift += 1;
      if (drift.status === 'NO_BASELINE') counts.noBaseline += 1;
      if (compliance.status === 'failing') counts.failing += 1;
      if (attention) counts.attention += 1;
      if (lock) counts.locked += 1;
    });
    return { list, byId, counts };
  }, [loaded.data, locks, staleHours]);

  return {
    ...derived,
    loading: loaded.loading,
    error: loaded.error,
    reload: loaded.reload,
    updatedAt: loaded.updatedAt,
    refreshing: loaded.refreshing,
  };
};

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
  const saved = useRef(map);
  saved.current = map;
  useEffect(() => {
    const on = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const fn = saved.current[e.key];
      if (!fn) return;
      if (e.key !== 'Escape' && isTyping(e)) return;
      fn(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
};

/** Re-render every `ms` (keeps "Updated 12 s ago" fresh). */
export const useTick = (ms = 15000) => {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
};
