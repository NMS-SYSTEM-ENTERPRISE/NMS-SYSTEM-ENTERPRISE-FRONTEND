import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import styles from '@/screens/settings/shared-settings-styles.module.css';

/** Renders each cell of the Users table */
export const renderUserCell = (user, col, onEdit, onDelete) => {
  switch (col.key) {
    case 'username':
      return <span className={styles.table_name}>{user.username}</span>;
    case 'status':
      return <Badge variant={user.status ? 'success' : 'danger'}>{user.status ? 'Active' : 'Inactive'}</Badge>;
    case 'authSource':
      return { ldap: 'LDAP', sso: 'SSO' }[user.authSource] || 'NMS';
    case 'role':
      return user.role || 'No role yet';
    case 'actions':
      return (
        <ActionCell
          actions={[
            { icon: 'mdi:pencil', title: 'Edit', variant: 'primary', onClick: () => onEdit?.(user) },
            { icon: 'mdi:trash-can-outline', title: 'Delete', variant: 'danger', onClick: () => onDelete?.(user) },
          ]}
        />
      );
    case 'mobile':
      return user.mobile || '—';
    default:
      return user[col.key];
  }
};
