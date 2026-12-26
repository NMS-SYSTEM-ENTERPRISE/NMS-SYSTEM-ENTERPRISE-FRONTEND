'use client';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import styles from './styles.module.css';

import { toast } from 'sonner';
import { useAudit } from '@/hooks/audit';
import { copyToClipboard } from '@/utils/copyToClipboard';
import { formatDayTime } from '@/utils/time';

const REFRESH_INTERVALS = [
  { value: '10', label: '10 seconds' },
  { value: '30', label: '30 seconds' },
  { value: '60', label: '1 minute' },
  { value: '300', label: '5 minutes' },
];

const COLUMNS = [
  { label: 'Timestamp', key: 'timestamp' },
  { label: 'Module', key: 'module' },
  { label: 'Operation', key: 'operationType' },
  { label: 'User', key: 'user' },
  { label: 'Remote IP', key: 'remoteIp' },
  { label: 'Message', key: 'message' },
  { label: 'Status', key: 'status' },
];

// A text that starts like a formula must not run when the file is opened in Excel
const formatCsvCell = (value) => `"${String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

const buildCsv = (events) =>
  [COLUMNS.map((c) => c.label).join(','), ...events.map((e) => COLUMNS.map((c) => formatCsvCell(e[c.key])).join(','))].join('\n');

const downloadFile = (content, type, extension) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `activity-logs-export.${extension}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

/** The browser prints the table to PDF. Cells are set as text: a typed login name can contain HTML. */
const printEvents = (printWindow, events, period) => {
  const doc = printWindow.document;
  doc.title = 'Activity Logs Export';
  const style = doc.createElement('style');
  style.textContent = `body { font-family: sans-serif; } table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #ddd; padding: 6px; text-align: left; } th { background: #f2f2f2; }`;
  doc.head.appendChild(style);
  const heading = doc.createElement('h2');
  heading.textContent = `Activity Logs Report (${events.length} entries)${period && `, ${period}`}`;
  const table = doc.createElement('table');
  const head = table.createTHead().insertRow();
  COLUMNS.forEach((c) => {
    const th = doc.createElement('th');
    th.textContent = c.label;
    head.appendChild(th);
  });
  const body = table.createTBody();
  events.forEach((e) => {
    const row = body.insertRow();
    COLUMNS.forEach((c) => { row.insertCell().textContent = e[c.key] ?? ''; });
  });
  doc.body.replaceChildren(heading, table);
  printWindow.print();
};

