'use client';

import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@iconify/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { FormField } from '@/components/ui/form-field';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { licenseApiService } from '@/services/license-api';
import { organizationApiService } from '@/services/organization-api';
import styles from './styles.module.css';
import { apiError, copyToClipboard, formatDate } from './utils';

const VALIDITY_PRESETS = [
  { days: 30, label: '30 days' },
  { days: 90, label: '3 months' },
  { days: 180, label: '6 months' },
  { days: 365, label: '1 year' },
  { days: 730, label: '2 years' },
  { days: 1095, label: '3 years' },
];

const LIMITS = [
  { key: 'max_devices', label: 'Devices', help: 'Monitored devices', default: 100 },
  { key: 'max_users', label: 'Users', help: 'User accounts', default: 5 },
  { key: 'max_installations', label: 'Installations', help: 'Client servers (Windows/Linux)', default: 2 },
  { key: 'max_concurrent_sessions', label: 'Sessions', help: 'Concurrent logins', default: 10 },
];

const addDays = (base, days) => {
  const d = new Date(Math.max(new Date(base || Date.now()).getTime(), Date.now()));
  d.setDate(d.getDate() + Number(days || 0));
  return d;
};

/**
 * Issue (step 2 of onboarding) or edit/renew a license.
 *  - license:      list row to edit (omit to create)
 *  - organization: preselected organization for create ({ id, organization_id, company_name })
 *  - onSaved():    called after a successful save (refresh lists)
 */
