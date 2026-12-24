'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import { useTrapExplorer } from '@/hooks/trap-explorer';
import { TRAP_SEVERITY } from '@/utils/constants/trap-explorer';
import styles from './styles.module.css';

const CATEGORIES = [
  { id: '', label: 'All Traps', icon: 'mdi:view-list', color: 'var(--color-accent-cyan)' },
  ...Object.entries(TRAP_SEVERITY).map(([id, severity]) => ({ id, ...severity })),
];

export const TrapSidebar = () => {
  const { filters, changeFilters, isSidebarOpen, setIsSidebarOpen } = useTrapExplorer();

  return (
    <aside className={`${styles.sidebar} ${!isSidebarOpen ? styles.sidebarCollapsed : ''}`}>
      <div className={styles.sidebarHeader}>
        <span className={`${styles.sidebarTitle} ${!isSidebarOpen ? styles.hidden : ''}`}>
          Trap Categories
        </span>
        <Button
          variant="ghost"
          size="icon"
          className={styles.collapseBtn}
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          title={isSidebarOpen ? 'Collapse' : 'Expand'}
        >
          <Icon icon={isSidebarOpen ? 'mdi:menu-open' : 'mdi:menu'} width={20} />
        </Button>
      </div>

      <nav className={styles.sidebarNav}>
        <div className={styles.treeRoot}>
          <div className={styles.itemIconWrapper} style={{ width: '20px' }}>
            <Icon icon="mdi:bell-ring" width={18} className={styles.rootIcon} />
          </div>
          <span className={styles.rootLabel}>Trap Management</span>
        </div>

        <div className={styles.treeChildren}>
          {CATEGORIES.map((category) => (
            <div
              key={category.label}
              className={`${styles.navItem} ${
                filters.severity === category.id ? styles.navItemActive : ''
              }`}
              onClick={() => changeFilters({ severity: category.id })}
              title={!isSidebarOpen ? category.label : ''}
            >
              <div className={styles.treeBranch} />
              <div
                className={styles.itemIconWrapper}
                style={{ color: category.color }}
              >
                <Icon icon={category.icon} width={18} />
              </div>
              <span className={styles.navText}>{category.label}</span>
            </div>
          ))}
        </div>
      </nav>
    </aside>
  );
};
