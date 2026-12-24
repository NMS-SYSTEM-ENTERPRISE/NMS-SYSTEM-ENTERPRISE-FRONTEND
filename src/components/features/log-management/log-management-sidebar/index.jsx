'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { useLogManagement } from '@/hooks/log-management';

export const LogManagementSidebar = () => {
  const { isSidebarOpen, setIsSidebarOpen, activeView, setActiveView, summary } = useLogManagement();
  const system = summary?.system_logs || 0;
  const network = summary?.network_logs || 0;

  const views = [
    { id: 'all', name: 'All Logs', icon: 'mdi:database-search', iconClass: sharedStyles.navIconCyan, count: system + network },
    { id: 'system', name: 'System Logs', icon: 'mdi:server', iconClass: sharedStyles.navIconViolet, count: system },
    { id: 'network', name: 'Network Logs', icon: 'mdi:router-network', iconClass: sharedStyles.navIconGreen, count: network },
  ];

  return (
    <aside className={clsx(sharedStyles.leftSidebar, !isSidebarOpen && sharedStyles.sidebarCollapsed)}>
      <div className={sharedStyles.sidebarHeader}>
        {isSidebarOpen && <span className={sharedStyles.sidebarTitle}>Log Sources</span>}
        <Button
          variant="ghost"
          size="icon"
          className={sharedStyles.collapseBtn}
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          title={isSidebarOpen ? 'Close menu' : 'Open menu'}
        >
          <Icon icon={isSidebarOpen ? 'mdi:menu-open' : 'mdi:menu'} width={20} />
        </Button>
      </div>

      <nav className={sharedStyles.sidebarNav}>
        <div className={sharedStyles.treeRoot}>
          <Icon icon="mdi:database" className={sharedStyles.rootIcon} width={18} />
          {isSidebarOpen && <span>Inventory</span>}
        </div>

        <div className={sharedStyles.treeChildren}>
          {views.map(({ id, name, icon, iconClass, count }) => (
            <button
              key={id}
              type="button"
              className={clsx(
                sharedStyles.navItem,
                sharedStyles.navItemBtn,
                activeView === id && sharedStyles.navItemActive
              )}
              onClick={() => setActiveView(id)}
              title={isSidebarOpen ? undefined : `${name} (${count})`}
            >
              <div className={sharedStyles.treeBranch} />
              <div className={clsx(sharedStyles.itemIconWrapper, activeView !== id && iconClass)}>
                <Icon icon={icon} width={18} />
              </div>
              <span className={sharedStyles.navText}>{name}</span>
              <span className={sharedStyles.navCount}>{count}</span>
            </button>
          ))}
        </div>
      </nav>
    </aside>
  );
};
