'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { useLicenseScreen } from '@/contexts/settings/license/license-screen-context';
import { licenseApiService } from '@/services/license-api';
import { organizationApiService } from '@/services/organization-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import styles from '@/components/features/settings/multi-tenant/styles.module.css';
import { ConfirmDialog, StatusBadge, UsageMeter } from '@/components/features/settings/multi-tenant/common';
import { LicenseFormModal } from '@/components/features/settings/multi-tenant/license-form-modal';
import {
  apiError,
  copyToClipboard,
  formatDate,
  useDebouncedValue,
} from '@/components/features/settings/multi-tenant/utils';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'REVOKED', label: 'Revoked' },
];

const COLUMNS = [
  { key: 'organization', label: 'Organization', width: '20%' },
  { key: 'license_key', label: 'License key', width: '22%' },
  { key: 'status', label: 'Status', width: '9%' },
  { key: 'installations', label: 'Installations', width: '10%' },
  { key: 'limits', label: 'Devices / Users', width: '10%' },
  { key: 'modules', label: 'Modules', width: '7%' },
  { key: 'valid_until', label: 'Valid until', width: '11%' },
  { key: 'actions', label: 'Actions', width: '11%', align: 'right' },
];

const expiryNote = (row) => {
  if (row.status !== 'ACTIVE' || row.days_remaining == null) return null;
  if (row.days_remaining <= 30) return { text: `${row.days_remaining} days left`, warn: true };
  return { text: `${row.days_remaining} days left`, warn: false };
};

