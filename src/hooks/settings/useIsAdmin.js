import { useEffect, useState } from 'react';
import { getMyAccountApi } from '@/networking/settings/user/users/my-account-apis';

const ADMIN_ROLES = ['ADMIN', 'ADMINISTRATOR', 'SUPERADMIN']; // as in the API, which checks every change

/** null while it is not known yet */
export const useIsAdmin = () => {
  const [isAdmin, setIsAdmin] = useState(null);

  useEffect(() => {
    getMyAccountApi()
      .then(({ data }) => setIsAdmin(ADMIN_ROLES.includes(data.role?.name?.toUpperCase())))
      .catch(() => setIsAdmin(false));
  }, []);

  return isAdmin;
};
