'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { useOrganizationScreen } from '@/contexts/settings/organization/organization-screen-context';
import { organizationApiService } from '@/services/organization-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { SelectComponent } from '@/components/ui/select';
import { Table } from '@/components/ui/table';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import styles from '@/components/features/settings/multi-tenant/styles.module.css';
import { ConfirmDialog, StatusBadge, UsageMeter } from '@/components/features/settings/multi-tenant/common';
import { OrganizationFormModal } from '@/components/features/settings/multi-tenant/organization-form-modal';
import { LicenseFormModal } from '@/components/features/settings/multi-tenant/license-form-modal';
import { OrganizationDetailsModal } from '@/components/features/settings/multi-tenant/organization-details-modal';
import { apiError, formatDate, useDebouncedValue } from '@/components/features/settings/multi-tenant/utils';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'REJECTED', label: 'Rejected' },
];

const STAT_CHIPS = [
  { status: '', label: 'All', key: 'total_organizations', icon: 'mdi:office-building-outline' },
  { status: 'PENDING', label: 'Pending', key: 'pending_organizations', icon: 'mdi:clock-outline' },
  { status: 'APPROVED', label: 'Approved', key: 'approved_organizations', icon: 'mdi:check-circle-outline' },
  { status: 'SUSPENDED', label: 'Suspended', key: 'suspended_organizations', icon: 'mdi:pause-circle-outline' },
  { status: 'REJECTED', label: 'Rejected', key: 'rejected_organizations', icon: 'mdi:close-circle-outline' },
];

const COLUMNS = [
  { key: 'organization', label: 'Organization', width: '24%' },
  { key: 'contact', label: 'Contact', width: '16%' },
  { key: 'status', label: 'Status', width: '10%' },
  { key: 'license', label: 'License', width: '16%' },
  { key: 'installations', label: 'Installations', width: '11%' },
  { key: 'created_at', label: 'Created', width: '10%' },
  { key: 'actions', label: 'Actions', width: '13%', align: 'right' },
];

