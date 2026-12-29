import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Modal } from '@/components/ui/modal';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { useCredentialProfile } from '@/hooks/discovery-settings/credential-profile/profile/useCredentialProfile';
import { getCredentialLabel, PING_ONLY_TEXT } from '@/utils/constants/settings/discovery/profile/details';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';

const CREDENTIAL_COLUMNS = [
  { key: 'select', label: '', width: '48px' },
  { key: 'name', label: 'CREDENTIAL' },
  { key: 'type', label: 'TYPE' },
];

/** Chooses the credentials a discovery profile uses; onAssign gets their ids */
export const AssignCredentialModal = ({ profile, onClose, onAssign }) => {
  const { getAllCredentialProfiles } = useCredentialProfile();

  const [searchTags, setSearchTags] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [selectedIds, setSelectedIds] = useState(
    () => profile?.credential_profiles?.map((credential) => credential.id) || []
  );
  const [loadState, setLoadState] = useState('loading'); // 'loading' | 'loaded' | 'failed'
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const loadCredentials = async () => {
      const data = await getAllCredentialProfiles({ limit: 1000 });
      setCredentials(data?.items || []);
      setLoadState(data ? 'loaded' : 'failed');
    };
    loadCredentials();
  }, [getAllCredentialProfiles]);

  const shownCredentials = credentials.filter((credential) =>
    searchTags.every((tag) => getCredentialLabel(credential).toLowerCase().includes(tag.toLowerCase()))
  );

  const handleSelect = (id, isSelected) =>
    setSelectedIds((prev) => (isSelected ? [...prev, id] : prev.filter((selectedId) => selectedId !== id)));

  const handleSave = async () => {
    setIsSaving(true);
    await onAssign(selectedIds);
    setIsSaving(false);
  };

  const renderCell = (credential, col) => {
    if (col.key !== 'select') return credential[col.key];
    return (
      <Checkbox
        checked={selectedIds.includes(credential.id)}
        onChange={(e) => handleSelect(credential.id, e.target.checked)}
        aria-label={getCredentialLabel(credential)}
      />
    );
  };

  const getEmptyMessage = () => {
    if (loadState === 'failed') return 'The credentials could not be loaded. Close this window and try again.';
    if (searchTags.length > 0) return 'No credentials found matching your search.';
    return 'Create one first under Credential Profile.';
  };

  return (
    <Modal
      isOpen
      onClose={isSaving ? undefined : onClose}
      className={styles.assignModal}
      customModelBodyStyle={styles.modal_body}
    >
      <div className={styles.modal_header}>
        <h2 className={styles.modal_title}>Assign Credentials: {profile?.name}</h2>
        <button type="button" className={styles.modal_close} onClick={onClose} disabled={isSaving}>
          <Icon icon="mdi:close" width={20} height={20} />
        </button>
      </div>

      <div className={styles.modal_content}>
        <div className={styles.searchInputWrapper}>
          <SearchInput tags={searchTags} onTagsChange={setSearchTags} placeholder="Search credentials..." />
        </div>

        <Table
          className={styles.tableContainer}
          columns={CREDENTIAL_COLUMNS}
          data={shownCredentials}
          keyExtractor={(credential) => credential.id}
          renderCell={renderCell}
          isLoading={loadState === 'loading'}
          emptyTitle={loadState === 'failed' ? 'Could Not Load Credentials' : 'No Credentials'}
          emptyMessage={getEmptyMessage()}
          emptyIcon="mdi:key-chain"
        />

        <p className={styles.helpText}>
          {selectedIds.length > 0
            ? `${selectedIds.length} chosen. The next run uses them.`
            : PING_ONLY_TEXT}
        </p>
      </div>

      <div className={styles.modal_footer}>
        <Button onClick={onClose} variant="secondary" disabled={isSaving}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={isSaving || loadState !== 'loaded'}>
          {isSaving ? 'Saving...' : 'Assign'}
        </Button>
      </div>
    </Modal>
  );
};
