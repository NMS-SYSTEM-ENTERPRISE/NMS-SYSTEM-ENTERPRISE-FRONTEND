'use client';

import { SettingsListPage } from '@/components/features/settings/shared/settings-list-page';
import { CreateLdapSidebar } from '@/components/features/settings/user/ldap-server/create-ldap-sidebar';
import { Badge } from '@/components/ui/badge';
import { useSettingsList } from '@/hooks/settings/useSettingsList';
import { createLdapApi, deleteLdapApi, getLdapServersApi, updateLdapApi } from '@/networking/settings/user/ldap-server/ldap-apis';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { EMPTY_LDAP_SERVER, LDAP_COLUMNS } from '@/utils/constants/settings/users/ldap-server';

const LDAP_LIST = {
  itemType: 'LDAP Server',
  api: {
    list: getLdapServersApi,
    create: createLdapApi,
    update: ({ id, ...payload }) => updateLdapApi(id, payload),
    remove: deleteLdapApi,
  },
  emptyForm: EMPTY_LDAP_SERVER,
  // The API never sends the password back
  mapRow: (server) => ({
    ...server,
    secondary_host: server.secondary_host || '',
    ldap_groups: server.ldap_groups || '',
    password: '',
  }),
  buildPayload: (form) => ({ ...form, port: Number(form.port) }),
};

const LABELS = {
  button: 'Add LDAP Server',
  search: 'Search LDAP servers...',
  emptyTitle: 'No LDAP Servers',
  emptyIcon: 'mdi:server-network',
};

const renderCell = (server, col) => {
  switch (col.key) {
    case 'primary_host':
      return <span className={styles.table_name}>{server.primary_host}</span>;
    case 'ldap_groups':
      return <span className={styles.destinationBadge}>{server.ldap_groups || 'All users'}</span>;
    case 'ldap_auth':
      return <Badge variant={server.ldap_auth ? 'success' : 'warning'}>{server.ldap_auth ? 'On' : 'Off'}</Badge>;
    default:
      return server[col.key];
  }
};

const LdapServer = () => (
  <SettingsListPage
    list={useSettingsList(LDAP_LIST)}
    columns={LDAP_COLUMNS}
    renderCell={renderCell}
    labels={LABELS}
    nameKey="primary_host"
    renderForm={({ form, ...props }) => <CreateLdapSidebar server={form} {...props} />}
  />
);

export default LdapServer;
