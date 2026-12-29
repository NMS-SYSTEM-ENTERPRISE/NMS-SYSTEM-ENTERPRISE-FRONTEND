'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteStorageProfileApi,
  getStorageProfilesApi,
  startStorageCopyApi,
} from '@/networking/settings/system/storage-profile/storage-profile-apis';
import { formatDayTime } from '@/utils/time';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import { ProfileForm } from './profile-form';
import localStyles from './styles.module.css';

const RUNNING_REFRESH_MS = 3000;
const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'folder', label: 'Place' },
  { key: 'content', label: 'Content' },
  { key: 'last_copy_at', label: 'Last copy' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions', align: 'right', width: '150px' },
];

const describePlace = ({ type, folder, username, host, port }) =>
  type === 'folder'
    ? folder
    : `${username}@${host}${port === 22 ? '' : `:${port}`}, ${folder}`;

const describeContent = ({ copy_history: hasHistory, copy_keys: hasKeys }) =>
  [
    hasHistory ? 'All backups' : 'Backups without history',
    hasKeys && 'with keys',
  ]
    .filter(Boolean)
    .join(', ');

const StorageProfile = () => {
  const [storage, setStorage] = useState(null); // the profiles, and the id of the one that is copied to now
  const [loadError, setLoadError] = useState('');
  const [openForm, setOpenForm] = useState(null); // { profile }, null for a new one
  const [profileToDelete, setProfileToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();
  const router = useRouter();
  const runningId = storage?.running_id ?? null;
  const isRunning = runningId !== null;

  const loadProfiles = useCallback(
    () =>
      getStorageProfilesApi()
        .then(({ data }) => setStorage(data))
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);
  useEffect(() => {
    const timer = setInterval(
      loadProfiles,
      isRunning ? RUNNING_REFRESH_MS : REFRESH_MS
    );
    return () => clearInterval(timer);
  }, [loadProfiles, isRunning]);

  if (!storage) return <LoadError text={loadError} />;

  const handleStart = async ({ id }) => {
    const answer = await run('start', () => startStorageCopyApi(id));
    if (!answer) return loadProfiles(); // another copy may be running
    showSuccess(answer.message);
    setStorage((prev) => ({ ...prev, running_id: id }));
  };

  const handleSaved = () => {
    setOpenForm(null);
    loadProfiles();
  };

  const handleDelete = async () => {
    const { id } = profileToDelete;
    setProfileToDelete(null);
    const answer = await run('delete', () => deleteStorageProfileApi(id));
    if (answer) showSuccess(answer.message);
    loadProfiles();
  };

  const renderStatus = (profile) => {
    if (profile.id === runningId) return <Badge variant="info">Copying…</Badge>;
    if (profile.last_error)
      return (
        <>
          <Badge variant="danger">Failed</Badge>
          <p className={localStyles.error}>
            {formatDayTime(profile.last_error_at)}: {profile.last_error}
          </p>
        </>
      );
    if (!profile.is_enabled) return <Badge>Off</Badge>;
    return profile.last_copy_at ? (
      <Badge variant="success">Working</Badge>
    ) : (
      <Badge variant="info">Waiting</Badge>
    );
  };

  const renderCell = (profile, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{profile.name}</span>;
      case 'folder':
        return describePlace(profile);
      case 'content':
        return describeContent(profile);
      case 'last_copy_at':
        return profile.last_copy_at
          ? formatDayTime(profile.last_copy_at)
          : 'None yet';
      case 'status':
        return renderStatus(profile);
      default:
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:content-copy',
                title: 'Copy now',
                variant: 'primary',
                onClick: () => handleStart(profile),
                disabled: !!busy || isRunning,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ profile }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setProfileToDelete(profile),
                disabled: !!busy,
              },
            ]}
          />
        );
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Storage Profile</h2>
            <p className={styles.pageDescription}>
              Other places that get a copy of the backups, for the case that
              this server or its disk fails. New backups are copied
              automatically. Each NMS server needs its own folder.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="secondary"
              onClick={() => router.push('/settings/system/backup-profile')}
            >
              Backup Profile
            </Button>
            <Button
              variant="cyan"
              onClick={() => setOpenForm({ profile: null })}
            >
              Add Storage Profile
            </Button>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <Table
            columns={COLUMNS}
            data={storage.items}
            keyExtractor={(profile) => profile.id}
            renderCell={renderCell}
            emptyTitle="No storage profiles yet"
            emptyMessage="The backups are only on this server. Add a place for copies."
            emptyIcon="mdi:folder-network"
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Daily and weekly backups are kept there as long as set in Backup
            Profile. All other copies stay until you delete them there. After an
            error the copy is tried again in 1 hour.
          </p>
        </div>
      </div>

      {openForm && (
        <ProfileForm
          profile={openForm.profile}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}

      {profileToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setProfileToDelete(null)}
          onConfirm={handleDelete}
          itemName={profileToDelete.name}
          itemType="Storage Profile"
          warningText="No more backups are copied there. The copies that are there stay. The profile can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default StorageProfile;
