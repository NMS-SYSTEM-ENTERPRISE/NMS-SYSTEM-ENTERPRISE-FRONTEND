'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { licenseInfoApiService } from '@/services/license-info-api';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import styles from '@/components/features/settings/multi-tenant/styles.module.css';
import { StatusBadge, UsageMeter } from '@/components/features/settings/multi-tenant/common';
import { apiError, formatDate, formatDateTime } from '@/components/features/settings/multi-tenant/utils';

const USAGE = [
  { key: 'devices', label: 'Devices', icon: 'mdi:router-network' },
  { key: 'users', label: 'Users', icon: 'mdi:account-multiple-outline' },
  { key: 'concurrent_sessions', label: 'Concurrent sessions', icon: 'mdi:monitor-account' },
  { key: 'installations', label: 'Installations', icon: 'mdi:server-network' },
];

const Detail = ({ label, children }) => (
  <div className={styles.detailItem}>
    <span className={styles.detailLabel}>{label}</span>
    <div className={styles.detailValue}>{children ?? '—'}</div>
  </div>
);

/** Settings › License on a client server: this server's license, limits with usage, and modules. */
export const LicenseInfoContent = () => {
  const { status, isCentral, refresh: refreshStatus } = useDeploymentMode();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError('');
      try {
        const [data] = await Promise.all([licenseInfoApiService.getInfo(force), force ? refreshStatus() : null]);
        setInfo(data);
        if (force) toast.success('License reloaded from the management server');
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

  const active = info ? info.active : status?.active;
  const message = info?.message || status?.message;
  const daysLeft = info?.days_remaining ?? status?.days_remaining;
  const enabledModules = (info?.modules || []).filter((m) => m.enabled).length;

  if (isCentral || info?.enforced === false) {
    return (
      <div className={sharedStyles.mainContent}>
        <div className={sharedStyles.formPageContent}>
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>License</h1>
            <p className={styles.subtitle}>This is the management server: license limits are not enforced here.</p>
          </div>
          <div className={styles.infoNote}>
            <Icon icon="mdi:information-outline" width={18} style={{ flexShrink: 0 }} />
            <span>Client licenses are managed in Settings › Multi-Tenant Management › Licenses.</span>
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
            <p className={styles.subtitle}>The license of this server, issued by your NMS administrator.</p>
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
                icon={active ? 'mdi:shield-check' : 'mdi:shield-alert'}
                width={28}
                style={{ color: active ? 'var(--color-success)' : 'var(--color-danger)' }}
              />
              <div className={styles.cellStack}>
                <span className={styles.cellPrimary} style={{ fontSize: 'var(--font-lg)' }}>
                  {active == null ? 'Checking license…' : active ? 'License active' : 'License not valid'}
                </span>
                <span className={styles.cellMuted}>
                  {active && daysLeft != null ? `${daysLeft} days remaining` : message || ' '}
                </span>
              </div>
            </div>
            {info?.status && <StatusBadge status={active ? info.status : 'EXPIRED'} label={active ? undefined : 'Not valid'} />}
          </div>
          {!active && message && (
            <div className={styles.formError}>
              {message}
            </div>
          )}
          {active && daysLeft != null && daysLeft <= 30 && (
            <div className={styles.infoNote} style={{ borderColor: 'var(--color-warning)' }}>
              <Icon icon="mdi:calendar-alert" width={18} style={{ color: 'var(--color-warning)', flexShrink: 0 }} />
              <span>The license expires in {daysLeft} days. Contact your administrator to renew it.</span>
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
            <Detail label="License key">
              <span className={styles.code}>{info?.license_key || '—'}</span>
            </Detail>
            <Detail label="Valid from">{formatDate(info?.valid_from)}</Detail>
            <Detail label="Valid until">{formatDate(info?.valid_until || status?.valid_until)}</Detail>
            <Detail label="Session idle timeout">
              {info?.session_idle_timeout_minutes ? `${info.session_idle_timeout_minutes} min` : '—'}
            </Detail>
            <Detail label="Last checked">{formatDateTime(info?.checked_at)}</Detail>
          </div>
        </div>

        {error && <div className={styles.formError}>{error}</div>}

        {/* Usage */}
        {info?.usage && (
          <div className={styles.card}>
            <h4 className={styles.sectionTitle}>Usage</h4>
            <div className={styles.grid4}>
              {USAGE.map((u) => {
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