export const LicenseContent = () => {
  const { licenses, loading, error, pagination, filters, refresh, setPage, setPageSize, setFilter } =
    useLicenseScreen();

  const [searchText, setSearchText] = useState(filters.search);
  const debouncedSearch = useDebouncedValue(searchText, 400);
  useEffect(() => setFilter('search', debouncedSearch), [debouncedSearch, setFilter]);

  const [orgOptions, setOrgOptions] = useState([]);
  const [form, setForm] = useState({ open: false, license: null });
  const [confirm, setConfirm] = useState(null);
  const [emailingId, setEmailingId] = useState(null);

  // Organizations for the filter dropdown
  useEffect(() => {
    organizationApiService
      .listOrganizations({ page_size: 100 })
      .then((res) =>
        setOrgOptions(
          (res.organizations || []).map((o) => ({ value: o.id, label: `${o.company_name} (${o.organization_id})` }))
        )
      )
      .catch(() => setOrgOptions([]));
  }, []);

  const runAction = async (fn, success) => {
    try {
      await fn();
      toast.success(success);
      setConfirm(null);
      refresh();
    } catch (err) {
      toast.error(apiError(err));
    }
  };

  const askRevoke = (row) =>
    setConfirm({
      title: 'Revoke license',
      message: `Revoke the license of ${row.company_name}? Its client servers stop working at their next license check.`,
      confirmLabel: 'Revoke',
      variant: 'danger',
      reasonLabel: 'Reason',
      reasonPlaceholder: 'Why is this license revoked?',
      run: (reason) => runAction(() => licenseApiService.revokeLicense(row.id, reason), 'License revoked'),
    });

  const askStatus = (row, status) =>
    setConfirm({
      title: status === 'SUSPENDED' ? 'Suspend license' : 'Reactivate license',
      message:
        status === 'SUSPENDED'
          ? `Suspend the license of ${row.company_name}? Client servers are blocked until it is reactivated.`
          : `Reactivate the license of ${row.company_name}?`,
      confirmLabel: status === 'SUSPENDED' ? 'Suspend' : 'Reactivate',
      variant: status === 'SUSPENDED' ? 'danger' : 'primary',
      run: () =>
        runAction(
          () => licenseApiService.updateLicense(row.id, { status }),
          status === 'SUSPENDED' ? 'License suspended' : 'License reactivated'
        ),
    });

  const sendEmail = async (row) => {
    setEmailingId(row.id);
    try {
      const res = await licenseApiService.sendLicenseEmail(row.id);
      toast.success(res.message || 'Installation email sent');
    } catch (err) {
      toast.error(apiError(err, 'Email could not be sent'));
    } finally {
      setEmailingId(null);
    }
  };

  const copyKey = async (key) => {
    if (await copyToClipboard(key)) toast.success('License key copied');
  };

  const renderCell = (row, col) => {
    switch (col.key) {
      case 'organization':
        return (
          <div className={styles.cellStack}>
            <span className={styles.keyRow}>
              <span className={styles.codeTag}>{row.organization_code}</span>
              <span className={styles.cellPrimary} title={row.company_name}>
                {row.company_name}
              </span>
            </span>
            <span className={styles.cellMuted} title={row.organization_email}>
              {row.organization_email}
            </span>
          </div>
        );
      case 'license_key':
        return (
          <div className={styles.keyRow}>
            <span className={clsx(styles.code, styles.keyText)} title={row.license_key}>
              {row.license_key}
            </span>
            <button type="button" className={styles.iconBtn} title="Copy license key" onClick={() => copyKey(row.license_key)}>
              <Icon icon="mdi:content-copy" width={14} />
            </button>
          </div>
        );
      case 'status':
        return (
          <div className={styles.cellStack}>
            <StatusBadge status={row.status} />
            {row.revoke_reason && row.status === 'REVOKED' && (
              <span className={styles.cellMuted} title={row.revoke_reason}>
                {row.revoke_reason}
              </span>
            )}
          </div>
        );
      case 'installations':
        return <UsageMeter used={row.installations_used || 0} max={row.max_installations} />;
      case 'limits':
        return (
          <span className={styles.cellMuted} title="Max devices / max users · concurrent sessions">
            {row.max_devices} / {row.max_users}
          </span>
        );
      case 'modules': {
        const on = Object.entries(row.modules || {}).filter(([, v]) => v);
        const total = Object.keys(row.modules || {}).length;
        return (
          <span className={styles.cellMuted} title={on.map(([k]) => k.replace(/_/g, ' ')).join(', ')}>
            {on.length} / {total}
          </span>
        );
      }
      case 'valid_until': {
        const note = expiryNote(row);
        return (
          <div className={styles.cellStack}>
            <span className={styles.cellPrimary}>{formatDate(row.valid_until)}</span>
            {note && (
              <span className={styles.cellMuted} style={note.warn ? { color: 'var(--color-warning)' } : undefined}>
                {note.text}
              </span>
            )}
          </div>
        );
      }
      case 'actions':
        return (
          <div className={styles.actions}>
            <button type="button" className={styles.iconBtn} title="Edit / renew" onClick={() => setForm({ open: true, license: row })}>
              <Icon icon="mdi:pencil-outline" width={16} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              title="Email install steps"
              disabled={emailingId === row.id}
              onClick={() => sendEmail(row)}
            >
              <Icon icon={emailingId === row.id ? 'mdi:loading' : 'mdi:email-send-outline'} width={16} />
            </button>
            {(row.status === 'ACTIVE' || row.status === 'EXPIRED') && (
              <button type="button" className={clsx(styles.iconBtn, styles.iconBtnDanger)} title="Suspend (no new keys are issued)" onClick={() => askStatus(row, 'SUSPENDED')}>
                <Icon icon="mdi:pause" width={16} />
              </button>
            )}
            {(row.status === 'SUSPENDED' || row.status === 'REVOKED') && (
              <button type="button" className={clsx(styles.iconBtn, styles.iconBtnSuccess)} title="Reactivate" onClick={() => askStatus(row, 'ACTIVE')}>
                <Icon icon="mdi:play" width={16} />
              </button>
            )}
            {row.status !== 'REVOKED' && (
              <button type="button" className={clsx(styles.iconBtn, styles.iconBtnDanger)} title="Revoke (no new keys are issued; keys already on servers work until they expire)" onClick={() => askRevoke(row)}>
                <Icon icon="mdi:block-helper" width={14} />
              </button>
            )}
          </div>
        );
      default:
        return row[col.key];
    }
  };

  const hasFilters = Boolean(filters.status || filters.search || filters.organization_id);

  return (
    <div className={sharedStyles.mainContent}>
      <div className={sharedStyles.contentArea}>
        <div className={sharedStyles.contentHeader}>
          <div className={styles.pageHeader} style={{ width: '100%' }}>
            <div className={styles.titleBlock}>
              <h1 className={styles.title}>Licenses</h1>
              <p className={styles.subtitle}>
                Records of the licenses issued to customers. Requests are approved with the SNR License Generator
                (it emails license.lic to the customer and records it here).
              </p>
            </div>
            <div className={styles.keyRow}>
              <Button variant="secondary" onClick={() => setForm({ open: true, license: null })}>
                <span className={styles.btnIconLabel}>
                  <Icon icon="mdi:key-plus" width={16} /> New License
                </span>
              </Button>
            </div>
          </div>
        </div>

        <div className={sharedStyles.contentHeader}>
          <div className={styles.toolbar} style={{ width: '100%' }}>
            <div className={styles.searchBox}>
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search license key, organization code, name or email…"
                icon={<Icon icon="mdi:magnify" width={16} />}
              />
            </div>
            <div className={styles.filterSelect}>
              <SelectComponent
                options={STATUS_OPTIONS}
                value={filters.status}
                onChange={(e) => setFilter('status', e.target.value)}
                placeholder="All statuses"
                isSearchable={false}
                compact
              />
            </div>
            <div className={styles.filterSelectWide}>
              <SelectComponent
                options={orgOptions}
                value={filters.organization_id}
                onChange={(e) => setFilter('organization_id', e.target.value)}
                placeholder="All organizations"
                compact
              />
            </div>
            {hasFilters && (
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => {
                  setSearchText('');
                  setFilter('search', '');
                  setFilter('status', '');
                  setFilter('organization_id', '');
                }}
              >
                <Icon icon="mdi:filter-remove-outline" width={14} /> Clear filters
              </button>
            )}
            <span className={styles.resultCount}>
              {pagination.total} license{pagination.total === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {error && (
          <div className={styles.formError} style={{ margin: 'var(--margin-md) var(--margin-xl) 0' }}>
            {error}{' '}
            <button type="button" className={styles.linkBtn} onClick={refresh}>
              Retry
            </button>
          </div>
        )}

        <div className={sharedStyles.listPageBody}>
          <Table
            className={sharedStyles.settingsListTable}
            columns={COLUMNS}
            data={licenses}
            keyExtractor={(license) => license.id}
            renderCell={renderCell}
            emptyTitle={hasFilters ? 'No matching licenses' : 'No licenses yet'}
            emptyMessage={
              hasFilters
                ? 'Try another search or clear the filters.'
                : 'Create an organization first, then click “Issue License”.'
            }
            emptyIcon="mdi:key-outline"
            isLoading={loading && !licenses.length}
            skeletonRows={8}
          />
          <Pagination
            className={sharedStyles.settingsListPagination}
            currentPage={pagination.page}
            totalItems={pagination.total}
            pageSize={pagination.page_size}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>


      <LicenseFormModal
        isOpen={form.open}
        license={form.license}
        onClose={() => setForm({ open: false, license: null })}
        onSaved={refresh}
      />

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        variant={confirm?.variant}
        reasonLabel={confirm?.reasonLabel}
        reasonPlaceholder={confirm?.reasonPlaceholder}
        onConfirm={(reason) => confirm?.run(reason)}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
};
