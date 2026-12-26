'use client';

import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useLdap } from '@/hooks/settings/user/ldap-server/useLdap';
import { EMPTY_LDAP_SERVER } from '@/utils/constants/settings/users/ldap-server';

// The API never sends the password back
const mapServerToForm = (server) => ({
  ...server,
  secondary_host: server.secondary_host || '',
  ldap_groups: server.ldap_groups || '',
  password: '',
});

export const LdapScreenContext = createContext(null);

export const LdapScreenProvider = ({ children }) => {
  const { getAllLdaps, createLdap, editLdap, deleteLdap, testLdap } = useLdap();
  const [searchTags, setSearchTags] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [ldapServers, setLdapServers] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [newServer, setNewServer] = useState(EMPTY_LDAP_SERVER);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchLdaps = useCallback(async () => {
    setIsLoading(true);
    const params = {
      page: currentPage,
      limit: pageSize,
      search: searchTags.join(' ') || undefined,
    };
    const result = await getAllLdaps(params);
    if (result) {
      setLdapServers(result.items || []);
      setTotalRecords(result.total_records || 0);
    }
    setIsLoading(false);
  }, [currentPage, pageSize, searchTags, getAllLdaps]);

  useEffect(() => {
    fetchLdaps();
  }, [fetchLdaps]);

  const openCreate = useCallback(() => {
    setEditingItem(null);
    setNewServer(EMPTY_LDAP_SERVER);
    setShowAddModal(true);
  }, []);

  const closeModal = useCallback(() => {
    setShowAddModal(false);
    setEditingItem(null);
  }, []);

  const handleEdit = useCallback((server) => {
    setEditingItem(server);
    setNewServer(mapServerToForm(server));
    setShowAddModal(true);
  }, []);

  const handleDelete = useCallback((server) => {
    setItemToDelete(server);
    setShowDeleteModal(true);
  }, []);

  const closeDeleteModal = useCallback(() => {
    setShowDeleteModal(false);
    setItemToDelete(null);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!itemToDelete) return;
    const result = await deleteLdap(itemToDelete.id);
    if (result) fetchLdaps();
    closeDeleteModal();
  }, [itemToDelete, deleteLdap, fetchLdaps, closeDeleteModal]);

  const handleApply = useCallback(async () => {
    const payload = { ...newServer, port: Number(newServer.port) };
    const result = editingItem ? await editLdap(editingItem.id, payload) : await createLdap(payload);
    if (result) {
      closeModal();
      setNewServer(EMPTY_LDAP_SERVER);
      fetchLdaps();
    }
    return !!result;
  }, [editingItem, newServer, editLdap, createLdap, closeModal, fetchLdaps]);

  const handleReset = useCallback(() => {
    setNewServer(
      editingItem ? mapServerToForm(editingItem) : EMPTY_LDAP_SERVER
    );
  }, [editingItem]);

  const handlePageSizeChange = useCallback((size) => {
    setPageSize(size);
    setCurrentPage(1);
  }, []);

  const value = useMemo(
    () => ({
      searchTags,
      setSearchTags,
      currentPage,
      setCurrentPage,
      pageSize,
      totalRecords,
      ldapServers,
      showAddModal,
      newServer,
      setNewServer,
      editingItem,
      itemToDelete,
      showDeleteModal,
      openCreate,
      closeModal,
      handleEdit,
      handleDelete,
      closeDeleteModal,
      confirmDelete,
      handleApply,
      handleReset,
      handlePageSizeChange,
      testLdap,
      isLoading,
    }),
    [
      searchTags,
      currentPage,
      pageSize,
      totalRecords,
      ldapServers,
      showAddModal,
      newServer,
      editingItem,
      itemToDelete,
      showDeleteModal,
      openCreate,
      closeModal,
      handleEdit,
      handleDelete,
      closeDeleteModal,
      confirmDelete,
      handleApply,
      handleReset,
      handlePageSizeChange,
      testLdap,
      isLoading,
    ]
  );

  return <LdapScreenContext.Provider value={value}>{children}</LdapScreenContext.Provider>;
};
