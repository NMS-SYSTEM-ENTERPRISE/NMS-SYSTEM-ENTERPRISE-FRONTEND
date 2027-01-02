'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { licenseInfoApiService } from '@/services/license-info-api';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { formatTimesInText } from '@/utils/time';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import styles from '@/components/features/settings/license-info/styles.module.css';
import { StatusBadge, UsageMeter } from '@/components/features/settings/license-info/common';
import { apiError, formatDate, formatDateTime, formatLicenseDay } from '@/components/features/settings/license-info/utils';

const USAGE = [
  { key: 'devices', label: 'Devices', icon: 'mdi:router-network' },
  { key: 'users', label: 'Users / logins', icon: 'mdi:account-multiple-outline' },
  { key: 'client_pcs', label: 'Client PCs signed in', icon: 'mdi:monitor-account' },
  { key: 'concurrent_sessions', label: 'Concurrent sessions', icon: 'mdi:account-clock-outline' },
];
const STATUS_TEXT = {
  TRIAL: 'Free trial',
  ACTIVE: 'License active',
  GRACE: 'License expired — grace period',
  READ_ONLY: 'License expired — read-only',
  TRIAL_ENDED: 'Free trial ended',
};

const Detail = ({ label, children }) => (
  <div className={styles.detailItem}>
    <span className={styles.detailLabel}>{label}</span>
    <div className={styles.detailValue}>{children ?? '—'}</div>
  </div>
);

