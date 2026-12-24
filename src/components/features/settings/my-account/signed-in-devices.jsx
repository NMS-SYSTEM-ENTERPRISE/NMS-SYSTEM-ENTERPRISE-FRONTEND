import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { endMyOtherSessionsApi, getMySessionsApi } from '@/networking/settings/user/users/my-account-apis';
import shared from '@/screens/settings/shared-settings-styles.module.css';
import { formatAge, formatDayTime } from '@/utils/time';
import { useCallback, useEffect, useState } from 'react';
import styles from './styles.module.css';

const COLUMNS = [
  { key: 'browser', label: 'Browser' },
  { key: 'ip_address', label: 'IP Address' },
  { key: 'created_at', label: 'Signed In' },
  { key: 'last_activity', label: 'Last Activity' },
];

// The order matters: Edge and Opera also call themselves Chrome, and Chrome calls itself Safari
const BROWSERS = [['Edg', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']];
const SYSTEMS = [['Windows', 'Windows'], ['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Mac OS', 'Mac'], ['Linux', 'Linux']];

const browserName = (userAgent) => {
  const find = (list) => list.find(([part]) => userAgent?.includes(part))?.[1];
  const [browser, system] = [find(BROWSERS), find(SYSTEMS)];
  if (!browser) return 'Not a browser';
  return system ? `${browser} on ${system}` : browser;
};

const renderCell = (session, { key }) => {
  switch (key) {
    case 'browser':
      return (
        <span className={styles.status}>
          {browserName(session.user_agent)}
          {session.current && <Badge variant="success">This device</Badge>}
        </span>
      );
    case 'created_at':
      return formatDayTime(session.created_at);
    case 'last_activity':
      return session.current ? 'Now' : `${formatAge(session.last_activity)} ago`;
    default:
      return session[key] || '–';
  }
};

export const SignedInDevices = () => {
  const [sessions, setSessions] = useState(null);
  const [asking, setAsking] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();

  const load = useCallback(
    () =>
      getMySessionsApi()
        .then(({ data }) => setSessions(data))
        .catch((error) => {
          setSessions((last) => last || []);
          showError(error?.detail || 'The signed-in devices could not be loaded.');
        }),
    [showError]
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleEndOthers = async () => {
    setAsking(false);
    const answer = await run('end', endMyOtherSessionsApi);
    if (!answer) return;
    showSuccess(answer.message);
    load();
  };

  const others = (sessions || []).filter((session) => !session.current).length;

  return (
    <div className={shared.settingsSection}>
      <div className={styles.row}>
        <h3 className={shared.sectionTitle}>Signed-in Devices</h3>
        {others > 0 && (
          <Button variant="secondary" onClick={() => setAsking(true)} disabled={!!busy}>
            Sign out other devices
          </Button>
        )}
      </div>
      <p className={`${shared.pageDescription} ${styles.note}`}>
        The IP address is the one the NMS server sees. Over a VPN, it is the VPN address of the device.
      </p>
      <Table
        columns={COLUMNS}
        data={sessions || []}
        keyExtractor={(session) => session.id}
        renderCell={renderCell}
        isLoading={!sessions}
        skeletonRows={2}
      />
      <ConfirmModal
        isOpen={asking}
        title="Sign out other devices"
        confirmText="Sign out other devices"
        onConfirm={handleEndOthers}
        onClose={() => setAsking(false)}
      >
        <p>{others === 1 ? '1 other device is' : `${others} other devices are`} signed out. This device stays signed in.</p>
      </ConfirmModal>
    </div>
  );
};
