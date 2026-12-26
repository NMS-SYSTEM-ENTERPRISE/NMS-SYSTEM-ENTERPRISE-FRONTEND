import { usePermissions } from '@/hooks/usePermissions';

/** null while it is not known yet */
export const useIsAdmin = () => usePermissions().isAdmin;