export const LicenseFormModal = ({ isOpen, license, organization, onClose, onSaved }) => {
  const isEdit = Boolean(license);
  const [catalog, setCatalog] = useState([]);
  const [orgOptions, setOrgOptions] = useState([]);
  const [orgsLoading, setOrgsLoading] = useState(false);
  const [orgId, setOrgId] = useState('');
  const [limits, setLimits] = useState({});
  const [days, setDays] = useState(365);
  const [modules, setModules] = useState({});
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [issued, setIssued] = useState(null); // created license → success step
  const [emailing, setEmailing] = useState(false);

  // Reset when opened
  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setServerError('');
    setIssued(null);
    setOrgId(organization?.id || license?.organization_id || '');
    setLimits(
      Object.fromEntries(LIMITS.map((l) => [l.key, String(license ? license[l.key] : l.default)]))
    );
    setDays(isEdit ? 0 : 365);
    setModules(license?.modules || {});
  }, [isOpen, license, organization, isEdit]);

  // Module catalog (labels + defaults)
  useEffect(() => {
    if (!isOpen || catalog.length) return;
    licenseApiService
      .getModules()
      .then((list) => setCatalog(list || []))
      .catch(() => setCatalog([]));
  }, [isOpen, catalog.length]);

  // New license: start from the catalog defaults
  useEffect(() => {
    if (isOpen && !license && catalog.length) {
      setModules(Object.fromEntries(catalog.map((m) => [m.key, m.default])));
    }
  }, [isOpen, license, catalog]);

  // Approved organizations without a license (create without a preselected organization)
  useEffect(() => {
    if (!isOpen || isEdit || organization) return;
    setOrgsLoading(true);
    organizationApiService
      .listOrganizations({ status: 'APPROVED', page_size: 100 })
      .then((res) =>
        setOrgOptions(
          (res.organizations || [])
            .filter((o) => !o.license_status)
            .map((o) => ({ value: o.id, label: `${o.company_name} (${o.organization_id})` }))
        )
      )
      .catch(() => setOrgOptions([]))
      .finally(() => setOrgsLoading(false));
  }, [isOpen, isEdit, organization]);

  const enabledCount = useMemo(() => Object.values(modules).filter(Boolean).length, [modules]);

  const setLimit = (key) => (e) => {
    setLimits((l) => ({ ...l, [key]: e.target.value.replace(/[^0-9]/g, '') }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const validate = () => {
    const e = {};
    if (!isEdit && !orgId) e.organization = 'Select an organization';
    LIMITS.forEach((l) => {
      const n = Number(limits[l.key]);
      if (!Number.isInteger(n) || n < 1) e[l.key] = 'Min 1';
    });
    const d = Number(days);
    if (!isEdit && (!Number.isInteger(d) || d < 1)) e.days = 'Enter at least 1 day';
    if (isEdit && (!Number.isInteger(d) || d < 0)) e.days = 'Enter 0 or more days';
    if (!enabledCount) e.modules = 'Enable at least one module';
    return e;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    const numbers = Object.fromEntries(LIMITS.map((l) => [l.key, Number(limits[l.key])]));
    setSaving(true);
    setServerError('');
    try {
      if (isEdit) {
        await licenseApiService.updateLicense(license.id, {
          ...numbers,
          modules,
          ...(Number(days) > 0 ? { valid_days: Number(days) } : {}),
        });
        toast.success('License updated');
        onSaved?.();
        onClose?.();
      } else {
        const created = await licenseApiService.createLicense({
          organization_id: Number(orgId),
          ...numbers,
          valid_days: Number(days),
          modules,
        });
        setIssued(created);
        onSaved?.();
      }
    } catch (err) {
      setServerError(apiError(err, 'Could not save the license'));
    } finally {
      setSaving(false);
    }
  };

  const copyKey = async () => {
    if (await copyToClipboard(issued.license_key)) toast.success('License key copied');
  };

  const sendEmail = async () => {
    setEmailing(true);
    try {
      const res = await licenseApiService.sendLicenseEmail(issued.id);
      toast.success(res.message || 'Installation email sent');
    } catch (err) {
      toast.error(apiError(err, 'Email could not be sent'));
    } finally {
      setEmailing(false);
    }
  };

  const orgLabel =
    organization
      ? `${organization.company_name} (${organization.organization_id})`
      : license
        ? `${license.company_name || 'Organization'} (${license.organization_code || license.organization_id})`
        : null;

  const validUntilPreview = isEdit
    ? Number(days) > 0
      ? formatDate(addDays(license.valid_until, days))
      : formatDate(license.valid_until)
    : formatDate(addDays(null, days));

  // ── Success step ──────────────────────────────────────────
  if (issued) {
    return (
      <Modal isOpen={isOpen} onClose={onClose} title="License issued" className={styles.modalWide}>
        <div className={styles.form}>
          <div className={styles.infoNote}>
            <Icon icon="mdi:check-circle" width={18} style={{ color: 'var(--color-success)', flexShrink: 0 }} />
            <span>
              Share this key with <b>{orgLabel || 'the organization'}</b>. The client enters it in the installer
              (Windows or Linux); the installer checks the license, registers the machine and its database
              (<span className={styles.code}>nms_tenant_…</span>) is created automatically.
            </span>
          </div>
          {issued.settings?.installation_email && (
            <div className={issued.settings.installation_email.sent ? styles.infoNote : styles.formError}>
              <Icon
                icon={issued.settings.installation_email.sent ? 'mdi:email-check-outline' : 'mdi:email-alert-outline'}
                width={18}
                style={{ flexShrink: 0 }}
              />
              <span>
                {issued.settings.installation_email.sent
                  ? `License key and install steps were emailed to ${issued.settings.installation_email.to}.`
                  : `The email was not sent: ${issued.settings.installation_email.message} Use “Email install steps” to retry.`}
              </span>
            </div>
          )}
          <FormField label="License key">
            <div className={styles.summaryBox}>
              <span className={clsx(styles.code, styles.keyText)} style={{ flex: 1, fontSize: 'var(--font-sm)' }}>
                {issued.license_key}
              </span>
              <Button type="button" variant="secondary" size="sm" onClick={copyKey}>
                <span className={styles.btnIconLabel}>
                  <Icon icon="mdi:content-copy" width={14} /> Copy
                </span>
              </Button>
            </div>
          </FormField>
          <div className={styles.detailGrid}>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>Valid until</span>
              <span className={styles.detailValue}>{formatDate(issued.valid_until)}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>Installations</span>
              <span className={styles.detailValue}>{issued.max_installations}</span>
            </div>
            <div className={styles.detailItem}>
              <span className={styles.detailLabel}>Devices / Users</span>
              <span className={styles.detailValue}>
                {issued.max_devices} / {issued.max_users}
              </span>
            </div>
          </div>
          <div className={styles.formFooter}>
            <Button type="button" variant="secondary" onClick={sendEmail} disabled={emailing}>
              <span className={styles.btnIconLabel}>
                <Icon icon="mdi:email-send-outline" width={16} /> {emailing ? 'Sending…' : 'Email install steps'}
              </span>
            </Button>
            <Button type="button" variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  // ── Form ──────────────────────────────────────────────────
  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? undefined : onClose}
      title={isEdit ? 'Edit / Renew License' : 'Issue License'}
      className={styles.modalWide}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {serverError && <div className={styles.formError}>{serverError}</div>}

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Organization</h4>
          {orgLabel ? (
            <div className={styles.summaryBox}>
              <Icon icon="mdi:office-building-outline" width={20} />
              <div className={styles.cellStack}>
                <span className={styles.cellPrimary}>{orgLabel}</span>
                {isEdit && <span className={styles.cellMuted}>{license.license_key}</span>}
              </div>
            </div>
          ) : (
            <FormField
              label="Organization"
              required
              helpText={
                !orgsLoading && !orgOptions.length
                  ? 'No approved organization without a license. Create or approve one first.'
                  : 'Only approved organizations without a license are listed.'
              }
            >
              <SelectComponent
                options={orgOptions}
                value={orgId}
                onChange={(e) => {
                  setOrgId(e.target.value);
                  setErrors((er) => ({ ...er, organization: undefined }));
                }}
                placeholder={orgsLoading ? 'Loading…' : 'Select organization'}
                isLoading={orgsLoading}
                error={errors.organization}
              />
            </FormField>
          )}
        </div>

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Limits</h4>
          <div className={styles.grid4}>
            {LIMITS.map((l) => (
              <FormField key={l.key} label={l.label} required helpText={l.help}>
                <Input
                  inputMode="numeric"
                  value={limits[l.key] ?? ''}
                  onChange={setLimit(l.key)}
                  error={errors[l.key]}
                />
              </FormField>
            ))}
          </div>
        </div>

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>{isEdit ? 'Extend validity' : 'Validity'}</h4>
          <div className={styles.presetRow}>
            {isEdit && (
              <button
                type="button"
                className={clsx(styles.preset, Number(days) === 0 && styles.presetActive)}
                onClick={() => setDays(0)}
              >
                No change
              </button>
            )}
            {VALIDITY_PRESETS.map((p) => (
              <button
                type="button"
                key={p.days}
                className={clsx(styles.preset, Number(days) === p.days && styles.presetActive)}
                onClick={() => {
                  setDays(p.days);
                  setErrors((er) => ({ ...er, days: undefined }));
                }}
              >
                {isEdit ? `+ ${p.label}` : p.label}
              </button>
            ))}
          </div>
          <div className={styles.grid2}>
            <FormField label={isEdit ? 'Add days' : 'Days'} required={!isEdit}>
              <Input
                inputMode="numeric"
                value={String(days)}
                onChange={(e) => {
                  setDays(e.target.value.replace(/[^0-9]/g, ''));
                  setErrors((er) => ({ ...er, days: undefined }));
                }}
                error={errors.days}
              />
            </FormField>
            <FormField
              label="Valid until"
              helpText={isEdit ? `Currently ${formatDate(license.valid_until)}; extends from today if already expired.` : 'Starts today.'}
            >
              <Input value={validUntilPreview} disabled readOnly />
            </FormField>
          </div>
        </div>

        <div className={styles.formSection}>
          <div className={styles.moduleHeader}>
            <h4 className={styles.sectionTitle}>
              Modules · {enabledCount}/{catalog.length || '…'}
            </h4>
            <div className={styles.presetRow}>
              <button
                type="button"
                className={styles.preset}
                onClick={() => setModules(Object.fromEntries(catalog.map((m) => [m.key, true])))}
              >
                Select all
              </button>
              <button
                type="button"
                className={styles.preset}
                onClick={() => setModules(Object.fromEntries(catalog.map((m) => [m.key, m.default])))}
              >
                Defaults
              </button>
            </div>
          </div>
          {errors.modules && <div className={styles.formError}>{errors.modules}</div>}
          <div className={styles.moduleGrid}>
            {catalog.map((m) => (
              <div key={m.key} className={clsx(styles.moduleItem, !modules[m.key] && styles.moduleItemOff)}>
                <span>{m.label}</span>
                <ToggleSwitch
                  size="sm"
                  checked={Boolean(modules[m.key])}
                  onChange={(v) => {
                    setModules((s) => ({ ...s, [m.key]: v }));
                    setErrors((er) => ({ ...er, modules: undefined }));
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className={styles.formFooter}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Issue license'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
