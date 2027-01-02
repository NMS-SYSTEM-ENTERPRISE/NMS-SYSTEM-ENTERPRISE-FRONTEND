'use client';
import CCTVDetail from '@/components/features/network-monitoring/detail-dashboards/CCTVDetail';
import CloudDetail from '@/components/features/network-monitoring/detail-dashboards/CloudDetail';
import NetworkDetail from '@/components/features/network-monitoring/detail-dashboards/NetworkDetail';
import NetworkInterface from '@/components/features/network-monitoring/detail-dashboards/NetworkInterface';
import ServerDetail from '@/components/features/network-monitoring/detail-dashboards/ServerDetail';
import UPSDetail from '@/components/features/network-monitoring/detail-dashboards/UPSDetail';
import { NoDataFound } from '@/components/ui/no-data-found';
import { NetworkMonitoringSkeleton } from '@/components/ui/skeleton-loaders/network-monitoring-skeleton';
import { getDeviceById } from '@/networking/network-monitoring/network-monitoring-apis';
import { LIST_URL_KEY, NETWORK_DETAIL_TABS } from '@/utils/constants/network-monitoring';
import { ROUTE_PATHS } from '@/utils/constants/route-paths';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FiArrowLeft, FiDownload, FiMaximize, FiRefreshCw } from 'react-icons/fi';
import * as XLSX from 'xlsx';
import styles from './styles.module.css';
import { addPortCounts, getPortStatus, getPortTypeName } from '@/utils/network-monitoring/port-format';
import { dayKey, formatDayTime } from '@/utils/time';

const getErrorText = (error) =>
  (typeof error?.detail === 'string' ? error.detail : 'The device data could not be loaded.');