/** Settings › License on a client server: this server's license, limits with usage, and modules. */
export const LicenseInfoContent = () => {
  const { status, isCentral, refresh: refreshStatus } = useDeploymentMode();
  const isAdmin = useIsAdmin();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [installing, setInstalling] = useState(false);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError('');
      try {
        const [data] = await Promise.all([licenseInfoApiService.getInfo(force), force ? refreshStatus() : null]);
        setInfo(data);
        if (force) toast.success('License verified');
      } catch (err) {
        setError(apiError(err, 'Could not load the license details'));
      } finally {
        setLoading(false);
      }
    },
    [refreshStatus]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const installNewKey = async () => {
    setInstalling(true);
    try {
      const res = await licenseInfoApiService.installKey(newKey);
      toast.success(`License imported: valid until ${formatLicenseDay(res.valid_until)}`);
      setNewKey('');
      setNewKeyName('');
      load(true);
    } catch (err) {
      toast.error(apiError(err, 'The license could not be imported'));
    } finally {
      setInstalling(false);
    }
  };

  const active = info ? info.active : status?.active;
  const canChange = isAdmin || !(active && status?.activated); // like the API: once licensed, only administrators
  const message = formatTimesInText(info?.message || status?.message);
  const daysLeft = info?.days_remaining ?? status?.days_remaining;
  const licStatus = info?.status || status?.status;
  const trial = info?.trial || status?.trial;
  const isTrial = licStatus === 'TRIAL';
  const formatValidity = isTrial ? formatDate : formatLicenseDay;
  const expired = licStatus === 'GRACE' || licStatus === 'READ_ONLY';
  const enabledModules = (info?.modules || []).filter((m) => m.enabled).length;

  if (isCentral || info?.enforced === false) {
    return (
      <div className={sharedStyles.mainContent}>
        <div className={sharedStyles.formPageContent}>
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>License</h1>
            <p className={styles.subtitle}>This is SNR's own server: license limits are not enforced here. Client licenses are managed in the SNR License Portal.</p>
          </div>
          <div className={styles.infoNote}>
            <Icon icon="mdi:information-outline" width={18} style={{ flexShrink: 0 }} />
            <span>Customer licenses are issued with the SNR License Generator; Settings › Licenses shows the records.</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={sharedStyles.mainContent}>
      <div className={sharedStyles.formPageContent}>
        <div className={styles.pageHeader}>
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>License</h1>
            <p className={styles.subtitle}>The license of this server (license.lic from SNR), verified on this server.</p>
          </div>
          <Button variant="secondary" onClick={() => load(true)} disabled={loading}>
            <span className={styles.btnIconLabel}>
              <Icon icon="mdi:refresh" width={16} />
              {loading ? 'Checking…' : 'Check now'}
            </span>
          </Button>
        </div>

        {/* Status */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.keyRow}>
              <Icon
                icon={isTrial ? 'mdi:timer-sand' : active && !expired ? 'mdi:shield-check' : 'mdi:shield-alert'}
                width={28}
                style={{ color: active && !expired ? (isTrial ? 'var(--color-warning)' : 'var(--color-success)') : 'var(--color-danger)' }}
              />
              <div className={styles.cellStack}>
                <span className={styles.cellPrimary} style={{ fontSize: 'var(--font-lg)' }}>
                  {active == null ? 'Checking license…' : STATUS_TEXT[licStatus] || (active ? 'License active' : 'License not valid')}
                </span>
                <span className={styles.cellMuted}>
                  {isTrial
                    ? `${trial?.days_remaining} day(s) left — until ${formatDateTime(trial?.ends_at)}`
                    : active && !expired && daysLeft != null
                      ? `${daysLeft} days remaining`
                      : message || ' '}
                </span>
              </div>
            </div>
            {licStatus && <StatusBadge status={active ? licStatus : 'EXPIRED'} label={active ? undefined : 'Not valid'} />}
          </div>
          {(!active || expired || isTrial || info?.warning) && message && (
            <div className={!active || expired ? styles.formError : styles.infoNote}>
              {message}{' '}
              {canChange && (
                <Link href="/setup" className={styles.link}>
                  {isTrial || !active ? 'Activate' : 'Request a renewal'}
                </Link>
              )}
            </div>
          )}
          <div className={styles.detailGrid}>
            <Detail label="Organization">
              {info?.organization ? (
                <span className={styles.keyRow}>
                  <span className={styles.codeTag}>{info.organization.code}</span> {info.organization.name}
                </span>
              ) : (
                status?.organization_code
              )}
            </Detail>
            <Detail label="Site">{info?.organization?.site}</Detail>
            <Detail label="Hardware ID">{info?.hardware_id ? <span className={styles.code}>{info.hardware_id}</span> : null}</Detail>
            <Detail label="Servers on this license">
              {info?.servers_allowed ? `${info.servers_listed} of ${info.servers_allowed} in use` : null}
            </Detail>
            <Detail label="Valid from">{formatValidity(info?.valid_from)}</Detail>
            <Detail label="Valid until">{formatValidity(info?.valid_until || status?.valid_until)}</Detail>
            <Detail label="Session idle timeout">
              {info?.session_idle_timeout_minutes ? `${info.session_idle_timeout_minutes} min` : '—'}
            </Detail>
            <Detail label="Last checked">{formatDateTime(info?.checked_at)}</Detail>
            <Detail label="Installation">{info?.installation_id ? <span className={styles.code}>{info.installation_id}</span> : null}</Detail>
            <Detail label="License ID">{info?.license_id ? <span className={styles.code}>{info.license_id}</span> : null}</Detail>
            <Detail label="License imported">{formatDateTime(info?.installed_at)}</Detail>
            <Detail label="License agreement">
              {info?.agreement?.version
                ? `v${info.agreement.version} accepted by ${info.agreement.accepted_by || '—'} on ${formatDate(info.agreement.accepted_at)}`
                : '—'}
            </Detail>
          </div>
        </div>

        {error && <div className={styles.formError}>{error}</div>}

        {/* Renewal: install a new key from SNR (same server) */}
        {canChange && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h4 className={styles.sectionTitle}>Import license</h4>
              <Link href="/setup" className={styles.link}>
                Request a new license / renewal
              </Link>
            </div>
            <p className={styles.cellMuted} style={{ margin: 0 }}>
              For a renewal, more devices/users/client PCs or other modules, send a new request; SNR emails a new license.lic
              for this server ({info?.hardware_id || '—'}). Import it here.
            </p>
            <label className={styles.keyRow} style={{ cursor: 'pointer', gap: 8 }}>
              <Icon icon="mdi:file-upload-outline" width={18} />
              <span className={styles.link}>{newKeyName || 'Choose license.lic…'}</span>
              <input
                type="file"
                accept=".lic,text/plain"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  if (file.size > 50000) {
                    toast.error('This file is too large for a license.lic (more than 50 KB). Choose the file from SNR.');
                    return;
                  }
                  setNewKeyName(file.name);
                  setNewKey(await file.text());
                }}
              />
            </label>
            <textarea
              className={clsx(styles.textarea, styles.code)}
              rows={3}
              spellCheck={false}
              placeholder="…or paste the content of license.lic"
              value={newKey}
              onChange={(e) => {
                setNewKey(e.target.value);
                setNewKeyName('');
              }}
            />
            <div className={styles.formFooter}>
              <Button variant="primary" onClick={installNewKey} disabled={installing || newKey.trim().length < 20}>
                {installing ? 'Checking…' : 'Import license'}
              </Button>
            </div>
          </div>
        )}

        {/* Usage */}
        {info?.usage && (
          <div className={styles.card}>
            <h4 className={styles.sectionTitle}>Usage</h4>
            <div className={styles.grid4}>
              {USAGE.filter((u) => info.usage[u.key]).map((u) => {
                const v = info.usage[u.key] || {};
                return (
                  <div key={u.key} className={styles.summaryBox} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <span className={styles.keyRow}>
                      <Icon icon={u.icon} width={18} />
                      <span className={styles.cellPrimary}>{u.label}</span>
                    </span>
                    <UsageMeter used={v.used || 0} max={v.max} />
                    <span className={styles.cellMuted} style={v.limit_reached ? { color: 'var(--color-warning)' } : undefined}>
                      {v.max == null ? 'Unlimited' : v.limit_reached ? 'Limit reached' : `${v.available} available`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Modules */}
        {info?.modules?.length > 0 && (
          <div className={styles.card}>
            <h4 className={styles.sectionTitle}>
              Modules · {enabledModules}/{info.modules.length} included
            </h4>
            <div className={styles.moduleGrid}>
              {info.modules.map((m) => (
                <div key={m.key} className={clsx(styles.moduleItem, !m.enabled && styles.moduleItemOff)}>
                  <span>{m.label}</span>
                  <Icon
                    icon={m.enabled ? 'mdi:check-circle' : 'mdi:lock-outline'}
                    width={18}
                    style={{ color: m.enabled ? 'var(--color-success)' : 'var(--color-text-muted)' }}
                    title={m.enabled ? 'Included' : 'Not included in your license'}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
