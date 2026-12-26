'use client';

import { SettingsListPage } from '@/components/features/settings/shared/settings-list-page';
import { CreateRoleSidebar } from '@/components/features/settings/user/roles/CreateRoleSidebar';
import { Badge } from '@/components/ui/badge';
import { useSettingsList } from '@/hooks/settings/useSettingsList';
import { createRoleApi, deleteRoleApi, editRoleApi, getRolesApi } from '@/networking/settings/user/roles/role-apis';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { ADMIN_ROLES } from '@/utils/constants/permissions';
import { EMPTY_ROLE, ROLES_COLUMNS, ROLE_TIMELINE_STEPS } from '@/utils/constants/settings/users/roles';

const ROLE_LIST = {
  itemType: 'Role',
  api: { list: getRolesApi, create: createRoleApi, update: editRoleApi, remove: deleteRoleApi },
  emptyForm: EMPTY_ROLE,
  mapRow: (role) => ({
    id: role.id,
    name: role.name,
    description: role.description || '',
    permissions: role.permissions, // null: not limited
    isAdminRole: ADMIN_ROLES.includes(role.name.toUpperCase()),
    userCount: role.user_count,
  }),
  buildPayload: ({ name, description, permissions }) => ({ name, description, permissions }),
};

const LABELS = {
  button: 'Create Role',
  search: 'Search roles...',
  emptyTitle: 'No Roles Found',
  emptyIcon: 'mdi:shield-account-outline',
};

const renderCell = (role, col) => {
  switch (col.key) {
    case 'name':
      return <span className={styles.table_name}>{role.name}</span>;
    case 'userCount':
      return <Badge variant="info">{role.userCount}</Badge>;
    default:
      return role[col.key] || '—';
  }
};

const Roles = () => (
  <SettingsListPage
    list={useSettingsList(ROLE_LIST)}
    columns={ROLES_COLUMNS}
    renderCell={renderCell}
    labels={LABELS}
    help={{ title: 'Role Creation Process', steps: ROLE_TIMELINE_STEPS }}
    renderForm={({ form, ...props }) => <CreateRoleSidebar role={form} {...props} />}
  />
);

export default Roles;
