'use client';

import { ChatbotWidget } from '@/components/features/chatbot/ChatbotWidget';
import { Header } from '@/components/layout/header';
import { LicenseBanner } from '@/components/layout/license-banner';
import { ModuleNotLicensed } from '@/components/layout/module-not-licensed';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import SettingsSidebar from '@/components/layout/settings-sidebar';
import { Sidebar } from '@/components/layout/sidebar';
import { usePathname } from 'next/navigation';

export default function ClientLayout({ children }) {
  const pathname = usePathname();
  const { isPathAllowed } = useDeploymentMode();
  const isSettings = pathname?.startsWith('/settings');
  const isCustomDashboard =
    pathname?.includes('/dashboard/custom') ||
    pathname?.includes('/dashboard-custom');
  const isLogin = pathname === '/' || pathname === '/login';
  const isManual = pathname === '/manual';
  const isDeveloperDocumentation =
    pathname === '/developer-documentation' ||
    pathname?.startsWith('/developer-documentation/');

  if (isLogin || isManual || isDeveloperDocumentation) {
    return (
      <main style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
        {children}
      </main>
    );
  }

  return (
    <div className="standardLayout">
      <Sidebar />
      {isSettings && <SettingsSidebar />}
      <div className="standardMainWrapper">
        {!isCustomDashboard && <Header />}
        <LicenseBanner />
        <main
          className={isCustomDashboard ? 'fullContent' : 'standardContent'}
          style={pathname === '/log-management' ? { overflow: 'hidden' } : {}}
        >
          {isPathAllowed(pathname) ? children : <ModuleNotLicensed pathname={pathname} />}
        </main>
      </div>
      <ChatbotWidget />
    </div>
  );
}
