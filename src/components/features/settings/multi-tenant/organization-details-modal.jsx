'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { organizationApiService } from '@/services/organization-api';
import styles from './styles.module.css';
import { ConfirmDialog, StatusBadge, UsageMeter } from './common';
import { apiError, copyToClipboard, formatDate, formatDateTime, timeAgo } from './utils';

const Detail = ({ label, children }) => (
  <div className={styles.detailItem}>
    <span className={styles.detailLabel}>{label}</span>
    <div className={styles.detailValue}>{children ?? "—"}</div>
  </div>
);

const osIcon = (os) => (/win/i.test(os || '') ? 'mdi:microsoft-windows' : 'mdi:linux');

const KEY_STATUS = {
  valid: { status: 'ACTIVE', label: 'Valid' },
  expiring: { status: 'PENDING', label: 'Expiring' },
  expired: { status: 'EXPIRED', label: 'Expired' },
  none: { status: 'INACTIVE', label: 'No key' },
  unknown: { status: 'INACTIVE', label: 'Unknown' },
};

const publicIps = (ips) => (ips || []).filter((ip) => ip !== '127.0.0.1' && !ip.startsWith('172.17.'));

/**
 * Organization overview: details, license (limits, usage, modules) and client installations.
 * onIssueLicense(org) / onEditLicense(license, org) / onEdit(org) open the matching forms.
 */
