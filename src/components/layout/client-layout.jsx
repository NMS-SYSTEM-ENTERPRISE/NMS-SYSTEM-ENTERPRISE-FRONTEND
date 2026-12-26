'use client';

import { AdminNotice, isAdminArea } from '@/components/layout/admin-notice';
import { Header } from '@/components/layout/header';
import { LicenseBanner } from '@/components/layout/license-banner';
import { LockedPage } from '@/components/layout/locked-page';
import { ModuleNotLicensed } from '@/components/layout/module-not-licensed';
import { useAuthContext } from '@/hooks/useauth';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { loadPermissions, usePermissions } from '@/hooks/usePermissions';
import SettingsSidebar from '@/components/layout/settings-sidebar';
import { Sidebar } from '@/components/layout/sidebar';
import { getModuleForPath } from '@/utils/constants/permissions';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ClientLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isPathAllowed, status, refresh } = useDeploymentMode();
  const { userData } = useAuthContext();
  const { canOpen, firstPath, hasRole } = usePermissions();
  const isAllowed = canOpen(pathname); // null: not known yet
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
  useEffect(loadPermissions, [pathname]);
  // Signing in opens the Control Center: a role without it starts on its first screen
  useEffect(() => {
    if (isAllowed === false && hasRole && pathname === '/dashboard') router.replace(firstPath);
  }, [isAllowed, hasRole, pathname, firstPath, router]);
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

  const renderPage = () => {
    if (!isPathAllowed(pathname)) return <ModuleNotLicensed pathname={pathname} />;
    if (isAllowed === false && !hasRole) {
      return (
        <LockedPage
          title="Your account has no role yet"
          text="Ask your administrator to give you a role in Settings > User Settings > Users. Then refresh this page."
        />
      );
    }
    if (isAllowed === false) {
      return (
        <LockedPage
          title={`Your role cannot open ${getModuleForPath(pathname).label}`}
          text="Ask your administrator to add it to your role in Settings > User Settings > Role."
        />
      );
    }
    if (!isAllowed) return null;
    return isAdminArea(pathname) ? <AdminNotice pathname={pathname}>{children}</AdminNotice> : children;
  };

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
          {renderPage()}
        </main>
      </div>
    </div>
  );
}
