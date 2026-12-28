'use client';

import { SettingsListPage } from '@/components/features/settings/shared/settings-list-page';
import { CreateUserSidebar } from '@/components/features/settings/user/users/CreateUserSidebar';
import { Badge } from '@/components/ui/badge';
import { useSettingsList } from '@/hooks/settings/useSettingsList';
import { createUserApi, deleteUserApi, editUserApi, getUsersApi } from '@/networking/settings/user/users/user-apis';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { EMPTY_USER, USERS_COLUMNS, USER_TIMELINE_STEPS } from '@/utils/constants/settings/users/users';

const USER_LIST = {
  itemType: 'User',
  api: { list: getUsersApi, create: createUserApi, update: editUserApi, remove: deleteUserApi },
  emptyForm: EMPTY_USER,
  mapRow: (user) => ({
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    username: user.username,
    mobile: user.mobile_number || '',
    status: user.status === 'ACTIVE',
    authSource: user.auth_source,
    hasAuthenticator: user.authenticator_connected,
    groups: user.groups.map((group) => group.name).join(', '),
    groupId: user.groups[0]?.id || '',
    role: user.role?.name || '',
    roleId: user.role?.id || '',
  }),
  buildPayload: (form, row) => ({
    first_name: form.firstName,
    last_name: form.lastName,
    email: form.email,
    username: form.username,
    mobile_number: form.mobile,
    status: form.status,
    role_id: Number(form.roleId),
    ...(form.password && { password: form.password }),
    // The form shows one group: others of the user stay when it was not changed
    ...(form.groupId !== row?.groupId && { group_ids: form.groupId ? [Number(form.groupId)] : [] }),
  }),
};

const LABELS = {
  button: 'Create User',
  search: 'Search users...',
  emptyTitle: 'No Users Found',
  emptyIcon: 'mdi:account-group-outline',
};

const renderCell = (user, col) => {
  switch (col.key) {
    case 'username':
      return <span className={styles.table_name}>{user.username}</span>;
    case 'status':
      return <Badge variant={user.status ? 'success' : 'danger'}>{user.status ? 'Active' : 'Inactive'}</Badge>;
    case 'authSource':
      return { ldap: 'LDAP', sso: 'SSO' }[user.authSource] || 'NMS';
    case 'role':
      return user.role || 'No role yet';
    default:
      return user[col.key] || '—';
  }
};

const Users = () => {
  const list = useSettingsList(USER_LIST);

  return (
    <SettingsListPage
      list={list}
      columns={USERS_COLUMNS}
      renderCell={renderCell}
      labels={LABELS}
      nameKey="username"
      help={{ title: 'User Creation Process', steps: USER_TIMELINE_STEPS }}
      renderForm={({ form, ...props }) => (
        <CreateUserSidebar user={form} {...props} onAuthenticatorReset={() => list.setPage(list.query.page)} />
      )}
    />
  );
};

export default Users;
