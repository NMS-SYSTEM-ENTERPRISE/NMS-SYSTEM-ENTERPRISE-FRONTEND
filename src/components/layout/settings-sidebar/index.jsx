'use client';
import { NavLink } from '@/components/ui/nav-link';
import { Icon } from '@iconify/react';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { usePermissions } from '@/hooks/usePermissions';
import { NCM_SETTINGS } from '@/screens/ncm/shared/nav';
import styles from './styles.module.css';

// In the order of the menu: a heading and the settings below it
const settingsMenuGroups = [
  {
    label: 'Users & Access',
    items: [
      { icon: 'mdi:account', label: 'My Account', path: '/settings/my-account' },
      {
        icon: 'mdi:account-group',
        label: 'User Settings',
        path: '/settings/user',
        subItems: [
          { label: 'User', path: '/settings/user/users' },
          { label: 'User Profile', path: '/settings/user/user-profiles' },
          { label: 'Group', path: '/settings/user/groups' },
          {
            label: 'Personal Access Token',
            path: '/settings/user/personal-access-token',
          },
          { label: 'Role', path: '/settings/user/roles' },
          { label: 'Password Settings', path: '/settings/user/password-settings' },
          { label: 'LDAP Server Settings', path: '/settings/user/ldap-server' },
          { label: 'Single Sign-On', path: '/settings/user/single-sign-on' },
        ],
      },
    ],
  },
  {
    label: 'System',
    items: [
      // This server's license (clients and projects are managed in the SNR License Portal)
      { icon: 'mdi:key-variant', label: 'License', path: '/settings/license-info' },
      {
        icon: 'mdi:cog',
        label: 'System Settings',
        path: '/settings/system',
        subItems: [
          {
            label: 'Two Factor Authentication',
            path: '/settings/system/two-factor-auth',
          },
          { label: 'Mail Server Settings', path: '/settings/system/mail-server' },
          { label: 'Proxy Server Settings', path: '/settings/system/proxy-server' },
          { label: 'SMS Server Settings', path: '/settings/system/sms-server' },
          { label: 'Rebranding', path: '/settings/system/rebranding' },
          { label: 'Data Retention', path: '/settings/system/data-retention' },
          { label: 'Deployment Settings', path: '/settings/system/deployment' },
          { label: 'MAC Address List', path: '/settings/system/mac-address' },
          { label: 'Storage Profile', path: '/settings/system/storage-profile' },
          { label: 'Backup Profile', path: '/settings/system/backup-profile' },
          { label: 'Recycle Bin', path: '/settings/system/recycle-bin' },
          { label: 'DNS Server Profile', path: '/settings/system/dns-server' },
          { label: 'Rule Based Tags', path: '/settings/system/rule-based-tags' },
        ],
      },
    ],
  },
  {
    label: 'Devices & Monitoring',
    items: [
      {
        icon: 'mdi:radio',
        label: 'Discovery Settings',
        path: '/settings/discovery',
        subItems: [
          { label: 'Credential Profile', path: '/settings/discovery/credential' },
          { label: 'Discovery Profile', path: '/settings/discovery/profile' },
        ],
      },
      {
        icon: 'mdi:monitor',
        label: 'Monitor Settings',
        path: '/settings/monitor',
        subItems: [
          { label: 'Cloud Monitor Settings', path: '/settings/monitor/cloud' },
          { label: 'Agent Monitor Settings', path: '/settings/monitor/agent' },
          { label: 'Service Check Monitor Settings', path: '/settings/monitor/service-check' },
          { label: 'Process Monitor Settings', path: '/settings/monitor/process' },
          { label: 'Service Monitor Settings', path: '/settings/monitor/service' },
          { label: 'File/Directory Settings', path: '/settings/monitor/file-directory' },
          { label: 'SNMP Device Catalog', path: '/settings/monitor/snmp-catalog' },
          { label: 'NetRoute Settings', path: '/settings/monitor/netroute' },
          { label: 'Topology Scanner', path: '/settings/monitor/topology-scanner' },
          { label: 'Monitoring Hour', path: '/settings/monitor/monitoring-hour' },
          { label: 'Custom Monitoring Field', path: '/settings/monitor/custom-field' },
        ],
      },
      {
        icon: 'mdi:file-cog',
        label: 'NCM Settings',
        path: '/settings/ncm',
        subItems: NCM_SETTINGS,
      },
      { icon: 'mdi:target-variant', label: 'Service Level', path: '/settings/service-level' },
      {
        icon: 'mdi:source-merge',
        label: 'Dependency Mapper',
        path: '/settings/dependency',
      },
    ],
  },
  {
    label: 'Logs & Traps',
    items: [
      {
        icon: 'mdi:bell-ring',
        label: 'SNMP Trap',
        path: '/settings/snmp-trap',
        subItems: [
          { label: 'SNMP Trap Profile', path: '/settings/snmp-trap/profile' },
          { label: 'SNMP Trap Forwarder', path: '/settings/snmp-trap/forwarder' },
          { label: 'SNMP Trap Listener', path: '/settings/snmp-trap/listener' },
        ],
      },
      {
        icon: 'mdi:file-document',
        label: 'Log Settings',
        path: '/settings/log',
        subItems: [
          { label: 'General Settings', path: '/settings/log-settings' },
          { label: 'Log Parser Library', path: '/settings/log/parser-library' },
          { label: 'Log Inventory', path: '/settings/log/inventory' },
          { label: 'Collection Profile', path: '/settings/log/collection-profile' },
          { label: 'Log Forwarder', path: '/settings/log/forwarder' },
        ],
      },
    ],
  },
  {
    label: 'Extensions',
    items: [
      {
        icon: 'mdi:puzzle',
        label: 'Plugin Library',
        path: '/settings/plugin',
        subItems: [
          { label: 'Runbook', path: '/settings/plugin/runbook' },
          { label: 'Topology', path: '/settings/plugin/topology' },
        ],
      },
      {
        icon: 'mdi:link-variant',
        label: 'Integration',
        path: '/settings/integration',
      },
    ],
  },
];

const SettingsSidebar = () => {
  const pathname = usePathname();
  const [expandedSections, setExpandedSections] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(true);
  const { modules, isPathAllowed } = useDeploymentMode();
  const { canOpen } = usePermissions();

  const menuGroups = useMemo(() => {
    // Hide settings of modules the license or the role does not include
    const isShown = ({ path }) => isPathAllowed(path) && canOpen(path) !== false;
    const getShownItem = (item) => {
      if (!item.subItems) return isShown(item) ? item : null;
      const subItems = item.subItems.filter(isShown);
      return subItems.length && isShown(item) ? { ...item, subItems } : null;
    };
    return settingsMenuGroups.map((group) => ({ ...group, items: group.items.map(getShownItem).filter(Boolean) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules, canOpen]);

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