const NetworkMonitoringDetail = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { category, deviceId } = useParams();
  const [activeTab, setActiveTab] = useState('Overview');
  const [deviceData, setDeviceData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [loadError, setLoadError] = useState('');

  const latestDevice = useRef(null); // an answer for a device already left is dropped

  let decodedCategory = decodeURIComponent(category);
  if (decodedCategory === 'ServerApps') {
    decodedCategory = 'Server & Apps';
  }
  const decodedDeviceId = decodeURIComponent(deviceId); // Now the IP address

  // Back: the list this device was opened from, with its category and group (saved by the
  // list on click); a page opened directly (new tab, link) goes to its own category's list
  const handleBack = useCallback(() => {
    const listUrl = sessionStorage.getItem(LIST_URL_KEY);
    if (listUrl && listUrl.startsWith(ROUTE_PATHS.NET_WORK_MONITORING)) {
      router.push(listUrl);
      return;
    }
    const query = decodedCategory === 'Network' ? '' : `?category=${encodeURIComponent(decodedCategory)}`;
    router.push(`${ROUTE_PATHS.NET_WORK_MONITORING}${query}`);
  }, [router, decodedCategory]);

  // Generate storage key for tab persistence
  const getTabStorageKey = useCallback(() => {
    return `nms-active-tab-${decodedCategory}`;
  }, [decodedCategory]);

  // Initialize activeTab from sessionStorage or URL params
  useEffect(() => {
    if (typeof window !== 'undefined') {
      // Check if there's a tab in URL params
      const tabFromUrl = searchParams.get('tab');
      if (tabFromUrl) {
        setActiveTab(tabFromUrl);
        // Store to sessionStorage
        sessionStorage.setItem(getTabStorageKey(), tabFromUrl);
      } else {
        // Check sessionStorage for previously selected tab
        const savedTab = sessionStorage.getItem(getTabStorageKey());
        if (savedTab) {
          setActiveTab(savedTab);
        } else {
          // Default tab based on category
          if (decodedCategory === 'Network') {
            setActiveTab('Overview');
          } else {
            setActiveTab('Overview');
          }
        }
      }
    }
  }, [decodedCategory, searchParams, getTabStorageKey]);

  // Persist tab change to sessionStorage
  const handleTabChange = useCallback(
    (tabName) => {
      setActiveTab(tabName);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(getTabStorageKey(), tabName);
      }
    },
    [getTabStorageKey]
  );

  const fetchDeviceData = async () => {
    try {
      setIsRefreshing(true);
      const data = await getDeviceById(decodedDeviceId, { fresh: true });
      if (latestDevice.current !== decodedDeviceId) return;
      setDeviceData(data);
      setLoadError('');
    } catch (err) {
      console.error('Error fetching device details:', err);
      if (latestDevice.current === decodedDeviceId) setLoadError(getErrorText(err));
    } finally {
      setIsRefreshing(false);
    }
  };

  // The loader shows on the first load only; every 60 s the data is refreshed in the background
  // and swapped in place (a failed refresh keeps what is on screen)
  useEffect(() => {
    let active = true;
    let inFlight = false;
    latestDevice.current = decodedDeviceId;
    setDeviceData(null);
    setLoadError('');
    const load = async (background) => {
      if (inFlight) return;
      inFlight = true;
      try {
        if (!background) setIsLoading(true);
        const data = await getDeviceById(decodedDeviceId);
        if (active) {
          setDeviceData(data);
          setLoadError('');
        }
      } catch (err) {
        if (active) {
          console.error('Error fetching device details:', err);
          setLoadError(getErrorText(err));
        }
      } finally {
        inFlight = false;
        if (active && !background) setIsLoading(false);
      }
    };
    load(false);
    const interval = setInterval(() => load(true), 60000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [decodedDeviceId]);

  // Export device data to XLSX
  const exportToXLSX = useCallback(async () => {
    if (!deviceData) return;

    try {
      setIsExporting(true);
      const workbook = XLSX.utils.book_new();

      // Sheet 1: Device Summary
      const summaryData = [
        ['Device Information'],
        ['Property', 'Value'],
        [
          'Device Name',
          deviceData?.device_name || 'N/A',
        ],
        ['Device IP', decodedDeviceId],
        [
          'Device Type',
          deviceData?.frontend_data?.system_information?.device_type || 'N/A',
        ],
        [
          'Last Polled',
          formatPollTime(
            deviceData?.last_polled_at ||
            deviceData?.last_updated ||
            deviceData?.timestamp
          ),
        ],
        ['Export Date', formatDayTime(new Date())],
        ['Category', decodedCategory],
        ['Device Group', deviceData?.frontend_data?.system_information?.device_group || 'N/A'],
        ['Tags', deviceData?.frontend_data?.identity?.tags?.join(', ') || 'N/A'],
        ...(deviceData?.frontend_data?.custom_fields || []).map(({ name, value }) => [name, value]),
        ['Vendor', deviceData?.frontend_data?.system_information?.vendor || 'N/A'],
        ['Model', deviceData?.frontend_data?.system_information?.model || 'N/A'],
        ['Firmware', deviceData?.frontend_data?.system_information?.version || 'N/A'],
        ['MAC Address', deviceData?.frontend_data?.system_information?.mac_address || 'N/A'],
        ['CPU Load (%)', deviceData?.frontend_data?.performance_metrics?.cpu_load_percent ?? 'N/A'],
        ['Memory Usage (%)', deviceData?.frontend_data?.performance_metrics?.memory_consumption_percent ?? 'N/A'],
        ['Latency (ms)', deviceData?.frontend_data?.performance_metrics?.latency_ms ?? 'N/A'],
        ['Bandwidth In', deviceData?.frontend_data?.performance_metrics?.total_bandwidth_in || 'N/A'],
        ['Bandwidth Out', deviceData?.frontend_data?.performance_metrics?.total_bandwidth_out || 'N/A'],
      ];

      const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
      summarySheet['!cols'] = [{ wch: 25 }, { wch: 40 }];
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

      // Sheet 2: Interfaces (if available)
      const interfaces = deviceData?.frontend_data?.interfaces || [];
      if (interfaces.length > 0) {
        const interfaceData = [
          [
            'Interface',
            'Description',
            'Status',
            'IN (%)',
            'OUT (%)',
            'Port Type',
            'Error',
            'Discarded',
            'MAC Address',
          ],
          ...interfaces.map((iface, idx) => [
            iface.name || iface.description || `Port ${idx + 1}`,
            iface.alias || 'N/A',
            getPortStatus(iface.oper_status),
            iface.in_percent ?? 'N/A',
            iface.out_percent ?? 'N/A',
            getPortTypeName(iface.port_type) || 'Unknown',
            addPortCounts(iface.in_errors, iface.out_errors) ?? 'N/A',
            addPortCounts(iface.in_discards, iface.out_discards) ?? 'N/A',
            iface.mac_address || 'N/A',
          ]),
        ];

        const interfaceSheet = XLSX.utils.aoa_to_sheet(interfaceData);
        interfaceSheet['!cols'] = [
          { wch: 20 },
          { wch: 25 },
          { wch: 12 },
          { wch: 10 },
          { wch: 10 },
          { wch: 15 },
          { wch: 10 },
          { wch: 12 },
          { wch: 18 },
        ];
        XLSX.utils.book_append_sheet(workbook, interfaceSheet, 'Interfaces');
      }

      // Sheet 3: Raw JSON Data (chunked to stay under Excel's 32,767 char/cell limit)
      const rawJson = JSON.stringify(deviceData, null, 2);
      const CHUNK_SIZE = 32000;
      const jsonData = [];
      for (let i = 0; i < rawJson.length; i += CHUNK_SIZE) {
        jsonData.push([
          i === 0 ? 'Complete Device Data (JSON)' : `Part ${Math.floor(i / CHUNK_SIZE) + 1}`,
          rawJson.slice(i, i + CHUNK_SIZE),
        ]);
      }
      const jsonSheet = XLSX.utils.aoa_to_sheet(jsonData);
      jsonSheet['!cols'] = [{ wch: 30 }, { wch: 80 }];
      XLSX.utils.book_append_sheet(workbook, jsonSheet, 'Raw Data');

      const filename = `Device_Report_${decodedDeviceId}_${dayKey(Date.now())}.xlsx`;

      // Download the file
      XLSX.writeFile(workbook, filename);
    } catch (error) {
      console.error('Error exporting to XLSX:', error);
    } finally {
      setIsExporting(false);
    }
  }, [deviceData, decodedDeviceId, decodedCategory]);

  const renderDashboard = () => {
    if (isLoading) {
      return <NetworkMonitoringSkeleton />;
    }

    if (!deviceData || Object.keys(deviceData).length === 0) {
      return (
        <NoDataFound
          title={loadError ? 'Device data could not be loaded' : 'No Device Data Found'}
          description={loadError || `Unable to retrieve telemetry data for the device at ${decodedDeviceId}.`}
          icon="lucide:server-crash"
        />
      );
    }

    switch (decodedCategory) {
      case 'Server & Apps':
        return <ServerDetail data={deviceData} />;
      case 'Network':
        if (activeTab === 'Interface') {
          return <NetworkInterface data={deviceData} />;
        }
        return <NetworkDetail data={deviceData} />;
      case 'Cloud':
        return <CloudDetail data={deviceData} />;
      case 'CCTV':
        return <CCTVDetail data={deviceData} />;
      case 'UPS':
        return <UPSDetail data={deviceData} />;
      default:
        return <ServerDetail data={deviceData} />;
    }
  };

  const tabs = NETWORK_DETAIL_TABS;

  // Format the last updated time safely
  const formatPollTime = (time) => formatDayTime(time, { seconds: true });

  const lastPollTime = formatPollTime(
    deviceData?.last_polled_at ||
    deviceData?.last_updated ||
    deviceData?.timestamp
  );

  return (
    <div className={styles.dashboard}>
      {/* Top Header */}
      <div className={styles.dashboardHeader}>
        <div className={styles.titleSection}>
          <button className={styles.iconBtn} onClick={handleBack}>
            <FiArrowLeft size={20} />
          </button>
          <div className={styles.deviceInfoContainer}>
            <div className={styles.deviceNameWrapper}>
              <span className={styles.deviceName}>
                {deviceData?.device_name ||
                  deviceData?.frontend_data?.identity?.name ||
                  (deviceData?.frontend_data?.identity?.description !== 'none'
                    ? deviceData?.frontend_data?.identity?.description?.substring(0, 30)
                    : null) ||
                  decodedDeviceId}
              </span>
            </div>
            <div className={styles.deviceSubtext}>
              {[
                decodedDeviceId,
                deviceData?.frontend_data?.system_information?.device_type || 'Device',
                deviceData?.frontend_data?.system_information?.device_group,
              ]
                .filter(Boolean)
                .join('  |  ')}
              {deviceData?.frontend_data?.identity?.tags?.map((tag) => (
                <span key={tag} className={styles.deviceTag}>{tag}</span>
              ))}
              {deviceData?.frontend_data?.custom_fields?.map(({ id, name, value }) => (
                <span key={id} className={styles.deviceTag}>{name}: {value}</span>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.headerRightWrapper}>
          {loadError && deviceData && (
            <span className={styles.pollText} style={{ color: 'var(--color-danger)' }} role="alert">
              Refresh failed, the last data is shown
            </span>
          )}
          <span className={styles.pollText}>Last Poll : {lastPollTime}</span>
          <div className={styles.actionsWrapper}>
            <button
              className={styles.iconBtn}
              onClick={fetchDeviceData}
              disabled={isRefreshing}
              title="Refresh Data"
              style={{
                opacity: isRefreshing ? 0.6 : 1,
              }}
            >
              <FiRefreshCw
                size={20}
                style={{
                  animation: isRefreshing ? 'spin 1s linear infinite' : 'none',
                  transition: 'transform 0.3s ease',
                }}
              />
            </button>
            <button
              className={styles.iconBtn}
              onClick={exportToXLSX}
              disabled={isExporting || !deviceData}
              title="Download Report (XLSX)"
              style={{
                opacity: isExporting || !deviceData ? 0.6 : 1,
              }}
            >
              <FiDownload size={20} />
            </button>
            <button
              className={styles.iconBtn}
              onClick={() => {
                if (!document.fullscreenElement) {
                  document.documentElement
                    .requestFullscreen()
                    .catch(console.error);
                } else {
                  document.exitFullscreen();
                }
              }}
              title="Fullscreen"
            >
              <FiMaximize />
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      {decodedCategory === 'Network' && (
        <div className={styles.tabsContainer}>
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => handleTabChange(tab)}
              className={`${styles.tabButton} ${activeTab === tab ? styles.tabButtonActive : ''}`}
              title={`View ${tab} details`}
            >
              {tab}
            </button>
          ))}
        </div>
      )}

      <main className={styles.dashboard_content}>{renderDashboard()}</main>
    </div>
  );
};

export default NetworkMonitoringDetail;
