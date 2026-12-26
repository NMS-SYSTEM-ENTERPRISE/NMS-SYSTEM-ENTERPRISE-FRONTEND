'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@iconify/react';
import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { useLogManagement } from '@/hooks/log-management';
import { formatLogTime, getSeverityIcon, getSeverityStyle, getSourceOptions } from '@/utils/constants/log-management';
import { toast } from 'sonner';

const copyText = async (text, successMessage) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
  } catch {
    toast.error('The browser did not allow copying'); // only possible on https or localhost
  }
};

export const LogManagementEventDetail = () => {
  const { selectedEvent, setSelectedEvent, sources } = useLogManagement();
  if (!selectedEvent) return null;

  const { id, timestamp, severity, source, category, text, eventId, message } = selectedEvent;
  const close = () => setSelectedEvent(null);
  const fields = [
    ['Time', formatLogTime(timestamp)],
    ['Source', getSourceOptions(sources).find(({ value }) => value === source)?.label || source],
    ['Category', category],
    ...(eventId ? [['Event ID', eventId]] : []),
    ['Log ID', id],
  ];
  const allDetails = [...fields, ['Severity', severity], ['Message', text]]
    .map(([label, value]) => `${label}: ${value}`).join('\n');

  return (
    <>
      <div className={sharedStyles.detailOverlay} onClick={close} role="presentation" />
      <aside className={sharedStyles.detailSidebar} role="dialog" aria-label="Log details">
        <div className={sharedStyles.detailSidebarHeader}>
          <div className={sharedStyles.detailSidebarTitle}>
            <div className={sharedStyles.detailTitleIcon}>
              <Icon icon="mdi:format-list-bulleted-type" width={18} />
            </div>
            <h2 className={sharedStyles.detailTitle}>Log Details</h2>
          </div>
          <Button variant="ghost" size="icon" className={sharedStyles.detailSidebarClose} onClick={close} title="Close">
            <Icon icon="mdi:close" width={20} height={20} />
          </Button>
        </div>

        <div className={sharedStyles.detailSidebarBody}>
          <div className={sharedStyles.detailActionBar}>
            <div className={sharedStyles.detailSeverityCard} style={getSeverityStyle(severity)}>
              <Icon icon={getSeverityIcon(severity)} width={20} />
              <span className={sharedStyles.severityValue}>{severity}</span>
            </div>
            <div className={sharedStyles.detailQuickActions}>
              <Button
                variant="ghost"
                size="icon"
                className={sharedStyles.miniActionBtn}
                onClick={() => copyText(text, 'Message copied')}
                title="Copy Message"
              >
                <Icon icon="mdi:content-copy" width={16} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={sharedStyles.miniActionBtn}
                onClick={() => copyText(allDetails, 'All details copied')}
                title="Copy All Details"
              >
                <Icon icon="mdi:clipboard-text-outline" width={16} />
              </Button>
            </div>
          </div>

          <div className={sharedStyles.metadataCard}>
            {fields.map(([label, value]) => (
              <div key={label} className={sharedStyles.metaRow}>
                <span className={sharedStyles.metaLabel}>{label}</span>
                <span className={sharedStyles.metaValueText}>{value}</span>
              </div>
            ))}
          </div>

          <div className={sharedStyles.detailSection}>
            <div className={sharedStyles.detailHeaderSmall}>
              <Icon icon="mdi:text-box-outline" width={16} />
              <span>Message</span>
            </div>
            <pre className={sharedStyles.messageBox}>{text}</pre>
          </div>

          {message !== text && (
            <div className={sharedStyles.detailSection}>
              <div className={sharedStyles.detailHeaderSmall}>
                <Icon icon="mdi:text-box-outline" width={16} />
                <span>As Received From the Device</span>
              </div>
              <pre className={sharedStyles.messageBox}>{message}</pre>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
