'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCredentialProfile } from '@/hooks/discovery-settings/credential-profile/profile/useCredentialProfile';
import { useMenuClose } from '@/hooks/useMenuClose';

export const CredentialScreenContext = createContext(null);

export const CredentialScreenProvider = ({ children }) => {
  const {
    getAllCredentialProfiles,
    createCredentialProfile,
    editCredentialProfile,
    deleteCredentialProfile,
  } = useCredentialProfile();

  const [searchTags, setSearchTags] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedCredential, setSelectedCredential] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(null);
  const closeActionsMenu = useCallback(() => setShowActionsMenu(null), []);
  useMenuClose(showActionsMenu !== null, closeActionsMenu);
  const [credentialsList, setCredentialsList] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);
  const latestLoad = useRef(0); // an answer that comes after a newer request is not shown

  const fetchCredentials = useCallback(async () => {
    latestLoad.current += 1;
    const load = latestLoad.current;
    setIsLoading(true);
    const params = { page: currentPage, limit: pageSize };
    if (searchTags.length > 0) params.search = searchTags.join(' ');
    const data = await getAllCredentialProfiles(params);
    if (load !== latestLoad.current) return;
    setCredentialsList(data?.items || []); // not loaded: no rows of another page or search
    if (data) setTotalRecords(data.total_records || 0);
    setHasLoadError(!data);
    setIsLoading(false);
  }, [currentPage, pageSize, searchTags, getAllCredentialProfiles]);

  useEffect(() => {
    fetchCredentials();
  }, [fetchCredentials]);

  const handleEdit = useCallback((credential) => {
    setShowActionsMenu(null);
    setSelectedCredential(credential);
    setShowCreateModal(true);
  }, []);

  const handleDelete = useCallback((credential) => {
    setShowActionsMenu(null);
    setSelectedCredential(credential);
    setShowDeleteConfirm(true);
  }, []);

  // Opens a new credential filled with the same values, under a name that is still free
  const handleDuplicate = useCallback(
    (credential) => {
      const names = credentialsList.map(({ name }) => name);
      let name = `${credential.name} (Copy)`;
      for (let number = 2; names.includes(name); number += 1) name = `${credential.name} (Copy ${number})`;
      setShowActionsMenu(null);
      setSelectedCredential({ ...credential, name, id: null });
      setShowCreateModal(true);
    },
    [credentialsList]
  );

  const confirmDelete = useCallback(async () => {
    if (selectedCredential) {
      const res = await deleteCredentialProfile(selectedCredential.id);
      if (res) {
        // The last one on this page is gone: show the page before it
        if (credentialsList.length === 1 && currentPage > 1) setCurrentPage(currentPage - 1);
        else fetchCredentials();
      }
    }
    setShowDeleteConfirm(false);
    setSelectedCredential(null);
  }, [selectedCredential, deleteCredentialProfile, fetchCredentials, credentialsList, currentPage]);

  const closeDeleteConfirm = useCallback(() => {
    setShowDeleteConfirm(false);
    setSelectedCredential(null);
  }, []);

  const openCreate = useCallback(() => {
    setSelectedCredential(null);
    setShowCreateModal(true);
  }, []);

  const closeCreateModal = useCallback(() => {
    setShowCreateModal(false);
    setSelectedCredential(null);
  }, []);

  const handleSaveModal = useCallback(
    async (formData) => {
      let res;
      if (selectedCredential?.id) {
        res = await editCredentialProfile({ ...formData, id: selectedCredential.id });
      } else {
        res = await createCredentialProfile(formData);
      }
      if (res) {
        closeCreateModal();
        fetchCredentials();
      }
    },
    [
      selectedCredential,
      editCredentialProfile,
      createCredentialProfile,
      closeCreateModal,
      fetchCredentials,
    ]
  );

  const handleSearchChange = useCallback((tags) => {
    setSearchTags(tags);
    setCurrentPage(1);
  }, []);

  const handlePageSizeChange = useCallback((size) => {
    setPageSize(size);
    setCurrentPage(1);
  }, []);

  const value = useMemo(
    () => ({
      searchTags,
      setSearchTags: handleSearchChange,
      currentPage,
      setCurrentPage,
      pageSize,
      showCreateModal,
      selectedCredential,
      showDeleteConfirm,
      showActionsMenu,
      setShowActionsMenu,
      credentialsList,
      totalRecords,
      handleEdit,
      handleDelete,
      handleDuplicate,
      confirmDelete,
      closeDeleteConfirm,
      openCreate,
      closeCreateModal,
      handleSaveModal,
      handlePageSizeChange,
      isLoading,
      hasLoadError,
    }),
    [
      searchTags,
      handleSearchChange,
      currentPage,
      pageSize,
      showCreateModal,
      selectedCredential,
      showDeleteConfirm,
      showActionsMenu,
      credentialsList,
      totalRecords,
      handleEdit,
      handleDelete,
      handleDuplicate,
      confirmDelete,
      closeDeleteConfirm,
      openCreate,
      closeCreateModal,
      handleSaveModal,
      handlePageSizeChange,
      isLoading,
      hasLoadError,
    ]
  );

  return (
    <CredentialScreenContext.Provider value={value}>{children}</CredentialScreenContext.Provider>
  );
};
