'use client';

import { AdminNotice, isAdminArea } from '@/components/layout/admin-notice';
import { Header } from '@/components/layout/header';
import { LicenseBanner } from '@/components/layout/license-banner';
import { ModuleNotLicensed } from '@/components/layout/module-not-licensed';
import { useAuthContext } from '@/hooks/useauth';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import SettingsSidebar from '@/components/layout/settings-sidebar';
import { Sidebar } from '@/components/layout/sidebar';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ClientLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isPathAllowed, status, refresh } = useDeploymentMode();
  const { userData } = useAuthContext();
  const isSetup = pathname === '/setup';
  // A client server without a usable license (first run, expired or wrong key) opens the setup wizard
  const setupRequired = status?.deployment_mode === 'client' && status?.active === false;
  useEffect(() => {
    if (!setupRequired || isSetup) return undefined;
    // Confirm with a fresh status first: right after activation the cached one is out of date
    let cancelled = false;
    refresh().then((d) => {
      if (!cancelled && d?.deployment_mode === 'client' && d?.active === false) router.replace('/setup');
    });
    return () => {
      cancelled = true;
    };
  }, [setupRequired, isSetup, router, refresh]);
  const isSettings = pathname?.startsWith('/settings');
  const isCustomDashboard =
    pathname?.includes('/dashboard/custom') ||
    pathname?.includes('/dashboard-custom');
  const isLogin = pathname === '/' || pathname === '/login';
  const isManual = pathname === '/manual';
  const isDeveloperDocumentation =
    pathname === '/developer-documentation' ||
    pathname?.startsWith('/developer-documentation/');

  if (isSetup || (setupRequired && !isManual && !isDeveloperDocumentation)) {
    return <main style={{ width: '100vw', minHeight: '100vh' }}>{isSetup ? children : null}</main>;
  }

  if (isLogin || isManual || isDeveloperDocumentation) {
    return (
      <main style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
        {children}
      </main>
    );
  }

  const page = isAdminArea(pathname) ? <AdminNotice pathname={pathname}>{children}</AdminNotice> : children;

  return (
    <div className="standardLayout">
      <Sidebar />
      {isSettings && <SettingsSidebar />}
      <div className="standardMainWrapper">
        {!isCustomDashboard && <Header />}
        {/* The key writes its dates again when the user chooses another format */}
        <LicenseBanner key={userData?.date_format} />
        <main
          className={isCustomDashboard ? 'fullContent' : 'standardContent'}
          style={pathname === '/log-management' ? { overflow: 'hidden' } : {}}
        >
          {isPathAllowed(pathname) ? page : <ModuleNotLicensed pathname={pathname} />}
        </main>
      </div>
    </div>
  );
}
