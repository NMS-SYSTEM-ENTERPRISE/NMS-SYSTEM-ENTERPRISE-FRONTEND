'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import {
  deleteLogProfileApi,
  getLogProfilesApi,
  getLogSourcesApi,
} from '@/networking/settings/log-setting-apis';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../../snmp-trap/styles.module.css';
import { LogListPage } from '../log-list-page';
import { getLevelLabel } from '../severity-levels';
import { useLogItems } from '../use-log-items';
import { ProfileForm } from './profile-form';

const SHOWN_SOURCES = 3;
const COLUMNS = [
  { key: 'name', label: 'Profile Name', width: '22%' },
  { key: 'lowest_severity', label: 'Store', width: '170px' },
  { key: 'sources', label: 'Sources', width: '28%' },
  { key: 'description', label: 'Description' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];
const LABELS = { button: 'Create Profile', search: 'Search name, description or source' };

const CollectionProfile = () => {
  const { data, loadError, isBusy, load, change } = useLogItems(getLogProfilesApi);
  const [sources, setSources] = useState([]);
  const [openForm, setOpenForm] = useState(null); // { profile }, null for a new one
  const [profileToDelete, setProfileToDelete] = useState(null);

  useEffect(() => {
    // For the names and the choice in the form: without them the IP addresses are shown
    getLogSourcesApi()
      .then((answer) => setSources(answer.data.items))
      .catch(() => {});
  }, []);

  if (!data) return <LoadError text={loadError} />;

  const names = new Map(sources.map(({ ip, name }) => [ip, name]));
  const describeSources = ({ is_default, source_ips }) => {
    if (is_default) return 'All others';
    const shown = source_ips
      .slice(0, SHOWN_SOURCES)
      .map((ip) => names.get(ip) || ip)
      .join(', ');
    const rest = source_ips.length - SHOWN_SOURCES;
    return rest > 0 ? `${shown} and ${rest} more` : shown;
  };
  const getSourcesOfOthers = (profile) =>
    new Map(
      data.items
        .filter(({ id }) => id !== profile?.id)
        .flatMap(({ name, source_ips }) => source_ips.map((ip) => [ip, name]))
    );

  const handleSaved = () => {
    setOpenForm(null);
    load();
  };
  const handleDelete = async () => {
    setProfileToDelete(null);
    await change(() => deleteLogProfileApi(profileToDelete.id));
  };

  const renderCell = (profile, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{profile.name}</span>;
      case 'sources':
        return <span className={localStyles.oid}>{describeSources(profile)}</span>;
      case 'lowest_severity':
        return getLevelLabel(profile.lowest_severity);
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ profile }),
                disabled: isBusy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: profile.is_default ? 'The Default profile cannot be deleted' : 'Delete',
                variant: 'danger',
                onClick: () => setProfileToDelete(profile),
                disabled: isBusy || profile.is_default,
              },
            ]}
          />
        );
      default:
        return profile[key];
    }
  };

  return (
    <LogListPage
      loadError={loadError}
      title="Collection Profile"
      description="Which log messages are stored, for each group of devices. Most messages are informational: leaving them out saves a lot of space."
      labels={LABELS}
      onCreate={() => setOpenForm({ profile: null })}
      items={data.items}
      columns={COLUMNS}
      getKey={(profile) => profile.id || 'default'}
      renderCell={renderCell}
      getSearchTexts={({ name, description, source_ips }) => [
        name,
        description,
        ...source_ips,
        ...source_ips.map((ip) => names.get(ip)),
      ]}
      note="Messages arrive by UDP on port 514 and 1514. Log forwarders also get the messages that are not stored here."
    >
      {openForm && (
        <ProfileForm
          profile={openForm.profile}
          sources={sources}
          usedBy={getSourcesOfOthers(openForm.profile)}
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
          itemType="Collection Profile"
          warningText="Its sources follow the Default profile again. The profile can be restored from the Recycle Bin."
        />
      )}
    </LogListPage>
  );
};

export default CollectionProfile;
