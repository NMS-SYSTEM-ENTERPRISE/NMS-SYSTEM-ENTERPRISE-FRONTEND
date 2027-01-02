import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { ActionCell } from '@/components/ui/action-cell';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getArchiveApi,
  restoreArchiveFileApi,
} from '@/networking/settings/system/system-apis';
import { formatBytes } from '@/utils/flow/formatters';
import { formatDay } from '@/utils/time';
import { useEffect, useState } from 'react';
import styles from '../../shared-settings-styles.module.css';

const REFRESH_MS = 3000;
const COLUMNS = [
  { key: 'setting', label: 'Data' },
  { key: 'deleted_on', label: 'Deleted on', width: '160px' },
  { key: 'size_bytes', label: 'Size', width: '120px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '120px' },
];

/** The files with deleted data, and the button that puts one back. labels: { name of the setting: its text } */
export const CompressedFiles = ({ initialArchive, labels, isAdmin }) => {
  const [archive, setArchive] = useState(initialArchive);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [fileToRestore, setFileToRestore] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess, showError } = useToast();
  const { files, restore } = archive;
  const isRunning = !!restore?.is_running;

  useEffect(() => {
    if (!isRunning) return undefined;
    let isCurrent = true; // the end is told once, also when two answers come together
    const timer = setInterval(() => {
      getArchiveApi()
        .then(({ data }) => {
          if (!isCurrent) return;
          isCurrent = !!data.restore?.is_running;
          setArchive(data);
          if (!data.restore)
            showError(
              'The restore was interrupted, nothing was changed. Please start it again.'
            );
          else if (data.restore.has_failed) showError(data.restore.message);
          else if (!data.restore.is_running) showSuccess(data.restore.message);
        })
        .catch((error) =>
          console.error('The compressed files could not be refreshed:', error)
        );
    }, REFRESH_MS);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [isRunning, showError, showSuccess]);

  const handleRestore = async () => {
    const { name } = fileToRestore;
    setFileToRestore(null);
    if (await run('restore', () => restoreArchiveFileApi(name))) {
      setArchive((prev) => ({ ...prev, restore: { name, is_running: true } }));
    }
  };

  const renderCell = (file, { key }) => {
    switch (key) {
      case 'setting':
        return <span title={file.name}>{labels[file.setting]}</span>;
      case 'deleted_on':
        return formatDay(file.deleted_on);
      case 'size_bytes':
        return formatBytes(file.size_bytes);
      default:
        return isRunning && restore.name === file.name ? (
          'Restoring…'
        ) : (
          <ActionCell
            actions={[
              {
                icon: 'mdi:backup-restore',
                title: 'Restore',
                variant: 'primary',
                onClick: () => setFileToRestore(file),
                disabled: !!busy || isRunning,
              },
            ]}
          />
        );
    }
  };

  return (
    <div className={styles.settingsSection}>
      <h3 className={styles.sectionTitle}>Compressed files</h3>
      <p className={styles.pageDescription}>
        Data that was deleted automatically, in {archive.folder} on this server.
        {restore?.message && ` Last restore: ${restore.message}`}
      </p>
      <Table
        columns={
          isAdmin ? COLUMNS : COLUMNS.filter(({ key }) => key !== 'actions')
        }
        data={files.slice((page - 1) * pageSize, page * pageSize)}
        keyExtractor={(file) => file.name}
        renderCell={renderCell}
        emptyTitle="No compressed files yet"
        emptyMessage="They are made when old data is deleted automatically."
      />
      <Pagination
        currentPage={page}
        totalItems={files.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />

      {fileToRestore && (
        <ConfirmModal
          isOpen
          title="Restore this data?"
          confirmText="Restore"
          onConfirm={handleRestore}
          onClose={() => setFileToRestore(null)}
        >
          <p>
            {labels[fileToRestore.setting]}, deleted on{' '}
            {formatDay(fileToRestore.deleted_on)}, goes back into the database.
            A large file takes some minutes.
          </p>
          <p>
            First set the days of this data above high enough, or it would be
            deleted again. The file stays.
          </p>
        </ConfirmModal>
      )}
    </div>
  );
};
