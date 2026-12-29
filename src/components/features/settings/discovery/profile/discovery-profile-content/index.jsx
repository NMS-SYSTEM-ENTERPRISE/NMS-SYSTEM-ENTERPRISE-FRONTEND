'use client';

import { AssignCredentialModal } from '@/components/features/discovery/assignment-credentials';
import { CreateDiscoveryModal } from '@/components/features/discovery/create-discovery-modal';
import { DiscoveredDevicesModal } from '@/components/features/discovery/discovered-devices-modal';
import { LogViewerModal } from '@/components/features/discovery/log-viewer-modal';
import { ScheduleModal } from '@/components/features/discovery/schedule-modal';
import { renderProfileCell } from '@/components/features/settings/discovery/profile/renderProfileCell';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Pagination } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { Table } from '@/components/ui/table';
import { useDiscoveryProfileScreen } from '@/hooks/settings/discovery/profile/useDiscoveryProfileScreen';
import { DISCOVERY_PROFILE_COLUMNS } from '@/utils/constants/settings/discovery/profile/columns';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { Icon } from '@iconify/react';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';

export const DiscoveryProfileContent = () => {
  const {
    searchTags,
    setSearchTags,
    currentPage,
    setCurrentPage,
    pageSize,
    selectedProfile,
    showAssignModal,
    showCreateModal,
    showScheduleModal,
    showDeleteConfirm,
    showDevicesModal,
    showActionsMenu,
    setShowActionsMenu,
    profilesList,
    totalRecords,
    handleAssignCredential,
    handleEdit,
    handleSchedule,
    handleViewDevices,
    handleDelete,
    confirmDelete,
    closeDeleteConfirm,
    openCreate,
    closeCreateModal,
    closeAssignModal,
    closeScheduleModal,
    closeDevicesModal,
    handleSaveModal,
    handleSaveCredentials,
    handleSaveSchedule,
    handlePageSizeChange,
    showLogsModal,
    handleViewLogs,
    closeLogsModal,
    handleReDiscover,
    isLoading,
    hasLoadError,
  } = useDiscoveryProfileScreen();
  const isAdmin = useIsAdmin();

  return (
    <>
      <div className={sharedStyles.mainContent}>
        <div className={sharedStyles.contentArea}>
          <div className={sharedStyles.contentHeader}>
            <SearchInput
              tags={searchTags}
              onTagsChange={setSearchTags}
              placeholder="Search discovery profiles..."
            />
            <div className={sharedStyles.headerActions}>
              {isAdmin && (
                <Button variant="cyan" onClick={openCreate}>
                  <Icon icon="mdi:plus" width={18} height={18} />
                  Create Discovery Profile
                </Button>
              )}
            </div>
          </div>

          <div className={sharedStyles.listPageBody}>
            <Table
              className={`${sharedStyles.settingsListTable} ${sharedStyles.discoveryProfileTable}`}
              columns={DISCOVERY_PROFILE_COLUMNS}
              data={profilesList}
              keyExtractor={(profile) => profile.id}
              renderCell={(row, col) =>
                renderProfileCell(
                  row,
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
                )
              }
              emptyTitle={hasLoadError ? 'Could Not Load Discovery Profiles' : 'No Discovery Profiles'}
              emptyMessage={
                hasLoadError
                  ? 'The server did not send the list. Reload the page to try again.'
                  : searchTags.length > 0
                    ? 'No discovery profiles found matching your search criteria.'
                    : 'No discovery profiles have been created yet.'
              }
              emptyIcon="mdi:radio-tower"
              isLoading={isLoading}
            />
            <Pagination
              className={sharedStyles.settingsListPagination}
              currentPage={currentPage}
              totalItems={totalRecords}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>
        </div>
      </div>

      {showCreateModal && (
        <CreateDiscoveryModal
          profile={selectedProfile}
          onClose={closeCreateModal}
          onSave={handleSaveModal}
        />
      )}

      {showAssignModal && (
        <AssignCredentialModal
          profile={selectedProfile}
          onClose={closeAssignModal}
          onAssign={handleSaveCredentials}
        />
      )}

      {showScheduleModal && (
        <ScheduleModal
          profile={selectedProfile}
          profileName={selectedProfile?.name}
          onClose={closeScheduleModal}
          onSave={handleSaveSchedule}
        />
      )}

      <DeleteConfirmationModal
        isOpen={showDeleteConfirm}
        onClose={closeDeleteConfirm}
        onConfirm={confirmDelete}
        itemName={selectedProfile?.name || ''}
        itemType="Discovery Profile"
      />

      {showDevicesModal && (
        <DiscoveredDevicesModal profile={selectedProfile} onClose={closeDevicesModal} />
      )}

      {showLogsModal && (
        <LogViewerModal profile={selectedProfile} onClose={closeLogsModal} />
      )}
    </>
  );
};
