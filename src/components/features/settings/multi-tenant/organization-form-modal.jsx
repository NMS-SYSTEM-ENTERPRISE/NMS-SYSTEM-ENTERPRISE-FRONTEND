'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { FormField } from '@/components/ui/form-field';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { organizationApiService } from '@/services/organization-api';
import styles from './styles.module.css';
import { apiError } from './utils';

const EMPTY = {
  company_name: '',
  organization_code: '',
  email: '',
  contact_person: '',
  phone: '',
  address: '',
  auto_approve: true,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^[A-Za-z0-9_]{2,30}$/;
const PHONE_RE = /^[0-9+\-\s]{5,50}$/;

const validate = (f, isEdit) => {
  const e = {};
  if (f.company_name.trim().length < 2) e.company_name = 'Enter the company name';
  if (!isEdit && f.organization_code && !CODE_RE.test(f.organization_code))
    e.organization_code = '2–30 letters, digits or _';
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (f.contact_person.trim().length < 2) e.contact_person = 'Enter the contact person';
  if (f.phone && !PHONE_RE.test(f.phone.trim())) e.phone = 'Digits, +, - and spaces only';
  return e;
};

/**
 * Create (step 1 of onboarding) or edit an organization.
 * onSaved(organization, { created }) is called after a successful save.
 */
export const OrganizationFormModal = ({ isOpen, organization, onClose, onSaved }) => {
  const isEdit = Boolean(organization);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setServerError('');
    setForm(
      organization
        ? {
            ...EMPTY,
            company_name: organization.company_name || '',
            organization_code: organization.organization_id || '',
            email: organization.email || '',
            contact_person: organization.contact_person || '',
            phone: organization.phone || '',
            address: organization.address || '',
          }
        : EMPTY
    );
  }, [isOpen, organization]);

  const set = (key) => (e) => {
    const value = e?.target ? e.target.value : e;
    setForm((f) => ({ ...f, [key]: key === 'organization_code' ? value.toUpperCase() : value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form, isEdit);
    setErrors(found);
    if (Object.keys(found).length) return;

    const payload = {
      company_name: form.company_name.trim(),
      email: form.email.trim(),
      contact_person: form.contact_person.trim(),
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
    };
    setSaving(true);
    setServerError('');
    try {
      const saved = isEdit
        ? await organizationApiService.updateOrganization(organization.id, payload)
        : await organizationApiService.createOrganization({
            ...payload,
            organization_code: form.organization_code.trim() || null,
            auto_approve: form.auto_approve,
          });
      onSaved?.(saved, { created: !isEdit });
    } catch (err) {
      setServerError(apiError(err, 'Could not save the organization'));
    } finally {
      setSaving(false);
    }
  };

  const tenantDb = form.organization_code ? `nms_tenant_${form.organization_code.toLowerCase()}` : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? undefined : onClose}
      title={isEdit ? `Edit Organization · ${organization?.organization_id}` : 'New Organization'}
      className={styles.modalWide}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {serverError && <div className={styles.formError}>{serverError}</div>}

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Company</h4>
          <div className={styles.grid2}>
            <FormField label="Company name" required>
              <Input
                value={form.company_name}
                onChange={set('company_name')}
                placeholder="e.g. SNR Edatas Pvt Ltd"
                maxLength={255}
                error={errors.company_name}
                autoFocus
              />
            </FormField>
            <FormField
              label="Organization code"
              helpText={
                isEdit
                  ? 'The code cannot be changed.'
                  : tenantDb
                    ? `Client database: ${tenantDb}`
                    : 'Optional — generated as ORG_### if empty.'
              }
            >
              <Input
                value={form.organization_code}
                onChange={set('organization_code')}
                placeholder="e.g. SNR"
                maxLength={30}
                disabled={isEdit}
                error={errors.organization_code}
              />
            </FormField>
            <FormField label="Address" className={styles.spanAll}>
              <textarea
                className={styles.textarea}
                value={form.address}
                onChange={set('address')}
                placeholder="Street, city, country"
                maxLength={1000}
              />
            </FormField>
          </div>
        </div>

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Contact</h4>
          <div className={styles.grid2}>
            <FormField label="Contact person" required>
              <Input
                value={form.contact_person}
                onChange={set('contact_person')}
                placeholder="Full name"
                maxLength={255}
                error={errors.contact_person}
              />
            </FormField>
            <FormField label="Email" required helpText="The license key and install steps are sent here.">
              <Input
                type="email"
                value={form.email}
                onChange={set('email')}
                placeholder="admin@company.com"
                maxLength={255}
                error={errors.email}
              />
            </FormField>
            <FormField label="Phone">
              <Input
                value={form.phone}
                onChange={set('phone')}
                placeholder="+91 98765 43210"
                maxLength={50}
                error={errors.phone}
              />
            </FormField>
          </div>
        </div>

        {!isEdit && (
          <div className={styles.summaryBox}>
            <ToggleSwitch
              checked={form.auto_approve}
              onChange={(v) => setForm((f) => ({ ...f, auto_approve: v }))}
              label="Approve now"
            />
            <span className={styles.cellMuted}>
              {form.auto_approve
                ? 'You can issue the license right after saving.'
                : 'Saved as Pending — approve it before issuing a license.'}
            </span>
          </div>
        )}

        <div className={styles.formFooter}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create organization'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
