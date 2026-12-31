import { useMemo } from 'react';
import { isAdminPage } from '@/components/layout/admin-notice';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { usePermissions } from '@/hooks/usePermissions';
import { NCM_SETTINGS } from '@/screens/ncm/shared/nav';

// The one list of the settings: the side menu and the cards of the Settings Overview both show it.
// In the order of the menu: a heading and the settings below it. description and color: for the card
const settingsMenuGroups = [
  {
    label: 'Users & Access',
    items: [
      {
        icon: 'mdi:account',
        label: 'My Account',
        path: '/settings/my-account',
        description: 'Your name, password, signed-in devices and two factor login',
        color: '#00AEEF',
      },
      {
        icon: 'mdi:account-group',
        label: 'User Settings',
        path: '/settings/user',
        description: 'Users, groups, roles, password rules, LDAP and single sign-on',
        color: '#4CAF50',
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
      {
        icon: 'mdi:key-variant',
        label: 'License',
        path: '/settings/license-info',
        description: 'License of this server: modules, limits and expiry date',
        color: '#FFC107',
      },
      {
        icon: 'mdi:cog',
        label: 'System Settings',
        path: '/settings/system',
        description: 'Mail server, two factor login, data retention, backups and rebranding',
        color: '#607D8B',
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
        description: 'Credential profiles and the search for new devices',
        color: '#9C27B0',
        subItems: [
          { label: 'Credential Profile', path: '/settings/discovery/credential' },
          { label: 'Discovery Profile', path: '/settings/discovery/profile' },
        ],
      },
      {
        icon: 'mdi:monitor',
        label: 'Monitor Settings',
        path: '/settings/monitor',
        description: 'Cloud, agent, service, process and file monitoring',
        color: '#3F51B5',
        subItems: [
          { label: 'Cloud Monitor Settings', path: '/settings/monitor/cloud' },
          { label: 'Agent Monitor Settings', path: '/settings/monitor/agent' },
          { label: 'Network Service Check', path: '/settings/monitor/service-check' },
          { label: 'Process Monitor Settings', path: '/settings/monitor/process' },
          { label: 'NMS Server Services', path: '/settings/monitor/service' },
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
        description: 'Device logins, backup schedules, baseline, compliance policies and routing',
        color: '#009688',
        subItems: NCM_SETTINGS,
      },
      {
        icon: 'mdi:target-variant',
        label: 'Service Level',
        path: '/settings/service-level',
        description: 'Set the SLO and SLA targets of all devices, types, groups or single devices',
        color: '#FF9800',
      },
      {
        icon: 'mdi:source-merge',
        label: 'Dependency Mapper',
        path: '/settings/dependency',
        description: 'How devices and services depend on each other',
        color: '#795548',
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
        description: 'SNMP trap profiles, forwarder and listener',
        color: '#FF5722',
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
        description: 'Log parsers, inventory, collection profiles and forwarder',
        color: '#8BC34A',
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
        description: 'Runbook and topology plugins',
        color: '#E91E63',
        subItems: [
          { label: 'Runbook', path: '/settings/plugin/runbook' },
          { label: 'Topology', path: '/settings/plugin/topology' },
        ],
      },
      {
        icon: 'mdi:link-variant',
        label: 'Integration',
        path: '/settings/integration',
        description: 'Send alerts to other systems',
        color: '#7C4DFF',
      },
    ],
  },
];

/** The settings this user can open, in the order of the menu. */
export const useSettingsMenu = () => {
  const { modules, isPathAllowed } = useDeploymentMode();
  const { canOpen, isAdmin } = usePermissions();

  return useMemo(() => {
    // Hide settings of modules the license or the role does not include, and the pages for administrators only
    const isShown = ({ path }) =>
      isPathAllowed(path) && canOpen(path) !== false && !(isAdmin === false && isAdminPage(path));
    const getShownItem = (item) => {
      if (!item.subItems) return isShown(item) ? item : null;
      const subItems = item.subItems.filter(isShown);
      return subItems.length && isShown(item) ? { ...item, subItems } : null;
    };
    return settingsMenuGroups.map((group) => ({ ...group, items: group.items.map(getShownItem).filter(Boolean) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules, canOpen, isAdmin]);
};
