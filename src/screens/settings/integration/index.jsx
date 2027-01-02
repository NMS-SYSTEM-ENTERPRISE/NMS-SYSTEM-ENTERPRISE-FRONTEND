'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { SwitchOffModal } from '@/components/features/settings/shared/switch-off';
import { ActionCell } from '@/components/ui/action-cell';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import {
  deleteWebhookApi,
  getWebhooksApi,
  saveWebhookApi,
  testWebhookApi,
} from '@/networking/settings/integration-apis';
import { formatDayTime } from '@/utils/time';
import { useState } from 'react';
import { LogListPage } from '../log/log-list-page';
import { useLogItems } from '../log/use-log-items';
import styles from '../shared-settings-styles.module.css';
import localStyles from '../snmp-trap/styles.module.css';
import {
  FORMAT_OPTIONS,
  SEVERITY_OPTIONS,
  WEBHOOK_OFF_EFFECT,
  WebhookForm,
} from './webhook-form';

const REFRESH_MS = 60000;
const COLUMNS = [
  { key: 'name', label: 'Name', width: '18%' },
  { key: 'status', label: 'Status', width: '18%' },
  { key: 'address', label: 'Send To', width: '18%' },
  { key: 'lowest_severity', label: 'Alerts', width: '150px' },
  { key: 'sent_count', label: 'Sent', width: '140px' },
  { key: 'actions', label: 'Actions', align: 'right', width: '170px' },
];
const LABELS = {
  button: 'Create Webhook',
  search: 'Search name or address',
  emptyTitle: 'No webhooks yet',
  emptyMessage:
    'Create one to send alerts to Microsoft Teams, Slack or your ticket system.',
};

const getLabel = (options, value) =>
  options.find((option) => option.value === value)?.label || value;

const IntegrationSettings = () => {
  const { data, loadError, isBusy, load, change } = useLogItems(
    getWebhooksApi,
    REFRESH_MS
  );
  const [openForm, setOpenForm] = useState(null); // { webhook }, null for a new one
  const [webhookToSwitchOff, setWebhookToSwitchOff] = useState(null);
  const [webhookToDelete, setWebhookToDelete] = useState(null);

  if (!data) return <LoadError text={loadError} />;

  const handleSaved = () => {
    setOpenForm(null);
    load();
  };
  const handleSwitch = async (webhook, isEnabled) => {
    setWebhookToSwitchOff(null);
    const { name, format, lowest_severity, use_proxy_server } = webhook;
    await change(() =>
      saveWebhookApi(webhook.id, {
        name,
        format,
        lowest_severity,
        use_proxy_server,
        is_enabled: isEnabled,
      })
    );
  };
  const handleDelete = async () => {
    setWebhookToDelete(null);
    await change(() => deleteWebhookApi(webhookToDelete.id));
  };

  const renderStatus = ({ is_enabled, last_error, last_error_at }) => {
    if (!is_enabled) return <Badge variant="neutral">Switched off</Badge>;
    if (!last_error) return <Badge variant="success">On</Badge>;
    return (
      <>
        <Badge variant="danger">Not sending</Badge>
        <p className={styles.pageDescription}>
          {last_error} ({formatDayTime(last_error_at)})
        </p>
      </>
    );
  };

  const renderCell = (webhook, { key }) => {
    switch (key) {
      case 'name':
        return <span className={styles.table_name}>{webhook.name}</span>;
      case 'status':
        return renderStatus(webhook);
      case 'address':
        return (
          <>
            {getLabel(FORMAT_OPTIONS, webhook.format)}
            <p className={`${styles.pageDescription} ${localStyles.oid}`}>
              {webhook.address || 'Type the address again'}
            </p>
          </>
        );
      case 'lowest_severity':
        return getLabel(SEVERITY_OPTIONS, webhook.lowest_severity);
      case 'sent_count':
        return (
          <>
            {webhook.sent_count.toLocaleString()}
            {webhook.last_sent_at && (
              <p className={styles.pageDescription}>
                Last: {formatDayTime(webhook.last_sent_at)}
              </p>
            )}
          </>
        );
      case 'actions':
        return (
          <ActionCell
            actions={[
              {
                icon: 'mdi:send',
                title: 'Send a test message',
                onClick: () => change(() => testWebhookApi(webhook.id)),
                disabled: isBusy,
              },
              {
                icon: webhook.is_enabled ? 'mdi:pause' : 'mdi:play',
                title: webhook.is_enabled ? 'Switch off' : 'Switch on',
                onClick: () =>
                  webhook.is_enabled
                    ? setWebhookToSwitchOff(webhook)
                    : handleSwitch(webhook, true),
                disabled: isBusy,
              },
              {
                icon: 'mdi:pencil',
                title: 'Edit',
                variant: 'primary',
                onClick: () => setOpenForm({ webhook }),
                disabled: isBusy,
              },
              {
                icon: 'mdi:trash-can-outline',
                title: 'Delete',
                variant: 'danger',
                onClick: () => setWebhookToDelete(webhook),
                disabled: isBusy,
              },
            ]}
          />
        );
      default:
        return webhook[key];
    }
  };

  return (
    <LogListPage
      loadError={loadError}
      title="Integration"
      description="Sends the alerts of this NMS to another system when they open, get worse and close."
      labels={LABELS}
      onCreate={() => setOpenForm({ webhook: null })}
      items={data.items}
      columns={COLUMNS}
      getKey={(webhook) => webhook.id}
      renderCell={renderCell}
      getSearchTexts={({ name, address }) => [name, address]}
      note="Only alerts that open after a webhook was created are sent. When the other system does not answer, the NMS tries again for one hour. Mail, SMS, traps and logs have their own pages in Settings."
    >
      {openForm && (
        <WebhookForm
          webhook={openForm.webhook}
          onSaved={handleSaved}
          onClose={() => setOpenForm(null)}
        />
      )}
      {webhookToSwitchOff && (
        <SwitchOffModal
          itemName={webhookToSwitchOff.name}
          effect={WEBHOOK_OFF_EFFECT}
          onConfirm={() => handleSwitch(webhookToSwitchOff, false)}
          onClose={() => setWebhookToSwitchOff(null)}
        />
      )}
      {webhookToDelete && (
        <DeleteConfirmationModal
          isOpen
          onClose={() => setWebhookToDelete(null)}
          onConfirm={handleDelete}
          itemName={webhookToDelete.name}
          itemType="Webhook"
          warningText="The other system gets no more alerts, also not the end of the open ones. The webhook can be restored from the Recycle Bin."
        />
      )}
    </LogListPage>
  );
};

export default IntegrationSettings;
