'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDiscoveryProfile } from '@/hooks/discovery-settings/discovery-profile/profile/useDiscoveryProfile';
import { useMenuClose } from '@/hooks/useMenuClose';
import { allDiscoveryProfilesApi } from '@/networking/discovery-settings/discovery-profile/profile/profile-apis';
import { isWaitingToStart } from '@/utils/constants/settings/discovery/profile/details';
import { dayEnd, dayStart } from '@/utils/time';

const REFRESH_INTERVAL_MS = 10_000;

export const DiscoveryProfileScreenContext = createContext(null);

export const DiscoveryProfileScreenProvider = ({ children }) => {
  const {
    getAllDiscoveryProfiles,
    createDiscoveryProfile,
    editDiscoveryProfile,
    deleteDiscoveryProfile,
    scheduleProfile,
    reDiscoverProfile,
  } = useDiscoveryProfile();

  const [searchTags, setSearchTags] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDevicesModal, setShowDevicesModal] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(null);
  const closeActionsMenu = useCallback(() => setShowActionsMenu(null), []);
  useMenuClose(showActionsMenu !== null, closeActionsMenu);
  const [profilesList, setProfilesList] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);
  const latestLoad = useRef(0); // an answer that comes after a newer request is not shown

  const listParams = useMemo(() => {
    const params = { page: currentPage, limit: pageSize };
    if (searchTags.length > 0) params.search = searchTags.join(' ');
    return params;
  }, [currentPage, pageSize, searchTags]);

  const showProfiles = useCallback((data) => {
    setProfilesList(data.items || []);
    setTotalRecords(data.total_records || 0);
  }, []);

  const fetchProfiles = useCallback(async () => {
    latestLoad.current += 1;
    const load = latestLoad.current;
    setIsLoading(true);
    const data = await getAllDiscoveryProfiles(listParams);
    if (load !== latestLoad.current) return;
    if (data) showProfiles(data);
    else setProfilesList([]); // no rows of another page or search
    setHasLoadError(!data);
    setIsLoading(false);
  }, [listParams, getAllDiscoveryProfiles, showProfiles]);

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  // While a profile runs or is about to, the list follows it without the loading rows
  useEffect(() => {
    const refresh = async () => {
      if (!profilesList.some((profile) => profile.status === 'Running' || isWaitingToStart(profile))) return;
      const load = latestLoad.current;
      try {
        const { data } = await allDiscoveryProfilesApi(listParams);
        if (load === latestLoad.current) showProfiles(data);
      } catch (error) {
        console.error('Refresh discovery profiles error:', error); // the next round tries again
      }
    };
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [profilesList, listParams, showProfiles]);

  const handleAssignCredential = useCallback((profile) => {
    setSelectedProfile(profile);
    setShowAssignModal(true);
    setShowActionsMenu(null);
  }, []);

  const handleEdit = useCallback((profile) => {
    setSelectedProfile(profile);
    setShowCreateModal(true);
    setShowActionsMenu(null);
  }, []);

  const handleSchedule = useCallback((profile) => {
    setSelectedProfile(profile);
    setShowScheduleModal(true);
    setShowActionsMenu(null);
  }, []);

  const handleViewDevices = useCallback((profile) => {
    setSelectedProfile(profile);
    setShowDevicesModal(true);
    setShowActionsMenu(null);
  }, []);

  const handleDelete = useCallback((profile) => {
    setSelectedProfile(profile);
    setShowDeleteConfirm(true);
    setShowActionsMenu(null);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (selectedProfile) {
      const res = await deleteDiscoveryProfile(selectedProfile.id);
      if (res) {
        // The last one on this page is gone: show the page before it
        if (profilesList.length === 1 && currentPage > 1) setCurrentPage(currentPage - 1);
        else fetchProfiles();
      }
    }
    setShowDeleteConfirm(false);
    setSelectedProfile(null);
  }, [selectedProfile, deleteDiscoveryProfile, fetchProfiles, profilesList, currentPage]);

  const closeDeleteConfirm = useCallback(() => {
    setShowDeleteConfirm(false);
    setSelectedProfile(null);
  }, []);

  const openCreate = useCallback(() => {
    setSelectedProfile(null);
    setShowCreateModal(true);
  }, []);

  const closeCreateModal = useCallback(() => {
    setShowCreateModal(false);
    setSelectedProfile(null);
  }, []);

  const closeAssignModal = useCallback(() => {
    setShowAssignModal(false);
    setSelectedProfile(null);
  }, []);

  const closeScheduleModal = useCallback(() => {
    setShowScheduleModal(false);
    setSelectedProfile(null);
  }, []);

  const closeDevicesModal = useCallback(() => {
    setShowDevicesModal(false);
    setSelectedProfile(null);
  }, []);

  const handleViewLogs = useCallback((profile) => {
    setSelectedProfile(profile);
    setShowLogsModal(true);
    setShowActionsMenu(null);
  }, []);

  const closeLogsModal = useCallback(() => {
    setShowLogsModal(false);
    setSelectedProfile(null);
  }, []);

  const handleReDiscover = useCallback(
    async (profile) => {
      setShowActionsMenu(null);
      const res = await reDiscoverProfile(profile.id);
      if (res) fetchProfiles();
    },
    [reDiscoverProfile, fetchProfiles]
  );

  const handleSaveModal = useCallback(
    async (formData) => {
      let res;
      if (selectedProfile?.id) {
        res = await editDiscoveryProfile({ ...formData, id: selectedProfile.id });
      } else {
        res = await createDiscoveryProfile(formData);
      }
      if (res) {
        closeCreateModal();
        fetchProfiles();
      }
    },
    [selectedProfile, editDiscoveryProfile, createDiscoveryProfile, closeCreateModal, fetchProfiles]
  );

  const handleSaveCredentials = useCallback(
    async (credentialIds) => {
      const res = await editDiscoveryProfile({ id: selectedProfile?.id, credential_ids: credentialIds });
      if (res) {
        closeAssignModal();
        fetchProfiles();
      }
    },
    [selectedProfile, editDiscoveryProfile, closeAssignModal, fetchProfiles]
  );

  const handleSaveSchedule = useCallback(
    async (scheduleData) => {
      if (!selectedProfile) return;

      let payload = {
        id: selectedProfile.id,
        schedule_type: 'Once',
        schedule_interval: null,
        schedule_time: null,
        schedule_day_of_week: null,
        schedule_day_of_month: null,
        start_date: null,
        end_date: null,
        run_immediately: false,
      };

      if (scheduleData.enabled) {
        const freq = scheduleData.frequency;
        payload = {
          ...payload,
          schedule_type: freq.charAt(0).toUpperCase() + freq.slice(1),
          // Hourly and custom use an interval (minutes); the others run at a time of day
          schedule_interval: { hourly: parseInt(scheduleData.interval, 10) * 60, custom: parseInt(scheduleData.minutes, 10) }[freq] ?? null,
          schedule_time: ['hourly', 'custom'].includes(freq) ? null : scheduleData.time,
          schedule_day_of_week: freq === 'weekly' ? parseInt(scheduleData.dayOfWeek, 10) : null,
          schedule_day_of_month: freq === 'monthly' ? parseInt(scheduleData.dayOfMonth, 10) : null,
          start_date: scheduleData.startDate ? dayStart(scheduleData.startDate) : null,
          end_date: scheduleData.endDate ? dayEnd(scheduleData.endDate) : null,
          run_immediately: scheduleData.runImmediately,
        };
      }

      const res = await scheduleProfile(payload);

      if (res) {
        closeScheduleModal();
        fetchProfiles();
      }
    },
    [selectedProfile, scheduleProfile, closeScheduleModal, fetchProfiles]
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
    }),
    [
      searchTags,
      handleSearchChange,
      currentPage,
      pageSize,
      selectedProfile,
      showAssignModal,
      showCreateModal,
      showScheduleModal,
      showDeleteConfirm,
      showDevicesModal,
      showActionsMenu,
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
    ]
  );

  return (
    <DiscoveryProfileScreenContext.Provider value={value}>
      {children}
    </DiscoveryProfileScreenContext.Provider>
  );
};
