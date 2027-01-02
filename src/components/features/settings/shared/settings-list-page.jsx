'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { ActionCell } from '@/components/ui/action-cell';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { TimelineModal } from '@/components/ui/timeline-modal';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { Icon } from '@iconify/react';
import { useMemo, useState } from 'react';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';

/**
 * Search, table, paging, form and delete question of one settings list. Only admins get the buttons that change it.
 * @param {Object} list - From useSettingsList
 * @param {Array} columns - Its 'actions' column holds the edit and delete buttons
 * @param {(row, col) => node} renderCell - The other columns
 * @param {{ button, search, emptyTitle, emptyIcon, deleteWarning }} labels - deleteWarning: when it does not go to the recycle bin
 * @param {(props) => node} renderForm - The slide-in form
 * @param {{ title: string, steps: Array }} [help] - What the link at the end of the form opens
 */
export const SettingsListPage = ({ list, columns, renderCell, labels, renderForm, nameKey = 'name', help }) => {
  const isAdmin = useIsAdmin();
  const [showHelp, setShowHelp] = useState(false);
  const shownColumns = useMemo(
    () => (isAdmin ? columns : columns.filter((col) => col.key !== 'actions')),
    [isAdmin, columns]
  );

  const isMissing = !!list.loadError && !list.hasOwnRows && !list.isLoading;

  const renderTableCell = (row, col) =>
    col.key === 'actions' ? (
      <ActionCell
        actions={[
          { icon: 'mdi:pencil', title: 'Edit', variant: 'primary', onClick: () => list.openForm(row) },
          { icon: 'mdi:trash-can-outline', title: 'Delete', variant: 'danger', onClick: () => list.setRowToDelete(row) },
        ]}
      />
    ) : (
      renderCell(row, col)
    );

  return (
    <>
      <div className={sharedStyles.mainContent}>
        <div className={sharedStyles.contentArea}>
          <div className={sharedStyles.contentHeader}>
            <SearchInput tags={list.query.tags} onTagsChange={list.setTags} placeholder={labels.search} />
            {isAdmin && (
              <div className={sharedStyles.headerActions}>
                <Button variant="cyan" onClick={() => list.openForm()}>
                  <Icon icon="mdi:plus" width={18} />
                  {labels.button}
                </Button>
              </div>
            )}
          </div>

          <div className={sharedStyles.listPageBody}>
            {isMissing ? (
              <LoadError text={list.loadError} />
            ) : (
              <>
                <RefreshError text={list.isLoading ? '' : list.loadError} />
                <Table
                  className={sharedStyles.settingsListTable}
                  columns={shownColumns}
                  data={list.rows}
                  keyExtractor={(row) => row.id}
                  renderCell={renderTableCell}
                  emptyTitle={labels.emptyTitle}
                  emptyMessage={list.query.tags.length ? 'Nothing matches your search.' : 'Nothing has been added yet.'}
                  emptyIcon={labels.emptyIcon}
                  isLoading={list.isLoading}
                />
              </>
            )}
            {(!isMissing || list.total > 0) && (
              <Pagination
                className={sharedStyles.settingsListPagination}
                currentPage={list.query.page}
                totalItems={list.total}
                pageSize={list.query.limit}
                onPageChange={list.setPage}
                onPageSizeChange={list.setLimit}
              />
            )}
          </div>
        </div>
      </div>

      {renderForm({ ...list.formProps, onInfoClick: () => setShowHelp(true) })}

      {help && (
        <TimelineModal isOpen={showHelp} onClose={() => setShowHelp(false)} title={help.title} steps={help.steps} />
      )}

      <DeleteConfirmationModal
        isOpen={!!list.rowToDelete}
        onClose={() => list.setRowToDelete(null)}
        onConfirm={list.confirmDelete}
        itemName={list.rowToDelete?.[nameKey] || ''}
        itemType={list.itemType}
        warningText={labels.deleteWarning}
      />
    </>
  );
};
