import { Badge } from '@/components/ui/badge';
import { Icon } from '@iconify/react';
import {
  AUTH_TYPES,
  COMMUNITY_TYPES,
  DEFAULT_PORTS,
  getSecurityLevel,
  SECURITY_LEVELS,
} from '@/utils/constants/settings/discovery/credential/types';
import styles from '@/screens/settings/shared-settings-styles.module.css';

/** What a credential uses, in one line; never a password or community. */
const getCredentialDetails = (credential) => {
  const { type, username } = credential;
  if (type === 'Ping') return 'No login needed';

  const port = `Port ${credential.port || DEFAULT_PORTS[type] || '443, then 80'}`;
  if (COMMUNITY_TYPES.includes(type)) {
    return [port, credential.community_string ? 'Community set' : 'No community'].join(' · ');
  }

  const user = username || (AUTH_TYPES.includes(type) ? 'No username' : 'No login');
  if (type !== 'SNMP v3') return [user, port].join(' · ');

  const level = getSecurityLevel(credential);
  const protocols = [
    level !== 'noAuthNoPriv' && credential.auth_protocol,
    level === 'authPriv' && credential.priv_protocol,
  ].filter(Boolean);
  return [user, SECURITY_LEVELS[level], protocols.join(' / '), port].filter(Boolean).join(' · ');
};

export const renderCredentialCell = (
  credential,
  col,
  handleEdit,
  handleDuplicate,
  handleDelete,
  showActionsMenu,
  setShowActionsMenu
) => {
  switch (col.key) {
    case 'name':
      return <span className={styles.tableLinkName}>{credential.name}</span>;
    case 'type':
      return credential.type || <span style={{ opacity: 0.5 }}>N/A</span>;
    case 'details':
      return getCredentialDetails(credential);
    case 'devices':
      return <Badge variant="cyan">{credential.devices_using ?? credential.devices ?? 0}</Badge>;
    case 'groups':
      const groupsList = credential.groups || [];
      return (
        <div className={styles.groupTags}>
          {groupsList.length > 0 ? (
            groupsList.map((group, idx) => (
              <Badge key={idx} variant="cyan">{group.name || group}</Badge>
            ))
          ) : (
            <span style={{ opacity: 0.5 }}>N/A</span>
          )}
        </div>
      );
    case 'actions':
      return (
        <div className={styles.actions}>
          <div className={styles.actionsMenuWrapper} data-row-menu>
            <button
              className={styles.actionBtn}
              onClick={(e) => {
                e.stopPropagation();
                setShowActionsMenu(showActionsMenu === credential.id ? null : credential.id);
              }}
              title="More Actions"
            >
              <Icon icon="mdi:dots-vertical" width={18} height={18} />
            </button>
            {showActionsMenu === credential.id && (
              <div className={styles.actionsMenu}>
                <button
                  type="button"
                  className={styles.editMenuBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEdit(credential);
                  }}
                >
                  <Icon icon="mdi:pencil" width={16} height={16} /> Edit
                </button>
                <button
                  type="button"
                  className={styles.duplicateMenuBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDuplicate(credential);
                  }}
                >
                  <Icon icon="mdi:content-copy" width={16} height={16} /> Copy
                </button>
                <button
                  type="button"
                  className={styles.deleteMenuBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(credential);
                  }}
                >
                  <Icon icon="mdi:trash-can" width={16} height={16} /> Delete
                </button>
              </div>
            )}
          </div>
        </div>
      );
    default:
      return credential[col.key];
  }
};
