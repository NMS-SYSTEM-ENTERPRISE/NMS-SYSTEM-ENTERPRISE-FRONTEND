import { Badge } from '@/components/ui/badge';
import { Icon } from '@iconify/react';
import styles from '@/screens/settings/shared-settings-styles.module.css';
import { formatDayTime, formatTimeOfDay } from '@/utils/time';
import {
  getCsvFileName,
  isWaitingToStart,
} from '@/utils/constants/settings/discovery/profile/details';

const STATUS_VARIANTS = { Running: 'success', Scheduled: 'cyan' };

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Human-readable schedule, e.g. "Every 6 h", "Daily 02:00", "Weekly Mon 02:00"
const describeSchedule = (profile) => {
  const type = profile.schedule_type || 'Once';
  const time = formatTimeOfDay(profile.schedule_time);
  switch (type) {
    case 'Hourly': {
      const hours = Math.max(1, Math.round((profile.schedule_interval || 60) / 60));
      return hours === 1 ? 'Every hour' : `Every ${hours} h`;
    }
    case 'Daily':
      return `Daily ${time}`.trim();
    case 'Weekly': {
      const day = WEEKDAYS[profile.schedule_day_of_week];
      return `Weekly ${day || ''} ${time}`.replace(/\s+/g, ' ').trim();
    }
    case 'Monthly':
      return `Monthly${profile.schedule_day_of_month ? ` day ${profile.schedule_day_of_month}` : ''} ${time}`.trim();
    case 'Custom':
    case 'Periodic':
      return profile.schedule_interval ? `Every ${profile.schedule_interval} min` : type;
    default:
      return 'Once';
  }
};

export const renderProfileCell = (
  profile,
  col,
  handleAssignCredential,
  handleSchedule,
  handleEdit,
  handleDelete,
  handleViewDevices,
  handleViewLogs,
  handleReDiscover,
  showActionsMenu,
  setShowActionsMenu,
  isAdmin
) => {
  switch (col.key) {
    case 'name':
      return <span className={styles.tableLinkName}>{profile.name}</span>;
    case 'host':
      if (profile.ip_address_or_hostname) return profile.ip_address_or_hostname;
      if (profile.cidr_notation) return profile.cidr_notation;
      if (profile.start_ip && profile.end_ip) return `${profile.start_ip} - ${profile.end_ip}`;
      if (profile.start_ip) return profile.start_ip;
      if (profile.csv_file_path) return `CSV: ${getCsvFileName(profile.csv_file_path)}`;
      return <span style={{ opacity: 0.5 }}>N/A</span>;
    case 'type':
      return profile.discovery_type || <span style={{ opacity: 0.5 }}>N/A</span>;
    case 'discovered':
      const count = profile.discovered_count;
      const badge = <Badge variant={count > 0 ? 'success' : 'neutral'}>{count}</Badge>;
      return count > 0 ? (
        <button
          type="button"
          className={styles.countButton}
          onClick={() => handleViewDevices(profile)}
          title="View Devices"
        >
          {badge}
        </button>
      ) : (
        badge
      );
    case 'status':
      return (
        <Badge variant={STATUS_VARIANTS[profile.status] || 'neutral'} dot>
          {isWaitingToStart(profile) ? 'Waiting to start' : profile.status || 'Unknown'}
        </Badge>
      );
    case 'scheduler': {
      const label = describeSchedule(profile);
      const next = profile.next_run_at ? new Date(profile.next_run_at) : null;
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Icon icon="mdi:clock-outline" width={14} height={14} />
            <span>{label}</span>
          </div>
          {next && profile.status === 'Scheduled' && !isWaitingToStart(profile) && (
            <span style={{ opacity: 0.7, fontSize: '0.85em' }} title={formatDayTime(next, { seconds: true })}>
              Next: {formatDayTime(next)}
            </span>
          )}
          <span style={{ opacity: 0.7, fontSize: '0.85em' }}>
            {profile.last_run_at ? `Last: ${formatDayTime(profile.last_run_at)}` : 'Not run yet'}
          </span>
        </div>
      );
    }
    case 'groups':
      const groupsList = Array.isArray(profile.groups) ? profile.groups : (profile.groups ? [profile.groups] : []);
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
    case 'tags':
      const tagsList = Array.isArray(profile.tags) ? profile.tags : (profile.tags ? [profile.tags] : []);
      return (
        <div className={styles.groupTags}>
          {tagsList.length > 0 ? (
            tagsList.map((tag, idx) => (
              <Badge key={idx} variant="neutral" className={styles.tagBadge}>
                {tag.name || tag}
              </Badge>
            ))
          ) : (
            <span style={{ opacity: 0.5 }}>-</span>
          )}
        </div>
      );
    case 'credentials':
      const credsList = Array.isArray(profile.credential_profiles) ? profile.credential_profiles : (profile.credential_profiles ? [profile.credential_profiles] : []);
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {credsList.length > 0 ? (
            credsList.map((cred) => (
              <div key={cred.id}>
                <div>{cred.name}</div>
                <div style={{ opacity: 0.7, fontSize: '0.85em' }}>{cred.type}</div>
              </div>
            ))
          ) : (
            <span style={{ opacity: 0.5 }}>None, ping only</span>
          )}
        </div>
      );
    case 'actions':
      return (
        <div className={styles.actions}>
          <div className={styles.actionsMenuWrapper}>
            <button
              className={styles.actionBtn}
              onClick={(e) => {
                e.stopPropagation();
                setShowActionsMenu(showActionsMenu === profile.id ? null : profile.id);
              }}
              title="More Actions"
            >
              <Icon icon="mdi:dots-vertical" width={18} height={18} />
            </button>
            {showActionsMenu === profile.id && (
              <div className={styles.actionsMenu}>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      className={styles.assignMenuBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAssignCredential(profile);
                      }}
                    >
                      <Icon icon="mdi:key" width={16} height={16} /> Assign Credentials
                    </button>
                    <button
                      type="button"
                      className={styles.assignMenuBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReDiscover(profile);
                      }}
                    >
                      <Icon icon="mdi:radar" width={16} height={16} /> Re-Discover
                    </button>
                    <button
                      type="button"
                      className={styles.scheduleMenuBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSchedule(profile);
                      }}
                    >
                      <Icon icon="mdi:clock-outline" width={16} height={16} /> Schedule
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className={styles.assignMenuBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleViewDevices(profile);
                  }}
                >
                  <Icon icon="mdi:server-network" width={16} height={16} /> View Devices
                </button>
                <button
                  type="button"
                  className={styles.scheduleMenuBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleViewLogs(profile);
                  }}
                >
                  <Icon icon="mdi:console" width={16} height={16} /> View Logs
                </button>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      className={styles.editMenuBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEdit(profile);
                      }}
                    >
                      <Icon icon="mdi:pencil" width={16} height={16} /> Edit
                    </button>
                    <button
                      type="button"
                      className={styles.deleteMenuBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(profile);
                      }}
                    >
                      <Icon icon="mdi:trash-can" width={16} height={16} /> Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      );
    default:
      return profile[col.key];
  }
};
