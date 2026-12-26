'use client';

import { SettingsListPage } from '@/components/features/settings/shared/settings-list-page';
import { CreateGroupSidebar } from '@/components/features/settings/user/groups/CreateGroupSidebar';
import { Badge } from '@/components/ui/badge';
import { useSettingsList } from '@/hooks/settings/useSettingsList';
import { createGroupApi, deleteGroupApi, editGroupApi, getGroupsApi } from '@/networking/settings/user/groups/group-apis';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { EMPTY_GROUP, GROUPS_COLUMNS, GROUP_TIMELINE_STEPS } from '@/utils/constants/settings/users/groups';

const GROUP_LIST = {
  itemType: 'Group',
  api: { list: getGroupsApi, create: createGroupApi, update: editGroupApi, remove: deleteGroupApi },
  emptyForm: EMPTY_GROUP,
  mapRow: (group) => ({
    id: group.id,
    name: group.name,
    description: group.description || '',
    deviceGroups: group.device_groups,
    userCount: group.user_count,
  }),
  buildPayload: ({ name, description, deviceGroups }) => ({ name, description, device_groups: deviceGroups }),
};

const LABELS = {
  button: 'Create Group',
  search: 'Search groups...',
  emptyTitle: 'No Groups Found',
  emptyIcon: 'mdi:account-multiple-outline',
};

const renderCell = (group, col) => {
  switch (col.key) {
    case 'name':
      return <span className={styles.table_name}>{group.name}</span>;
    case 'deviceGroups':
      return group.deviceGroups.join(', ') || '—';
    case 'userCount':
      return <Badge variant="info">{group.userCount}</Badge>;
    default:
      return group[col.key] || '—';
  }
};

const Groups = () => (
  <SettingsListPage
    list={useSettingsList(GROUP_LIST)}
    columns={GROUPS_COLUMNS}
    renderCell={renderCell}
    labels={LABELS}
    help={{ title: 'Group Creation Process', steps: GROUP_TIMELINE_STEPS }}
    renderForm={({ form, ...props }) => <CreateGroupSidebar group={form} {...props} />}
  />
);

export default Groups;
