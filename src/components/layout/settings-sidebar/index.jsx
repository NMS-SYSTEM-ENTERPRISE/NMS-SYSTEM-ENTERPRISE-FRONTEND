'use client';
import { NavLink } from '@/components/ui/nav-link';
import { Icon } from '@iconify/react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSettingsMenu } from '@/hooks/settings/useSettingsMenu';
import styles from './styles.module.css';

const SettingsSidebar = () => {
  const pathname = usePathname();
  const [expandedSections, setExpandedSections] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(true);
  const menuGroups = useSettingsMenu();

  const toggleSection = (path) => {
    // If sidebar is collapsed, expanding a section should open the sidebar
    if (isCollapsed) {
      setIsCollapsed(false);
    }
    setExpandedSections((prev) => ({
      ...prev,
      [path]: !prev[path],
    }));
  };

  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed);
  };

  // Auto-expand sections that contain the current path
  useEffect(() => {
    const newExpanded = {};
    menuGroups.flatMap((group) => group.items).forEach((item) => {
      if (item.subItems) {
        const isActive = item.subItems.some((sub) =>
          pathname.startsWith(sub.path)
        );
        if (isActive) {
          newExpanded[item.path] = true;
        }
      }
    });
    setExpandedSections(newExpanded);
  }, [pathname, menuGroups]);

  const filterItems = (items) => {
    if (!searchTerm) return items;
    return items.filter((item) => {
      const matchesSearch = item.label
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      const subItemsMatch = item.subItems?.some((sub) =>
        sub.label.toLowerCase().includes(searchTerm.toLowerCase())
      );
      return matchesSearch || subItemsMatch;
    });
  };

  const shownGroups = menuGroups
    .map((group) => ({ ...group, items: filterItems(group.items) }))
    .filter((group) => group.items.length > 0);

  return (
    <div
      className={`${styles.sidebar} ${isCollapsed ? styles.sidebarCollapsed : ''}`}
    >
      <div className={styles.sidebarHeader}>
        <span
          className={`${styles.headerTitle} ${isCollapsed ? styles.hidden : ''}`}
        >
          Settings
        </span>
        <button className={styles.collapseBtn} onClick={toggleSidebar}>
          <Icon icon={isCollapsed ? 'mdi:menu' : 'mdi:menu-open'} width={20} />
        </button>
      </div>

      <div
        className={`${styles.searchBox} ${isCollapsed ? styles.hidden : ''}`}
      >
        <Icon icon="mdi:magnify" width={18} height={18} />
        <input
          type="text"
          placeholder="Search..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <nav className={styles.menu}>
        {shownGroups.map((group) => (
          <div key={group.label} className={styles.menuGroup}>
            <h3 className={`${styles.groupLabel} ${isCollapsed ? styles.hidden : ''}`}>{group.label}</h3>
            {group.items.map((item) => (
              <div key={item.path} className={styles.menuItem}>
                {item.subItems ? (
                  <>
                    <button
                      className={`${styles.menuButton} ${
                        pathname.startsWith(item.path)
                          ? styles.menuButtonActive
                          : ''
                      }`}
                      onClick={() => toggleSection(item.path)}
                      title={isCollapsed ? item.label : ''}
                    >
                      <div className={styles.menuButtonLeft}>
                        <Icon icon={item.icon} width={20} height={20} />
                        <span className={isCollapsed ? styles.hidden : ''}>
                          {item.label}
                        </span>
                      </div>
                      {!isCollapsed && (
                        <Icon
                          icon={
                            expandedSections[item.path]
                              ? 'mdi:chevron-down'
                              : 'mdi:chevron-right'
                          }
                          width={20}
                          height={20}
                        />
                      )}
                    </button>
                    {/* Only show submenus if extended and expanded */}
                    {!isCollapsed && expandedSections[item.path] && (
                      <div className={styles.subMenu}>
                        {item.subItems.map((subItem) => (
                          <NavLink
                            key={subItem.path}
                            to={subItem.path}
                            className={({ isActive }) =>
                              `${styles.subMenuItem} ${
                                isActive ? styles.subMenuItemActive : ''
                              }`
                            }
                          >
                            <div className={styles.treeBranch} />
                            {subItem.label}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <NavLink
                    to={item.path}
                    className={({ isActive }) =>
                      `${styles.menuButton} ${
                        isActive ? styles.menuButtonActive : ''
                      }`
                    }
                    title={isCollapsed ? item.label : ''}
                  >
                    <div className={styles.menuButtonLeft}>
                      <Icon icon={item.icon} width={20} height={20} />
                      <span className={isCollapsed ? styles.hidden : ''}>
                        {item.label}
                      </span>
                    </div>
                  </NavLink>
                )}
              </div>
            ))}
          </div>
        ))}
      </nav>
    </div>
  );
};

export default SettingsSidebar;
