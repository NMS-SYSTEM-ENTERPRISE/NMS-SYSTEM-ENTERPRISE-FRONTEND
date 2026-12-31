'use client';

import { useAuthContext } from '@/hooks/useauth';
import { isOpenPage } from '@/services/axios';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export const AuthGuard = ({ children }) => {
  const { isInitialized, isLoggedIn } = useAuthContext();
  const router = useRouter();
  const isOpen = isOpenPage(usePathname());

  useEffect(() => {
    if (isInitialized && !isLoggedIn && !isOpen) {
      router.replace('/');
    }
  }, [isInitialized, isLoggedIn, isOpen, router]);

  // Nothing while it is not known yet, and no flash of the page before the redirect
  if (!isOpen && !(isInitialized && isLoggedIn)) {
    return null;
  }

  return <>{children}</>;
};
