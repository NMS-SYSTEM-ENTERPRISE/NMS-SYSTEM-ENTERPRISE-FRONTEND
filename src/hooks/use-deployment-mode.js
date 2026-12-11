'use client';

import { useEffect, useState } from 'react';
import { licenseInfoApiService } from '@/services/license-info-api';
import { moduleForPath } from '@/utils/constants/license-modules';

/**
 * Deployment of the API this UI talks to, from the public GET /license/status.
 *   isClient  — customer server: licensed (setup wizard, limits, licensed modules only)
 *   isCentral — SNR's own server: not licensed, everything enabled
 *   Clients, projects and licenses are managed in the SNR License Portal, not here.
 * One request per page load, shared by every component; refresh() reloads it.
 */
let cache = null; // { data, at }
let inflight = null;
const listeners = new Set();
const TTL_MS = 60_000;

const load = (force = false) => {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.data);
  if (!force && inflight) return inflight;
  inflight = licenseInfoApiService
    .getStatus(force)
    .then((data) => {
      cache = { data, at: Date.now() };
      listeners.forEach((fn) => fn(data));
      return data;
    })
    .catch(() => cache?.data || null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
};

const refreshStatus = () => load(true); // stable: safe in effect dependency lists

export const useDeploymentMode = () => {
  const [status, setStatus] = useState(cache?.data || null);

  useEffect(() => {
    listeners.add(setStatus);
    load().then((d) => d && setStatus(d));
    return () => listeners.delete(setStatus);
  }, []);

  const mode = status?.deployment_mode || null;
  const isClient = mode === 'client';
  const licenseActive = status ? status.active !== false : true;
  // Module filtering applies only on client servers with an active license that lists its modules.
  // (An invalid license blocks everything anyway; the banner explains why.)
  const modules = isClient && licenseActive && status?.modules ? status.modules : null;

  const isModuleEnabled = (key) => !modules || !key || modules[key] !== false;
  const isPathAllowed = (path) => isModuleEnabled(moduleForPath(path));

  return {
    status,
    loading: !status,
    mode,
    isClient,
    isCentral: mode === 'central',
    licenseActive,
    modules,
    isModuleEnabled,
    isPathAllowed,
    refresh: refreshStatus,
  };
};
