import { useMemo, useSyncExternalStore } from 'react';
import { getMyAccountApi } from '@/networking/settings/user/users/my-account-apis';
import { ADMIN_ROLES, getModuleForPath, PERMISSION_MODULES } from '@/utils/constants/permissions';

const MAX_AGE_MS = 60_000;

// The role of the signed-in user, shared by the menus, the pages and the buttons: { token, loadedAt, role, permissions }
let access = null;
let requestedToken = null;
const listeners = new Set();

const getToken = () => localStorage.getItem('accessToken');

/** Called for every page that opens: asks the API again after another sign-in and when a minute has passed. */
export const loadPermissions = () => {
  const token = getToken();
  const isFresh = access?.token === token && Date.now() - access.loadedAt < MAX_AGE_MS;
  if (!token || isFresh || requestedToken === token) return;
  requestedToken = token;
  getMyAccountApi()
    .then(({ data }) => ({ role: data.role?.name, permissions: data.permissions ?? null }))
    // Not known: the menus stay as they were, and the API still refuses what is not allowed
    .catch(() => (access?.token === token ? access : { role: null, permissions: null }))
    .then(({ role, permissions }) => {
      requestedToken = null;
      access = { token, loadedAt: Date.now(), role, permissions };
      listeners.forEach((listener) => listener());
    });
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * What the signed-in user may do. Everything is null while it is not known yet.
 *   isAdmin
 *   hasRole             - false: an administrator has not given one yet, no module can be opened
 *   can(module, level)  - e.g. can('alerts', 'write'), see utils/constants/permissions.js
 *   canOpen(path)       - may read this screen
 *   firstPath           - the first screen of the menu the user can open
 */
export const usePermissions = () => {
  const current = useSyncExternalStore(
    subscribe,
    () => (access?.token === getToken() ? access : null),
    () => null
  );

  return useMemo(() => {
    const can = (key, level = 'read') =>
      current && (!current.permissions || !!current.permissions[key]?.includes(level));
    return {
      isAdmin: current && ADMIN_ROLES.includes(current.role?.toUpperCase()),
      hasRole: current && !!current.role,
      can,
      canOpen: (path) => {
        const owner = getModuleForPath(path);
        return owner ? can(owner.key) : true;
      },
      firstPath: PERMISSION_MODULES.find(({ key, paths }) => can(key) && !paths[0].startsWith('/settings'))?.paths[0] || '/settings',
    };
  }, [current]);
};