export const OrganizationDetailsModal = ({ isOpen, organizationId, reloadKey, onClose, onEdit, onIssueLicense, onEditLicense }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [removing, setRemoving] = useState(null);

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

  const removeInstallation = async (reason) => {
    try {
      await organizationApiService.removeInstallation(org.id, removing.id, reason);
      toast.success(`Installation ${removing.installation_id} removed; its license slot is free`);
      setRemoving(null);
      load();
    } catch (err) {
      toast.error(apiError(err, 'Could not remove the installation'));
    }
  };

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
                      <th style={{ width: 28 }} />
                      <th>System</th>
                      <th>OS</th>
                      <th>IP addresses</th>
                      <th>License</th>
                      <th>Server slot</th>
                      <th>Installed</th>
                      <th style={{ width: 76 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {installs.map((i) => {
                      const open = expanded === i.id;
                      const ips = publicIps(i.ip_addresses);
                      return (
                        <Fragment key={i.id}>
                          <tr>
                            <td>
                              <button
                                type="button"
                                className={styles.iconBtn}
                                title={open ? 'Hide details' : 'Show details'}
                                onClick={() => setExpanded(open ? null : i.id)}
                              >
                                <Icon icon={open ? 'mdi:chevron-down' : 'mdi:chevron-right'} width={16} />
                              </button>
                            </td>
                            <td>
                              <div className={styles.cellStack}>
                                <span className={styles.cellPrimary}>
                                  {i.installation_id}
                                  {i.site ? ` · ${i.site}` : ''}
                                </span>
                                <span className={styles.cellMuted}>
                                  {i.hostname}
                                  {i.cpu_cores ? ` · ${i.cpu_cores} cores` : ''}
                                  {i.ram_gb ? ` · ${i.ram_gb} GB` : ''}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={styles.keyRow} title={i.os_version}>
                                <Icon icon={osIcon(i.os_name)} width={16} /> {i.os_name}
                              </span>
                            </td>
                            <td className={styles.cellMuted} title={(i.ip_addresses || []).join(', ')}>
                              {ips.slice(0, 2).join(', ') || '—'}
                              {ips.length > 2 ? ` +${ips.length - 2}` : ''}
                            </td>
                            <td title={i.key_issued_at ? `Issued ${formatDateTime(i.key_issued_at)}` : 'No license issued yet'}>
                              <div className={styles.cellStack}>
                                <StatusBadge status={(KEY_STATUS[i.key_status] || KEY_STATUS.unknown).status} label={(KEY_STATUS[i.key_status] || KEY_STATUS.unknown).label} />
                                <span className={styles.cellMuted}>{i.key_valid_until ? `until ${formatDate(i.key_valid_until)}` : '—'}</span>
                              </div>
                            </td>
                            <td>
                              {i.licensed ? (
                                <StatusBadge status="ACTIVE" label={`Slot ${i.slot}`} />
                              ) : (
                                <span title="Over the installation limit: this server is not licensed">
                                  <StatusBadge status="EXPIRED" label="Over limit" />
                                </span>
                              )}
                            </td>
                            <td className={styles.cellMuted}>{formatDate(i.created_at)}</td>
                            <td>
                              <span className={styles.actions}>
                              <button
                                type="button"
                                className={clsx(styles.iconBtn, styles.iconBtnDanger)}
                                title="Remove installation (frees the license slot)"
                                onClick={() => setRemoving(i)}
                              >
                                <Icon icon="mdi:trash-can-outline" width={16} />
                              </button>
                              </span>
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td />
                              <td colSpan={7}>
                                <div className={styles.detailGrid}>
                                  <Detail label="OS version">{i.os_version}</Detail>
                                  <Detail label="Architecture">{i.architecture}</Detail>
                                  <Detail label="CPU">{i.cpu_model || (i.cpu_cores ? `${i.cpu_cores} cores` : null)}</Detail>
                                  <Detail label="Memory">{i.ram_gb ? `${i.ram_gb} GB` : null}</Detail>
                                  <Detail label="All IP addresses">{(i.ip_addresses || []).join(', ') || null}</Detail>
                                  <Detail label="MAC addresses">{(i.mac_addresses || []).join(', ') || null}</Detail>
                                  <Detail label="Hardware ID">
                                    {i.system_fingerprint ? <span className={styles.code}>{i.system_fingerprint}</span> : null}
                                  </Detail>
                                  <Detail label="Site">{i.site}</Detail>
                                  <Detail label="Licensed limits">
                                    {i.limits
                                      ? `${i.limits.max_devices ?? '∞'} devices · ${i.limits.max_users ?? '∞'} users · ${i.limits.max_client_pcs ?? '∞'} client PCs`
                                      : null}
                                  </Detail>
                                  <Detail label="Software version">{i.agent_version}</Detail>
                                  <Detail label="License request">{i.request_id}</Detail>
                                  <Detail label="License issued">
                                    {i.key_issued_at ? `${formatDateTime(i.key_issued_at)} · ${i.key_id}` : null}
                                  </Detail>
                                  <Detail label="License email">
                                    {i.key_email ? (i.key_email.sent ? `Sent to ${i.key_email.to}` : `Not sent: ${i.key_email.message}`) : null}
                                  </Detail>
                                  <Detail label="Activated">
                                    {formatDateTime(i.activated_at || i.created_at)}
                                    {i.source ? ` · ${i.source}` : ''}
                                  </Detail>
                                  <Detail label="License agreement">
                                    {i.agreement
                                      ? `v${i.agreement.version} accepted by ${i.agreement.accepted_by} on ${formatDateTime(i.agreement.accepted_at)}${i.agreement.accepted_from ? ` from ${i.agreement.accepted_from}` : ''}`
                                      : 'Not recorded (installed before the agreement step)'}
                                  </Detail>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(removing)}
        title={`Remove installation ${removing?.installation_id || ''}`}
        message={
          removing
            ? `${removing.hostname} (${publicIps(removing.ip_addresses).join(', ') || 'no IP'}) will no longer be licensed: ` +
              'its server slot is freed for another server and it gets no new keys. ' +
              'A key already installed on it keeps working until that key expires (servers work offline). ' +
              'Data on the client is not deleted.'
            : ''
        }
        confirmLabel="Remove installation"
        variant="danger"
        reasonLabel="Reason"
        reasonPlaceholder="e.g. server replaced / decommissioned / unreachable"
        onConfirm={removeInstallation}
        onClose={() => setRemoving(null)}
      />
    </Modal>
  );
};
