'use client';

/**
 * What changes devices, logins, schedules or baselines is for administrators only (the API
 * refuses everybody else). The NCM layout reads the role once; these helpers hide what cannot
 * be used.
 */
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { createContext, useContext } from 'react';

const AdminContext = createContext(null); // null: not known yet

export const AdminProvider = ({ children }) => (
  <AdminContext.Provider value={useIsAdmin()}>{children}</AdminContext.Provider>
);

/** true only for administrators */
export const useNcmAdmin = () => useContext(AdminContext) === true;

/** Shows its children to administrators only */
export const AdminOnly = ({ children }) => (useNcmAdmin() ? children : null);

/** Shows its children (why something is missing) to everybody else */
export const NotAdmin = ({ children }) =>
  useContext(AdminContext) === false ? children : null;