export const AuditActionSidebar = ({ isOpen, onClose, activeTab = 'details' }) => {
  const { selectedEvent, totalEvents, fetchAuditLogs, fetchAllAuditEvents, startTime, endTime } = useAudit();
  const [currentTab, setCurrentTab] = useState(activeTab);
  const [exportFormat, setExportFormat] = useState('csv');
  const [isExporting, setIsExporting] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState('30');

  useEffect(() => {
    if (isOpen) {
      setCurrentTab(activeTab);
    }
  }, [isOpen, activeTab]);

  // Goes on while the panel is closed, until the user leaves Activity Logs
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => fetchAuditLogs({ quiet: true }), Number(refreshInterval) * 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, refreshInterval, fetchAuditLogs]);

  if (!isOpen) return null;

  const period = startTime ? `${formatDayTime(startTime)} - ${formatDayTime(endTime)}` : '';

  const processAllEvents = async (action) => {
    setIsExporting(true);
    try {
      const events = await fetchAllAuditEvents();
      await action(events);
    } catch (err) {
      console.error('Export error', err);
      toast.error('Failed to export audit logs');
      throw err;
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopy = () => processAllEvents(async (events) => {
    if (await copyToClipboard(JSON.stringify(events, null, 2))) toast.success(`${events.length} audit logs copied`);
    else toast.error('The browser did not allow copying');
  }).catch(() => {});

  const handleExport = () => {
    // Opened at the click: later the browser would block it as a pop-up
    const printWindow = exportFormat === 'pdf' ? window.open('', '_blank') : null;
    if (exportFormat === 'pdf' && !printWindow) {
      toast.error('The browser blocked the print window');
      return;
    }
    processAllEvents((events) => {
      if (printWindow) printEvents(printWindow, events, period);
      else if (exportFormat === 'json') downloadFile(JSON.stringify(events, null, 2), 'application/json', 'json');
      else downloadFile(`\uFEFF${buildCsv(events)}`, 'text/csv;charset=utf-8', 'csv');
      toast.success(`${events.length} audit logs exported as ${exportFormat.toUpperCase()}`);
    }).catch(() => printWindow?.close());
  };

  const handleRefresh = async () => {
    const isLoaded = await fetchAuditLogs({ quiet: true });
    if (isLoaded) toast.success('Audit logs refreshed');
    else if (isLoaded === false) toast.error('Failed to refresh audit logs');
  };

  return (
    <div className={styles.sidebarOverlay} onClick={onClose} role="presentation">
      <div
        className={styles.sidebar}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Audit actions"
      >
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <Icon icon="mdi:cog" width={24} height={24} className={styles.headerIcon} />
            <h2>Audit Actions</h2>
          </div>
          <Button variant="ghost" size="icon" className={styles.closeBtn} onClick={onClose}>
            <Icon icon="mdi:close" width={24} height={24} />
          </Button>
        </div>

        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tab} ${currentTab === 'details' ? styles.tabActive : ''}`}
            onClick={() => setCurrentTab('details')}
          >
            Details
          </button>
          <button
            type="button"
            className={`${styles.tab} ${currentTab === 'export' ? styles.tabActive : ''}`}
            onClick={() => setCurrentTab('export')}
          >
            Export
          </button>
          <button
            type="button"
            className={`${styles.tab} ${currentTab === 'settings' ? styles.tabActive : ''}`}
            onClick={() => setCurrentTab('settings')}
          >
            Settings
          </button>
        </div>

        <div className={styles.content}>
          {currentTab === 'details' && (
            <div className={styles.section}>
              <h3>Event Details</h3>
              {!selectedEvent ? (
                <>
                  <p className={styles.description}>
                    Select an audit log from the table to view detailed information here.
                  </p>
                  <div className={styles.emptyState}>
                    <Icon icon="mdi:file-document-outline" width={48} height={48} />
                    <span>No audit log selected</span>
                  </div>
                </>
              ) : (
                <div className={styles.detailsGrid}>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>TIMESTAMP</span>
                    <span className={styles.detailValue}>{selectedEvent.timestamp}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>MODULE</span>
                    <span className={styles.detailValue}>{selectedEvent.module}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>OPERATION</span>
                    <span className={styles.detailValue}>{selectedEvent.operationType}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>USER</span>
                    <span className={styles.detailValue}>{selectedEvent.user}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>REMOTE IP</span>
                    <span className={styles.detailValue}>{selectedEvent.remoteIp}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>STATUS</span>
                    <span className={styles.detailValue}>{selectedEvent.statusText}</span>
                  </div>
                  <div className={styles.detailItemFull}>
                    <span className={styles.detailLabel}>MESSAGE</span>
                    <span className={styles.detailValueBox}>{selectedEvent.message}</span>
                  </div>
                  {selectedEvent.details && Object.keys(selectedEvent.details).length > 0 && (
                    <div className={styles.detailItemFull}>
                      <span className={styles.detailLabel}>ADDITIONAL DATA</span>
                      <pre className={styles.codeBox}>
                        {JSON.stringify(selectedEvent.details, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {currentTab === 'export' && (
            <div className={styles.section}>
              <h3>Export Report</h3>
              <div className={styles.formGroup}>
                <label>Format</label>
                <div className={styles.radioGroup}>
                  <label className={styles.radioLabel}>
                    <input
                      type="radio"
                      name="format"
                      checked={exportFormat === 'csv'}
                      onChange={() => setExportFormat('csv')}
                    />
                    CSV
                  </label>
                  <label className={styles.radioLabel}>
                    <input
                      type="radio"
                      name="format"
                      checked={exportFormat === 'pdf'}
                      onChange={() => setExportFormat('pdf')}
                    />
                    PDF
                  </label>
                  <label className={styles.radioLabel}>
                    <input
                      type="radio"
                      name="format"
                      checked={exportFormat === 'json'}
                      onChange={() => setExportFormat('json')}
                    />
                    JSON
                  </label>
                </div>
              </div>

              <div className={styles.formGroup}>
                <label>Data Range</label>
                <div className={styles.infoBox}>All {totalEvents} entries that match the filters{period && `, ${period}`}</div>
              </div>

              <Button className={styles.primaryBtn} onClick={handleExport} disabled={isExporting || totalEvents === 0}>
                <Icon icon="mdi:download" width={18} height={18} />
                {isExporting ? 'Preparing...' : 'Download Report'}
              </Button>

              <div className={styles.divider} />

              <h3>Clipboard</h3>
              <Button variant="secondary" className={styles.secondaryBtn} onClick={handleCopy}
                disabled={isExporting || totalEvents === 0}>
                <Icon icon="mdi:content-copy" width={18} height={18} />
                Copy All to Clipboard
              </Button>
            </div>
          )}

          {currentTab === 'settings' && (
            <div className={styles.section}>
              <h3>Data Refresh</h3>
              <div className={styles.formGroup}>
                <Checkbox
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  label="Enable Auto-refresh"
                />
              </div>

              {autoRefresh && (
                <div className={styles.formGroup}>
                  <label>Refresh Interval</label>
                  <SelectComponent
                    value={refreshInterval}
                    onChange={(e) => setRefreshInterval(e.target.value)}
                    options={REFRESH_INTERVALS}
                    isClearable={false}
                  />
                </div>
              )}

              <Button
                variant="secondary"
                className={styles.secondaryBtn}
                onClick={handleRefresh}
              >
                <Icon icon="mdi:refresh" width={18} height={18} />
                Refresh Now
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