export const OrganizationContent = () => {
  const { organizations, stats, loading, error, pagination, filters, refresh, setPage, setPageSize, setFilter } =
    useOrganizationScreen();

  const [searchText, setSearchText] = useState(filters.search);
  const debouncedSearch = useDebouncedValue(searchText, 400);
  useEffect(() => setFilter('search', debouncedSearch), [debouncedSearch, setFilter]);

  // Dialog state
  const [orgForm, setOrgForm] = useState({ open: false, organization: null });
  const [licenseForm, setLicenseForm] = useState({ open: false, organization: null, license: null });
  const [details, setDetails] = useState({ open: false, id: null, reloadKey: 0 });
  const [confirm, setConfirm] = useState(null); // { title, message, confirmLabel, variant, reasonLabel, run }

  const reloadDetails = () => setDetails((d) => ({ ...d, reloadKey: d.reloadKey + 1 }));

  const runAction = async (fn, success) => {
    try {
      await fn();
      toast.success(success);
      setConfirm(null);
      refresh();
      reloadDetails();
    } catch (err) {
      toast.error(apiError(err));
    }
  };

  const askApprove = (org) =>
    setConfirm({
      title: 'Approve organization',
      message: `Approve ${org.company_name} (${org.organization_id})? You can issue its license next.`,
      confirmLabel: 'Approve',
      run: () =>
        runAction(
          () => organizationApiService.approveOrRejectOrganization(org.id, { action: 'approve' }),
          `${org.company_name} approved`
        ),
    });

  const askReject = (org) =>
    setConfirm({
      title: 'Reject organization',
      message: `Reject the registration of ${org.company_name}?`,
      confirmLabel: 'Reject',
      variant: 'danger',
      reasonLabel: 'Reason',
      reasonPlaceholder: 'Why is this organization rejected?',
      run: (reason) =>
        runAction(
          () => organizationApiService.approveOrRejectOrganization(org.id, { action: 'reject', rejected_reason: reason }),
          `${org.company_name} rejected`
        ),
    });

  const askStatus = (org, status) =>
    setConfirm({
      title: status === 'SUSPENDED' ? 'Suspend organization' : 'Reactivate organization',
      message:
        status === 'SUSPENDED'
          ? `Suspend ${org.company_name}? New client installations will be refused until it is reactivated.`
          : `Reactivate ${org.company_name}?`,
      confirmLabel: status === 'SUSPENDED' ? 'Suspend' : 'Reactivate',
      variant: status === 'SUSPENDED' ? 'danger' : 'primary',
      run: () =>
        runAction(
          () => organizationApiService.updateOrganizationStatus(org.id, { status }),
          `${org.company_name} ${status === 'SUSPENDED' ? 'suspended' : 'reactivated'}`
        ),
    });

  const openDetails = (org) => setDetails((d) => ({ open: true, id: org.id, reloadKey: d.reloadKey + 1 }));
  const openIssueLicense = (org) => setLicenseForm({ open: true, organization: org, license: null });

  const handleOrgSaved = (org, { created }) => {
    setOrgForm({ open: false, organization: null });
    refresh();
    reloadDetails();
    if (created) {
      toast.success(`${org.company_name} created (${org.organization_id})`);
      // Step 2 of onboarding: go straight to the license when the organization is approved
      if (org.status === 'APPROVED') openIssueLicense(org);
    } else {
      toast.success('Organization updated');
    }
  };

  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };

  const renderCell = (row, col) => {
    switch (col.key) {
      case 'organization':
        return (
          <div className={styles.cellStack}>
            <span className={styles.keyRow}>
              <span className={styles.codeTag}>{row.organization_id}</span>
              <span className={styles.cellPrimary} title={row.company_name}>
                {row.company_name}
              </span>
            </span>
            <span className={styles.cellMuted} title={row.email}>
              {row.email}
            </span>
          </div>
        );
      case 'contact':
        return (
          <div className={styles.cellStack}>
            <span className={styles.cellPrimary}>{row.contact_person}</span>
            <span className={styles.cellMuted}>{row.phone || '—'}</span>
          </div>
        );
      case 'status':
        return <StatusBadge status={row.status} />;
      case 'license':
        if (row.license_status) {
          return (
            <div className={styles.cellStack}>
              <StatusBadge status={row.license_status} />
              <span className={styles.cellMuted}>until {formatDate(row.license_valid_until)}</span>
            </div>
          );
        }
        return row.status === 'APPROVED' ? (
          <button type="button" className={styles.linkBtn} onClick={stop(() => openIssueLicense(row))}>
            <Icon icon="mdi:key-plus" width={14} /> Issue license
          </button>
        ) : (
          <span className={styles.cellMuted}>Not issued</span>
        );
      case 'installations':
        return row.license_status ? (
          <UsageMeter used={row.installations_count} max={row.max_installations} />
        ) : (
          <span className={styles.cellMuted}>{row.installations_count || '—'}</span>
        );
      case 'created_at':
        return <span className={styles.cellMuted}>{formatDate(row.created_at)}</span>;
      case 'actions':
        return (
          <div className={styles.actions}>
            {row.status === 'PENDING' && (
              <>
                <button type="button" className={clsx(styles.iconBtn, styles.iconBtnSuccess)} title="Approve" onClick={stop(() => askApprove(row))}>
                  <Icon icon="mdi:check" width={16} />
                </button>
                <button type="button" className={clsx(styles.iconBtn, styles.iconBtnDanger)} title="Reject" onClick={stop(() => askReject(row))}>
                  <Icon icon="mdi:close" width={16} />
                </button>
              </>
            )}
            {row.status === 'APPROVED' && (
              <button type="button" className={clsx(styles.iconBtn, styles.iconBtnDanger)} title="Suspend" onClick={stop(() => askStatus(row, 'SUSPENDED'))}>
                <Icon icon="mdi:pause" width={16} />
              </button>
            )}
            {(row.status === 'SUSPENDED' || row.status === 'REJECTED') && (
              <button type="button" className={clsx(styles.iconBtn, styles.iconBtnSuccess)} title={row.status === 'REJECTED' ? 'Approve' : 'Reactivate'} onClick={stop(() => askStatus(row, 'APPROVED'))}>
                <Icon icon="mdi:play" width={16} />
              </button>
            )}
            <button type="button" className={styles.iconBtn} title="Edit" onClick={stop(() => setOrgForm({ open: true, organization: row }))}>
              <Icon icon="mdi:pencil-outline" width={16} />
            </button>
            <button type="button" className={styles.iconBtn} title="View details" onClick={stop(() => openDetails(row))}>
              <Icon icon="mdi:eye-outline" width={16} />
            </button>
          </div>
        );
      default:
        return row[col.key];
    }
  };

  const hasFilters = Boolean(filters.status || filters.search);

  return (
    <div className={sharedStyles.mainContent}>
      <div className={sharedStyles.contentArea}>
        {/* Header */}
        <div className={sharedStyles.contentHeader}>
          <div className={styles.pageHeader} style={{ width: '100%' }}>
            <div className={styles.titleBlock}>
              <h1 className={styles.title}>Organizations</h1>
              <p className={styles.subtitle}>
                Onboard a client: create the organization, issue its license, then the client installs with the license key.
              </p>
            </div>
            <Button variant="primary" onClick={() => setOrgForm({ open: true, organization: null })}>
              <span className={styles.btnIconLabel}>
                <Icon icon="mdi:plus" width={16} /> New Organization
              </span>
            </Button>
          </div>
        </div>

        {/* Toolbar: status chips, search, filter */}
        <div className={sharedStyles.contentHeader} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className={styles.statRow}>
            {STAT_CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                className={clsx(styles.statChip, filters.status === c.status && styles.statChipActive)}
                onClick={() => setFilter('status', c.status)}
              >
                <Icon icon={c.icon} width={16} />
                {c.label}
                <span className={styles.statValue}>{stats ? stats[c.key] ?? 0 : '–'}</span>
              </button>
            ))}
          </div>
          <div className={styles.toolbar}>
            <div className={styles.searchBox}>
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search code, company, email, contact or phone…"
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
            {hasFilters && (
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => {
                  setSearchText('');
                  setFilter('search', '');
                  setFilter('status', '');
                }}
              >
                <Icon icon="mdi:filter-remove-outline" width={14} /> Clear filters
              </button>
            )}
            <span className={styles.resultCount}>
              {pagination.total} organization{pagination.total === 1 ? '' : 's'}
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
            data={organizations}
            keyExtractor={(org) => org.id}
            renderCell={renderCell}
            onRowClick={openDetails}
            emptyTitle={hasFilters ? 'No matching organizations' : 'No organizations yet'}
            emptyMessage={
              hasFilters
                ? 'Try another search or clear the filters.'
                : 'Click “New Organization” to onboard your first client.'
            }
            emptyIcon="mdi:office-building-outline"
            isLoading={loading && !organizations.length}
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

      <OrganizationFormModal
        isOpen={orgForm.open}
        organization={orgForm.organization}
        onClose={() => setOrgForm({ open: false, organization: null })}
        onSaved={handleOrgSaved}
      />

      <LicenseFormModal
        isOpen={licenseForm.open}
        organization={licenseForm.organization}
        license={licenseForm.license}
        onClose={() => setLicenseForm({ open: false, organization: null, license: null })}
        onSaved={() => {
          refresh();
          reloadDetails();
        }}
      />

      <OrganizationDetailsModal
        isOpen={details.open && !orgForm.open && !licenseForm.open}
        organizationId={details.id}
        reloadKey={details.reloadKey}
        onClose={() => setDetails((d) => ({ ...d, open: false }))}
        onEdit={(org) => setOrgForm({ open: true, organization: org })}
        onIssueLicense={openIssueLicense}
        onEditLicense={(lic, org) =>
          setLicenseForm({
            open: true,
            organization: null,
            license: { ...lic, organization_code: org.organization_id, company_name: org.company_name },
          })
        }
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
