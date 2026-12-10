'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { organizationApiService } from '@/services/organization-api';
import styles from './styles.module.css';
import { StatusBadge, UsageMeter } from './common';
import { apiError, copyToClipboard, formatDate, formatDateTime, timeAgo } from './utils';

const Detail = ({ label, children }) => (
  <div className={styles.detailItem}>
    <span className={styles.detailLabel}>{label}</span>
    <div className={styles.detailValue}>{children ?? "—"}</div>
  </div>
);

const osIcon = (os) => (/win/i.test(os || '') ? 'mdi:microsoft-windows' : 'mdi:linux');

/**
 * Organization overview: details, license (limits, usage, modules) and client installations.
 * onIssueLicense(org) / onEditLicense(license, org) / onEdit(org) open the matching forms.
 */
export const OrganizationDetailsModal = ({ isOpen, organizationId, reloadKey, onClose, onEdit, onIssueLicense, onEditLicense }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError('');
    try {
      setData(await organizationApiService.getOrganizationOverview(organizationId));
    } catch (err) {
      setError(apiError(err, 'Could not load the organization'));
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (isOpen) load();
    else setData(null);
  }, [isOpen, load, reloadKey]);

  const org = data?.organization;
  const lic = data?.license;
  const installs = data?.installations || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={org ? `${org.company_name} · ${org.organization_id}` : 'Organization'}
      className={styles.modalXL}
    >
      {loading && !data && <div className={styles.loadingBlock}>Loading…</div>}
      {error && <div className={styles.formError}>{error}</div>}

      {org && (
        <div className={styles.form}>
          {/* Details */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.keyRow}>
                <h4 className={styles.sectionTitle}>Organization</h4>
                <StatusBadge status={org.status} />
              </div>
              <Button variant="secondary" size="sm" onClick={() => onEdit?.(org)}>
                <span className={styles.btnIconLabel}>
                  <Icon icon="mdi:pencil-outline" width={14} /> Edit
                </span>
              </Button>
            </div>
            <div className={styles.detailGrid}>
              <Detail label="Contact person">{org.contact_person}</Detail>
              <Detail label="Email">{org.email}</Detail>
              <Detail label="Phone">{org.phone || '—'}</Detail>
              <Detail label="Client database">
                <span className={styles.code}>{data.tenant_database}</span>
              </Detail>
              <Detail label="Created">{formatDate(org.created_at)}</Detail>
              {org.approved_at && <Detail label="Approved">{formatDate(org.approved_at)}</Detail>}
              {org.rejected_reason && <Detail label="Rejection reason">{org.rejected_reason}</Detail>}
              {org.address && <Detail label="Address">{org.address}</Detail>}
            </div>
          </div>

          {/* License */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.keyRow}>
                <h4 className={styles.sectionTitle}>License</h4>
                {lic && <StatusBadge status={lic.status} />}
              </div>
              {lic ? (
                <Button variant="secondary" size="sm" onClick={() => onEditLicense?.(lic, org)}>
                  <span className={styles.btnIconLabel}>
                    <Icon icon="mdi:calendar-refresh-outline" width={14} /> Edit / Renew
                  </span>
                </Button>
              ) : (
                org.status === 'APPROVED' && (
                  <Button variant="primary" size="sm" onClick={() => onIssueLicense?.(org)}>
                    <span className={styles.btnIconLabel}>
                      <Icon icon="mdi:key-plus" width={14} /> Issue license
                    </span>
                  </Button>
                )
              )}
            </div>

            {!lic ? (
              <div className={styles.emptyBlock}>
                <Icon icon="mdi:key-outline" width={28} />
                {org.status === 'APPROVED'
                  ? 'No license yet. Issue one so the client can install.'
                  : 'Approve the organization to issue a license.'}
              </div>
            ) : (
              <>
                <div className={styles.summaryBox}>
                  <span className={clsx(styles.code, styles.keyText)} style={{ flex: 1 }}>
                    {lic.license_key}
                  </span>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    title="Copy license key"
                    onClick={async () => (await copyToClipboard(lic.license_key)) && toast.success('License key copied')}
                  >
                    <Icon icon="mdi:content-copy" width={14} />
                  </button>
                </div>
                <div className={styles.detailGrid}>
                  <Detail label="Valid from">{formatDate(lic.valid_from)}</Detail>
                  <Detail label="Valid until">
                    {formatDate(lic.valid_until)}
                    {lic.days_remaining != null && lic.status === 'ACTIVE' && (
                      <span className={styles.cellMuted}> · {lic.days_remaining} days left</span>
                    )}
                  </Detail>
                  <Detail label="Installations">
                    <UsageMeter used={lic.installations_used || 0} max={lic.max_installations} />
                  </Detail>
                  <Detail label="Devices">{lic.max_devices}</Detail>
                  <Detail label="Users">{lic.max_users}</Detail>
                  <Detail label="Concurrent sessions">{lic.max_concurrent_sessions}</Detail>
                  {lic.revoke_reason && <Detail label="Revoked because">{lic.revoke_reason}</Detail>}
                </div>
                <div className={styles.chipRow}>
                  {Object.entries(lic.modules || {}).map(([key, on]) => (
                    <span key={key} className={clsx(styles.chip, !on && styles.chipOff)}>
                      {key.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Installations */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h4 className={styles.sectionTitle}>Client installations · {installs.length}</h4>
              <button type="button" className={styles.iconBtn} title="Refresh" onClick={load} disabled={loading}>
                <Icon icon="mdi:refresh" width={16} />
              </button>
            </div>
            {!installs.length ? (
              <div className={styles.emptyBlock}>
                <Icon icon="mdi:server-off" width={28} />
                No client server has been installed with this license yet.
              </div>
            ) : (
              <div className={styles.miniTableWrap}>
                <table className={styles.miniTable}>
                  <thead>
                    <tr>
                      <th>Installation</th>
                      <th>OS</th>
                      <th>Hardware</th>
                      <th>IP addresses</th>
                      <th>Status</th>
                      <th>Last seen</th>
                      <th>Installed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {installs.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <div className={styles.cellStack}>
                            <span className={styles.cellPrimary}>{i.installation_id}</span>
                            <span className={styles.cellMuted}>{i.hostname}</span>
                          </div>
                        </td>
                        <td>
                          <span className={styles.keyRow} title={i.os_version}>
                            <Icon icon={osIcon(i.os_name)} width={16} /> {i.os_name}
                            <span className={styles.cellMuted}>{i.architecture}</span>
                          </span>
                        </td>
                        <td className={styles.cellMuted}>
                          {i.cpu_cores ? `${i.cpu_cores} cores` : '—'}
                          {i.ram_gb ? ` · ${i.ram_gb} GB` : ''}
                        </td>
                        <td className={styles.cellMuted} title={(i.ip_addresses || []).join(', ')}>
                          {(i.ip_addresses || []).filter((ip) => ip !== '127.0.0.1').slice(0, 2).join(', ') || '—'}
                          {(i.ip_addresses || []).length > 3 ? ' …' : ''}
                        </td>
                        <td>
                          <StatusBadge status={i.agent_status} />
                        </td>
                        <td className={styles.cellMuted} title={formatDateTime(i.last_heartbeat)}>
                          {timeAgo(i.last_heartbeat)}
                        </td>
                        <td className={styles.cellMuted}>{formatDate(i.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
