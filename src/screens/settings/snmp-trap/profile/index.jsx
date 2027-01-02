'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { SeverityBadge } from '@/components/features/trap-explorer/severity-badge';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  deleteTrapProfileApi,
  getTrapProfilesApi,
} from '@/networking/settings/snmp-trap-apis';
import { formatDayTime } from '@/utils/time';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from '../styles.module.css';
import { ProfileForm } from './profile-form';

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'trap_oid', label: 'Trap OID', width: '27%' },
  { key: 'severity', label: 'Severity', width: '110px' },
  { key: 'received_count', label: 'Received', width: '110px' },
  { key: 'last_received_at', label: 'Last received', width: '190px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '110px' },
];
const isUnnamed = ({ id, is_built_in }) => !id && !is_built_in;
const FILTERS = [
  { value: 'all', label: 'All traps', test: () => true },
  { value: 'received', label: 'Received', test: (p) => p.received_count > 0 },
  { value: 'unnamed', label: 'Received without a name', test: isUnnamed },
  { value: 'own', label: 'Own profiles', test: ({ id }) => !!id },
  { value: 'ignored', label: 'Ignored', test: ({ is_ignored }) => is_ignored },
];

const SNMPTrapProfile = () => {
  const [profiles, setProfiles] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openForm, setOpenForm] = useState(null); // { profile }, null for a new one
  const [profileToDelete, setProfileToDelete] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadProfiles = useCallback(
    () =>
      getTrapProfilesApi()
        .then(({ data }) => {
          setProfiles(data.items);
          setLoadError('');
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  if (!profiles) return <LoadError text={loadError} />;

  const wanted = search.trim().toLowerCase();
  const { test } = FILTERS.find(({ value }) => value === filter);
  // The most received ones first
  const foundProfiles = profiles
    .filter(
      (profile) =>
        test(profile) &&
        [profile.name, profile.trap_oid].some((value) =>
          value.toLowerCase().includes(wanted)
        )
    )
    .sort(
      (a, b) =>
        b.received_count - a.received_count || a.name.localeCompare(b.name)
    );
  const lastPage = Math.max(1, Math.ceil(foundProfiles.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const handleSaved = () => {
    setOpenForm(null);
    loadProfiles();
  };

  const handleDelete = async (profile) => {
    setProfileToDelete(null);
    const answer = await run('delete', () => deleteTrapProfileApi(profile.id));
    if (answer) showSuccess(answer.message);
    loadProfiles();
  };

  const renderCell = (profile, { key }) => {
    switch (key) {
      case 'name':
        return (
          <>
            <span className={styles.table_name}>{profile.name}</span>
            {!profile.is_built_in && (
              <p className={styles.pageDescription}>
                {profile.id ? 'Own profile' : 'No name yet'}
              </p>
            )}
            {profile.is_built_in && profile.id && (
              <p className={styles.pageDescription}>Built in, changed</p>
            )}
          </>
        );
      case 'trap_oid':
        return <span className={localStyles.oid}>{profile.trap_oid}</span>;
      case 'severity':
        return profile.is_ignored ? (
          <Badge variant="neutral">Ignored</Badge>
        ) : (
          <SeverityBadge trap={profile} />
        );
      case 'received_count':
        return profile.received_count.toLocaleString();
      case 'last_received_at':
        return profile.last_received_at
          ? formatDayTime(profile.last_received_at)
          : 'Never';
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:pencil',
                title: isUnnamed(profile) ? 'Give it a name' : 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ profile }),
                disabled: !!busy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: profile.id ? 'Delete' : 'No own profile to delete',
                variant: 'danger',
                onClick: () => setProfileToDelete(profile),
                disabled: !!busy || !profile.id,
              },
            ]}
          />
        );
      default:
        return profile[key];
    }
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>SNMP Trap Profile</h2>
            <p className={styles.pageDescription}>
              The name, severity and message a trap gets when a device sends it.
              Critical and major traps open an alert.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="cyan"
              className={localStyles.createButton}
              onClick={() => setOpenForm({ profile: null })}
            >
              Create Profile
            </Button>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsSection}>
          <div className={clsx(styles.toolbar, localStyles.toolbar)}>
            <div className={styles.searchBox}>
              <Icon icon="mdi:magnify" width={18} height={18} />
              <input
                type="text"
                placeholder="Search name or trap OID"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className={localStyles.filter}>
              <SelectComponent
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
                options={FILTERS.map(({ value, label, test: isShown }) => ({
                  value,
                  label: `${label} (${profiles.filter(isShown).length})`,
                }))}
                isClearable={false}
                isSearchable={false}
              />
            </div>
          </div>
          <Table
            className={clsx(styles.wideTable, localStyles.table)}
            columns={COLUMNS}
            data={foundProfiles.slice(
              (shownPage - 1) * pageSize,
              shownPage * pageSize
            )}
            keyExtractor={(profile) => profile.trap_oid}
            renderCell={renderCell}
            emptyTitle="No trap found"
            emptyMessage="Try another search or filter."
            emptyIcon="mdi:magnify"
          />
          <Pagination
            currentPage={shownPage}
            totalItems={foundProfiles.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          <p className={`${styles.pageDescription} ${localStyles.note}`}>
            Received: the stored traps, repeats counted. A changed profile works
            for new traps; the ones in Event Monitor stay as they are.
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
          onConfirm={() => handleDelete(profileToDelete)}
          itemName={profileToDelete.name}
          itemType="SNMP Trap Profile"
          warningText="New traps get their usual name, severity and message again. The profile can be restored from the Recycle Bin."
        />
      )}
    </div>
  );
};

export default SNMPTrapProfile;
