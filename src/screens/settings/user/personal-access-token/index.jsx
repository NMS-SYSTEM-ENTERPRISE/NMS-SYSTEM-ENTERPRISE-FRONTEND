'use client';

import { SettingsListPage } from '@/components/features/settings/shared/settings-list-page';
import { CreateTokenSidebar } from '@/components/features/settings/user/personal-access-token/CreateTokenSidebar';
import { Badge } from '@/components/ui/badge';
import { useSettingsList } from '@/hooks/settings/useSettingsList';
import { createPatApi, deletePatApi, editPatApi, getPatsApi } from '@/networking/settings/user/personal-access-token/pat-apis';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { EMPTY_TOKEN, TOKEN_COLUMNS, TOKEN_TIMELINE_STEPS } from '@/utils/constants/settings/users/personal-access-token';
import { formatDayTime } from '@/utils/time';

const getStatus = ({ status, expires_at }) => {
  if (!status) return 'Inactive';
  return expires_at && new Date(expires_at) < new Date() ? 'Expired' : 'Active';
};

const TOKEN_LIST = {
  itemType: 'Token',
  api: { list: getPatsApi, create: createPatApi, update: editPatApi, remove: deletePatApi },
  emptyForm: EMPTY_TOKEN,
  mapRow: (token) => ({
    id: token.id,
    name: token.name,
    description: token.description || '',
    user: token.user_id,
    userName: token.user.username,
    validity: token.validity_days,
    token: token.token_hint,
    createdTime: formatDayTime(token.created_at),
    expiresAt: token.expires_at ? formatDayTime(token.expires_at) : 'Never',
    status: getStatus(token),
  }),
  buildPayload: ({ name, description, token, user, validity }, row) => {
    if (!row) return { name, description, token, user_id: Number(user), validity_days: Number(validity) };
    // The validity counts from today, so it is sent only when it was changed or the token has expired
    const isRenewed = Number(validity) !== row.validity || row.status === 'Expired';
    return { name, description, ...(isRenewed && { validity_days: Number(validity) }) };
  },
};

const LABELS = {
  button: 'Create Token',
  search: 'Search tokens...',
  emptyTitle: 'No Access Tokens Found',
  emptyIcon: 'mdi:key-chain-variant',
  deleteWarning: 'Programs that use it can no longer sign in. This cannot be undone.',
};

const renderCell = (token, col) => {
  switch (col.key) {
    case 'name':
      return <span className={styles.table_name}>{token.name}</span>;
    case 'userName':
      return <Badge variant="cyan">{token.userName}</Badge>;
    case 'status':
      return <Badge variant={token.status === 'Active' ? 'success' : 'danger'}>{token.status}</Badge>;
    default:
      return token[col.key] || '—';
  }
};

const PersonalAccessToken = () => (
  <SettingsListPage
    list={useSettingsList(TOKEN_LIST)}
    columns={TOKEN_COLUMNS}
    renderCell={renderCell}
    labels={LABELS}
    help={{ title: 'Personal Access Token Creation', steps: TOKEN_TIMELINE_STEPS }}
    renderForm={({ form, ...props }) => <CreateTokenSidebar token={form} {...props} />}
  />
);

export default PersonalAccessToken;
