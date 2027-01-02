'use client';

import { LoadError, RefreshError } from '@/components/features/settings/shared/load-error';
import { SwitchOffModal } from '@/components/features/settings/shared/switch-off';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getLogGeneralApi,
  updateLogGeneralApi,
} from '@/networking/settings/log-setting-apis';
import { formatDayTime } from '@/utils/time';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { LEVEL_OPTIONS } from '../log/severity-levels';
import styles from '../shared-settings-styles.module.css';
import localStyles from '../snmp-trap/styles.module.css';

const REFRESH_MS = 30000;
const ALERT_LEVELS = LEVEL_OPTIONS.filter(({ value }) =>
  ['critical', 'error', 'warning'].includes(value)
);
const mapSettingsToForm = (settings) => ({
  is_alert_enabled: settings.is_alert_enabled,
  alert_severity: settings.alert_severity,
  alert_count: String(settings.alert_count),
});
const isCount = (value) => /^\d+$/.test(value) && value >= 1 && value <= 100000;

const LogSettings = () => {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  const loadSettings = useCallback(
    () =>
      getLogGeneralApi()
        .then(({ data }) => {
          setLoadError('');
          setSettings(data);
          setForm((prev) => prev || mapSettingsToForm(data)); // a refresh keeps what is being typed
        })
        .catch((error) =>
          setLoadError(error?.detail || error?.message || 'Please try again.')
        ),
    []
  );
  useEffect(() => {
    loadSettings();
    const timer = setInterval(loadSettings, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadSettings]);

  if (!form) return <LoadError text={loadError} />;

  const hasChanges =
    JSON.stringify(form) !== JSON.stringify(mapSettingsToForm(settings));
  const setField = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleAlertSwitch = (isOn) => {
    setField('is_alert_enabled', isOn);
    // The number is hidden while the alerts are off: a wrong one there would block the save
    if (!isOn) setField('alert_count', String(settings.alert_count));
  };

  const handleSave = async () => {
    setIsConfirming(false);
    const saved = await run('save', () =>
      updateLogGeneralApi({ ...form, alert_count: Number(form.alert_count) })
    );
    if (!saved) return;
    setSettings(saved);
    setForm(mapSettingsToForm(saved));
    showSuccess('Log settings saved. Alerts follow them within a minute.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Log Settings</h2>
            <p className={styles.pageDescription}>
              The syslog receiver of this NMS, and when a log message opens an
              alert.
            </p>
          </div>
        </div>
        <RefreshError text={loadError} />

        <div className={styles.settingsFormPanel}>
          <div className={styles.settingsSection}>
            <h3 className={localStyles.sectionTitle}>Now</h3>
            <div className={localStyles.status}>
              <div>
                {settings.is_running ? (
                  <Badge variant="success">Listening</Badge>
                ) : (
                  <Badge variant="warning">No report</Badge>
                )}
                <p className={styles.pageDescription}>
                  {settings.is_running
                    ? `UDP port ${settings.ports.join(' and ')}`
                    : 'The syslog receiver does not report. Restart the NMS worker.'}
                </p>
              </div>
              <div>
                <strong>Last message from a device</strong>
                <p className={styles.pageDescription}>
                  {settings.last_received_at
                    ? formatDayTime(settings.last_received_at, { seconds: true })
                    : 'None yet'}
                </p>
              </div>
              <div>
                <strong>
                  Not stored: {settings.skipped_count.toLocaleString()}
                </strong>
                <p className={styles.pageDescription}>
                  Less severe than their{' '}
                  <Link className={styles.linkBlue} href="/settings/log/collection-profile">
                    Collection Profile
                  </Link>{' '}
                  allows
                </p>
              </div>
              <div>
                <strong>Kept for {settings.log_raw_days} days</strong>
                <p className={styles.pageDescription}>
                  {settings.is_auto_delete_on
                    ? 'Then deleted. '
                    : 'Automatic deletion is off. '}
                  <Link className={styles.linkBlue} href="/settings/system/data-retention">
                    Data Retention
                  </Link>
                </p>
              </div>
            </div>
          </div>

          <div className={styles.settingsSection}>
            <h3 className={localStyles.sectionTitle}>Alerts</h3>
            <div className={styles.formGrid}>
              <FormField label="Open alerts for log messages">
                <ToggleSwitch
                  checked={form.is_alert_enabled}
                  onChange={handleAlertSwitch}
                  disabled={!!busy}
                  showInlineLabel
                />
              </FormField>
              {form.is_alert_enabled && (
                <>
                  <FormField label="Severity" required>
                    <SelectComponent
                      value={form.alert_severity}
                      onChange={(e) => setField('alert_severity', e.target.value)}
                      options={ALERT_LEVELS}
                      isClearable={false}
                      isSearchable={false}
                      isDisabled={!!busy}
                    />
                  </FormField>
                  <FormField
                    label="Messages within an hour"
                    required
                    helpText="So many messages of one severity from one device open the alert. 1 = the first one."
                  >
                    <Input
                      type="text"
                      value={form.alert_count}
                      onChange={(e) => setField('alert_count', e.target.value)}
                      error={!isCount(form.alert_count) && 'A number from 1 to 100000'}
                      disabled={!!busy}
                    />
                  </FormField>
                </>
              )}
            </div>
            <p className={`${styles.pageDescription} ${localStyles.note}`}>
              A device has one alert for each severity. It closes by itself when
              the number within the last hour is lower again. Messages that are
              not stored open no alert.
            </p>
          </div>
        </div>

        <div className={styles.actionButtons}>
          <Button
            variant="secondary"
            onClick={() => setForm(mapSettingsToForm(settings))}
            disabled={!!busy || !hasChanges}
          >
            Undo changes
          </Button>
          <Button
            variant="cyan"
            onClick={() =>
              settings.is_alert_enabled && !form.is_alert_enabled
                ? setIsConfirming(true)
                : handleSave()
            }
            disabled={!!busy || !hasChanges || !isCount(form.alert_count)}
          >
            {busy ? 'Saving…' : 'Save Settings'}
          </Button>
        </div>
      </div>

      {isConfirming && (
        <SwitchOffModal
          itemName="Alerts for log messages"
          effect="You get no alert when a device reports an error in its log. Log alerts that are open now are closed. The messages are still stored."
          onConfirm={handleSave}
          onClose={() => setIsConfirming(false)}
        />
      )}
    </div>
  );
};

export default LogSettings;
