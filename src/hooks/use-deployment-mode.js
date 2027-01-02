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
let statusCache = null; // { data, at }
let pendingRequest = null;
const listeners = new Set();
const CACHE_TTL_MS = 60_000;
const RETRY_MS = 5_000;

const loadStatus = (force = false) => {
  if (!force && statusCache && Date.now() - statusCache.at < CACHE_TTL_MS) return Promise.resolve(statusCache.data);
  if (!force && pendingRequest) return pendingRequest;
  pendingRequest = licenseInfoApiService
    .getStatus(force)
    .then((data) => {
      statusCache = { data, at: Date.now() };
      listeners.forEach((fn) => fn(data));
      return data;
    })
    .catch(() => statusCache?.data || null)
    .finally(() => {
      pendingRequest = null;
    });
  return pendingRequest;
};

const refreshStatus = () => loadStatus(true); // stable: safe in effect dependency lists

export const useDeploymentMode = () => {
  const [status, setStatus] = useState(statusCache?.data || null);

  useEffect(() => {
    listeners.add(setStatus);
    let retry;
    const load = () =>
      loadStatus().then((data) => {
        if (data) setStatus(data);
        else if (listeners.has(setStatus)) retry = setTimeout(load, RETRY_MS); // the API is still starting
      });
    load();
    return () => {
      listeners.delete(setStatus);
      clearTimeout(retry);
    };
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
