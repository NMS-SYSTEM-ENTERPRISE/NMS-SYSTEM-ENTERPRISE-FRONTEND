'use client';

import { SettingsListPage } from '@/components/features/settings/shared/settings-list-page';
import { CreateProfileSidebar } from '@/components/features/settings/user/user-profiles/CreateProfileSidebar';
import { useSettingsList } from '@/hooks/settings/useSettingsList';
import {
  createUserProfileApi,
  deleteUserProfileApi,
  editUserProfileApi,
  getUserProfilesApi,
} from '@/networking/settings/user/user-profiles/user-profile-apis';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { EMPTY_PROFILE, PROFILE_COLUMNS, PROFILE_TIMELINE_STEPS } from '@/utils/constants/settings/users/user-profiles';

const PROFILE_LIST = {
  itemType: 'User Profile',
  api: {
    list: getUserProfilesApi,
    create: createUserProfileApi,
    update: editUserProfileApi,
    remove: deleteUserProfileApi,
  },
  emptyForm: EMPTY_PROFILE,
  mapRow: (profile) => ({
    id: profile.id,
    name: profile.name,
    description: profile.description || '',
    userNames: profile.users.map((user) => user.username).join(', '),
    roleName: profile.role?.name,
    groupNames: profile.groups.map((group) => group.name).join(', '),
    user: profile.users[0]?.id || '',
    role: profile.role_id || '',
    groups: profile.groups[0]?.id || '',
  }),
  buildPayload: (form, row) => ({
    name: form.name,
    description: form.description,
    role_id: Number(form.role),
    // The form shows one group: others of the profile stay when it was not changed
    ...(form.groups !== row?.groups && { group_ids: form.groups ? [Number(form.groups)] : [] }),
    user_id: Number(form.user),
  }),
};

const LABELS = {
  button: 'Create Profile',
  search: 'Search user profiles...',
  emptyTitle: 'No User Profiles Found',
  emptyIcon: 'mdi:card-account-details-outline',
};

const renderCell = (profile, col) =>
  col.key === 'name' ? <span className={styles.table_name}>{profile.name}</span> : profile[col.key] || '—';

const UserProfiles = () => (
  <SettingsListPage
    list={useSettingsList(PROFILE_LIST)}
    columns={PROFILE_COLUMNS}
    renderCell={renderCell}
    labels={LABELS}
    help={{ title: 'User Profile Creation Process', steps: PROFILE_TIMELINE_STEPS }}
    renderForm={({ form, ...props }) => <CreateProfileSidebar profile={form} {...props} />}
  />
);

export default UserProfiles;
