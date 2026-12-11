'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { snrLogo } from '@/resources/images/logo';
import { licenseInfoApiService } from '@/services/license-info-api';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { apiError, copyToClipboard, formatDate, formatDateTime } from '@/components/features/settings/multi-tenant/utils';
import styles from './styles.module.css';

/**
 * Activation of a client server. No connection to SNR is needed:
 *   0. License agreement   only when the installer did not record it
 *   1. Activation          trial status, Hardware ID; continue the trial or request a license
 *   2. Your details        company, site, devices / users / client PCs, modules -> request.req emailed to SNR
 *   3. Import license      import license.lic from SNR (verified on this server)
 *   4. Ready
 */
const STEPS = [
  { key: 'agreement', label: 'License agreement', icon: 'mdi:file-document-check-outline' },
  { key: 'activation', label: 'Activation', icon: 'mdi:shield-key-outline' },
  { key: 'details', label: 'Your details', icon: 'mdi:domain' },
  { key: 'import', label: 'Import license', icon: 'mdi:file-certificate-outline' },
  { key: 'done', label: 'Ready', icon: 'mdi:check-decagram-outline' },
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digits = (v) => v.replace(/\D/g, '').slice(0, 7);

const saveText = (text, name) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

const SetupScreen = () => {
  const router = useRouter();
  const { status, loading, isCentral, refresh } = useDeploymentMode();
  const [step, setStep] = useState(null);

  // Agreement
  const [agreement, setAgreement] = useState(null);
  const [agreementError, setAgreementError] = useState('');
  const [readToEnd, setReadToEnd] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [acceptedBy, setAcceptedBy] = useState('');
  const [savingAgreement, setSavingAgreement] = useState(false);
  const textRef = useRef(null);

  // Request
  const [catalog, setCatalog] = useState([]);
  const [org, setOrg] = useState({ name: '', site: '', contact_person: '', email: '', phone: '', address: '' });
  const [modules, setModules] = useState({});
  const [needs, setNeeds] = useState({ max_devices: '', max_users: '', max_client_pcs: '' });
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState('');

  // License import
  const [licenseText, setLicenseText] = useState('');
  const [licenseName, setLicenseName] = useState('');
  const [installing, setInstalling] = useState(false);
  const [keyError, setKeyError] = useState('');
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);

  const request = status?.request;
  const stage = status?.stage;
  const trial = status?.trial;
  const inTrial = status?.status === 'TRIAL';

  // Start where this server is
  useEffect(() => {
    if (step !== null || !status) return;
    if (stage === 'agreement') setStep(0);
    else if (stage === 'awaiting_key' || stage === 'invalid' || status.status === 'READ_ONLY' || status.status === 'GRACE') setStep(3);
    else setStep(1);
  }, [status, stage, step]);

  const loadAgreement = useCallback(async () => {
    setAgreementError('');
    try {
      setAgreement(await licenseInfoApiService.getAgreement());
    } catch (err) {
      setAgreementError(apiError(err, 'Could not load the license agreement'));
    }
  }, []);

  useEffect(() => {
    loadAgreement();
    licenseInfoApiService
      .getModules()
      .then((list) => {
        setCatalog(list);
        setModules(Object.fromEntries(list.map((m) => [m.key, Boolean(m.default)])));
      })
      .catch(() => {});
  }, [loadAgreement]);

  useEffect(() => {
    const el = textRef.current;
    if (step === 0 && el && el.scrollHeight <= el.clientHeight + 8) setReadToEnd(true);
  }, [step, agreement]);

  const onAgreementScroll = (e) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 16) setReadToEnd(true);
  };

  const acceptAgreement = async () => {
    setSavingAgreement(true);
    setAgreementError('');
    try {
      await licenseInfoApiService.acceptAgreement({
        accept_agreement: true,
        agreement_version: agreement.version,
        accepted_by: acceptedBy.trim(),
      });
      setOrg((o) => ({ ...o, contact_person: o.contact_person || acceptedBy.trim() }));
      await refresh();
      setStep(1);
    } catch (err) {
      setAgreementError(apiError(err, 'Could not save your acceptance'));
      if (err?.response?.status === 409) loadAgreement();
    } finally {
      setSavingAgreement(false);
    }
  };

  const canContinueAgreement = agreement && readToEnd && accepted && acceptedBy.trim().length >= 2 && !savingAgreement;
  const selectedModules = Object.keys(modules).filter((k) => modules[k]);
  const canSendRequest =
    org.name.trim().length >= 2 &&
    org.contact_person.trim().length >= 2 &&
    EMAIL_RE.test(org.email.trim()) &&
    Number(needs.max_devices) > 0 &&
    Number(needs.max_users) > 0 &&
    Number(needs.max_client_pcs) > 0 &&
    selectedModules.length > 0 &&
    !sending;

  const sendRequest = async (e) => {
    e?.preventDefault();
    if (!canSendRequest) return;
    setSending(true);
    setRequestError('');
    try {
      const res = await licenseInfoApiService.createRequest({
        organization: Object.fromEntries(Object.entries(org).map(([k, v]) => [k, v.trim() || null])),
        modules: selectedModules,
        max_devices: Number(needs.max_devices),
        max_users: Number(needs.max_users),
        max_client_pcs: Number(needs.max_client_pcs),
        notes: notes.trim() || null,
      });
      if (res.email?.sent) toast.success(`License request sent to SNR (${res.email.to})`);
      else saveText(res.request_file, 'request.req');
      await refresh();
      setStep(3);
    } catch (err) {
      setRequestError(apiError(err, 'Could not create the license request'));
    } finally {
      setSending(false);
    }
  };

  const resend = async () => {
    setSending(true);
    try {
      const res = await licenseInfoApiService.resendRequest();
      if (res.email?.sent) toast.success(`Request sent to ${res.email.to}`);
      else toast.error(res.email?.error || 'The request could not be sent');
      await refresh();
    } catch (err) {
      toast.error(apiError(err, 'The request could not be sent'));
    } finally {
      setSending(false);
    }
  };

  const downloadRequest = async () => {
    try {
      saveText(await licenseInfoApiService.downloadRequest(), 'request.req');
    } catch (err) {
      toast.error(apiError(err, 'Could not download request.req'));
    }
  };

  const onLicenseFile = async (file) => {
    if (!file) return;
    if (file.size > 50000) {
      setKeyError('This file is too large to be a license file (license.lic).');
      return;
    }
    setKeyError('');
    setLicenseName(file.name);
    setLicenseText(await file.text());
  };

  const installLicense = async (e) => {
    e?.preventDefault();
    if (licenseText.trim().length < 20) return;
    setInstalling(true);
    setKeyError('');
    try {
      const res = await licenseInfoApiService.installKey(licenseText);
      setResult(res);
      setStep(4);
      refresh();
    } catch (err) {
      setKeyError(apiError(err, 'The license could not be imported'));
    } finally {
      setInstalling(false);
    }
  };

  const enabledModules = useMemo(() => (result?.modules || []).filter((m) => m.enabled), [result]);
  const licensed = status?.active && status?.activated && !['GRACE', 'READ_ONLY'].includes(status?.status) && !result;
  const currentStep = licensed ? 4 : step ?? 1;
  const goToApp = () => router.replace('/');

  const renderBody = () => {
    if (loading || step === null) {
      return (
        <div className={styles.center}>
          <Icon icon="mdi:loading" className={styles.spin} width={28} />
          <span>Checking this server…</span>
        </div>
      );
    }

    if (isCentral) {
      return (
        <div className={styles.panel}>
          <h2 className={styles.title}>No activation needed</h2>
          <p className={styles.lead}>This is the SNR management server. Customer licenses are issued with the SNR License Generator.</p>
          <div className={styles.actions}>
            <span />
            <button type="button" className={styles.primary} onClick={goToApp}>
              Go to sign in <Icon icon="mdi:arrow-right" />
            </button>
          </div>
        </div>
      );
    }

    if (licensed && step !== 3) {
      return (
        <div className={styles.panel}>
          <div className={styles.successIcon}>
            <Icon icon="mdi:check-circle" width={44} />
          </div>
          <h2 className={styles.title}>This server is licensed</h2>
          <p className={styles.lead}>
            Licensed to <b>{status.organization_name || status.organization_code}</b>
            {status.valid_until ? <> until <b>{formatDate(status.valid_until)}</b></> : null}.
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={() => setStep(2)}>
              Renew / change license
            </button>
            <button type="button" className={styles.primary} onClick={goToApp}>
              Continue <Icon icon="mdi:arrow-right" />
            </button>
          </div>
        </div>
      );
    }

    if (step === 0) {
      return (
        <div className={styles.panel}>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>License agreement</h2>
            {agreement && <span className={styles.version}>Version {agreement.version}</span>}
          </div>
          {agreementError && (
            <div className={styles.alertError}>
              <Icon icon="mdi:alert-circle-outline" width={18} />
              <span>{agreementError}</span>
              {!agreement && (
                <button type="button" className={styles.link} onClick={loadAgreement}>
                  Retry
                </button>
              )}
            </div>
          )}
          <pre ref={textRef} className={styles.agreementText} onScroll={onAgreementScroll} tabIndex={0}>
            {agreement ? agreement.text : 'Loading…'}
          </pre>
          <label className={clsx(styles.checkbox, !readToEnd && styles.disabled)}>
            <input type="checkbox" checked={accepted} disabled={!readToEnd} onChange={(e) => setAccepted(e.target.checked)} />
            <span>
              I have read and agree to the license agreement on behalf of my organization.
              {!readToEnd && <em className={styles.hint}> Scroll to the end of the agreement to accept it.</em>}
            </span>
          </label>
          <div className={styles.field}>
            <label htmlFor="accepted-by">Your full name</label>
            <input
              id="accepted-by"
              className={styles.input}
              value={acceptedBy}
              maxLength={255}
              placeholder="Name of the person accepting"
              onChange={(e) => setAcceptedBy(e.target.value)}
            />
          </div>
          <div className={styles.actions}>
            <span />
            <button type="button" className={styles.primary} disabled={!canContinueAgreement} onClick={acceptAgreement}>
              {savingAgreement ? <Icon icon="mdi:loading" className={styles.spin} /> : null} I agree <Icon icon="mdi:arrow-right" />
            </button>
          </div>
        </div>
      );
    }

    if (step === 1) {
      const ended = status?.status === 'TRIAL_ENDED';
      return (
        <div className={styles.panel}>
          <span className={styles.eyebrow}>Activation</span>
          <h2 className={styles.title}>{ended ? 'Your free trial has ended' : 'Activate this server'}</h2>
          {inTrial && (
            <div className={styles.alertWarn}>
              <Icon icon="mdi:timer-sand" width={18} />
              <span>
                Free trial: <b>{trial?.days_remaining} day(s) left</b> (until {formatDateTime(trial?.ends_at)}). Everything works during the
                trial; after that the software stops until it is licensed.
              </span>
            </div>
          )}
          {ended && (
            <div className={styles.alertError}>
              <Icon icon="mdi:lock-outline" width={18} />
              <span>{status?.reason || status?.message || 'The free trial has ended.'} Request a license below.</span>
            </div>
          )}
          <ul className={styles.checklist}>
            <li>
              <Icon icon="mdi:domain" width={20} />
              <div>
                <b>Enter your details</b>
                <span>Company, site, and how many devices, users and client PCs you need.</span>
              </div>
            </li>
            <li>
              <Icon icon="mdi:email-fast-outline" width={20} />
              <div>
                <b>Your request goes to SNR by email</b>
                <span>As request.req, bound to this server&apos;s Hardware ID.</span>
              </div>
            </li>
            <li>
              <Icon icon="mdi:file-certificate-outline" width={20} />
              <div>
                <b>Import license.lic</b>
                <span>SNR emails you the license file once the request is approved.</span>
              </div>
            </li>
          </ul>
          <div className={styles.summary}>
            <div>
              <span>Hardware ID</span>
              <b className={styles.mono}>{status?.hardware_id || '—'}</b>
            </div>
            <div>
              <span>Installation</span>
              <b>{status?.installation_id || '—'}</b>
            </div>
          </div>
          <div className={styles.actions}>
            {inTrial ? (
              <button type="button" className={styles.secondary} onClick={goToApp}>
                Continue the trial
              </button>
            ) : (
              <button type="button" className={styles.secondary} onClick={() => setStep(3)}>
                I already have license.lic
              </button>
            )}
            <button type="button" className={styles.primary} onClick={() => setStep(2)}>
              Request a license <Icon icon="mdi:arrow-right" />
            </button>
          </div>
        </div>
      );
    }

    if (step === 2) {
      const field = (key, label, props = {}) => (
        <div className={styles.field}>
          <label htmlFor={`org-${key}`}>{label}</label>
          <input
            id={`org-${key}`}
            className={styles.input}
            value={org[key]}
            onChange={(e) => setOrg((o) => ({ ...o, [key]: e.target.value }))}
            {...props}
          />
        </div>
      );
      const need = (key, label) => (
        <div className={styles.field}>
          <label htmlFor={`need-${key}`}>{label}</label>
          <input
            id={`need-${key}`}
            className={styles.input}
            inputMode="numeric"
            value={needs[key]}
            onChange={(e) => setNeeds((n) => ({ ...n, [key]: digits(e.target.value) }))}
          />
        </div>
      );
      return (
        <form className={styles.panel} onSubmit={sendRequest}>
          <h2 className={styles.title}>Your details</h2>
          <p className={styles.lead}>SNR reviews this request and emails the license file (license.lic) to the address below.</p>
          <div className={styles.grid2}>
            {field('name', 'Company name *', { maxLength: 255, autoFocus: true })}
            {field('site', 'Site / location', { maxLength: 255, placeholder: 'e.g. Chennai data centre' })}
            {field('contact_person', 'Contact person *', { maxLength: 255 })}
            {field('email', 'Email (license is sent here) *', { type: 'email', maxLength: 255 })}
            {field('phone', 'Phone', { maxLength: 50 })}
            {field('address', 'Address', { maxLength: 500 })}
          </div>
          <span className={styles.sectionLabel}>What you need</span>
          <div className={styles.grid3}>
            {need('max_devices', 'Devices *')}
            {need('max_users', 'Users / logins *')}
            {need('max_client_pcs', 'Client PCs *')}
          </div>
          <span className={styles.sectionLabel}>Modules ({selectedModules.length} selected)</span>
          <div className={styles.moduleGrid}>
            {catalog.map((m) => (
              <label key={m.key} className={clsx(styles.moduleOption, modules[m.key] && styles.moduleOptionOn)}>
                <input type="checkbox" checked={Boolean(modules[m.key])} onChange={(e) => setModules((s) => ({ ...s, [m.key]: e.target.checked }))} />
                {m.label}
              </label>
            ))}
          </div>
          <div className={styles.field}>
            <label htmlFor="notes">Notes for SNR</label>
            <textarea id="notes" className={styles.textarea} rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {requestError && (
            <div className={styles.alertError}>
              <Icon icon="mdi:alert-circle-outline" width={18} />
              <span>{requestError}</span>
            </div>
          )}
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} disabled={sending} onClick={() => setStep(1)}>
              <Icon icon="mdi:arrow-left" /> Back
            </button>
            <button type="submit" className={styles.primary} disabled={!canSendRequest}>
              {sending ? (
                <>
                  <Icon icon="mdi:loading" className={styles.spin} /> Sending…
                </>
              ) : (
                <>
                  Send license request <Icon icon="mdi:send" />
                </>
              )}
            </button>
          </div>
        </form>
      );
    }

    if (step === 3) {
      const email = request?.email;
      return (
        <form className={styles.panel} onSubmit={installLicense}>
          <h2 className={styles.title}>Import your license</h2>
          {(stage === 'invalid' || ['GRACE', 'READ_ONLY'].includes(status?.status)) && status?.message && (
            <div className={styles.alertWarn}>
              <Icon icon="mdi:alert-outline" width={18} />
              <span>{status.message}</span>
            </div>
          )}
          {request && (
            <div className={styles.requestBox}>
              <div className={styles.requestHead}>
                <div>
                  <span className={styles.sectionLabel}>License request</span>
                  <b>{request.request_id}</b> · {request.organization?.name}
                  {request.organization?.site ? ` (${request.organization.site})` : ''} · {formatDateTime(request.created_at)}
                </div>
                {email?.sent ? (
                  <span className={styles.badgeOk}>
                    <Icon icon="mdi:email-check-outline" width={14} /> Sent to SNR
                  </span>
                ) : (
                  <span className={styles.badgeWarn}>
                    <Icon icon="mdi:email-alert-outline" width={14} /> Not sent
                  </span>
                )}
              </div>
              <p className={styles.note}>
                {email?.sent
                  ? `Sent to ${email.to} on ${formatDateTime(email.at)}. SNR emails license.lic to ${request.organization?.email}.`
                  : `${email?.error || 'The request has not been sent.'} Send it again, or download request.req and email it to SNR.`}
              </p>
              <div className={styles.requestActions}>
                <button type="button" className={styles.secondary} disabled={sending} onClick={resend}>
                  <Icon icon={sending ? 'mdi:loading' : 'mdi:email-sync-outline'} className={sending ? styles.spin : undefined} /> Send again
                </button>
                <button type="button" className={styles.secondary} onClick={downloadRequest}>
                  <Icon icon="mdi:download" /> request.req
                </button>
                <button type="button" className={styles.link} onClick={() => setStep(2)}>
                  New request
                </button>
              </div>
            </div>
          )}
          {!request && (
            <p className={styles.lead}>
              Import the license.lic file from SNR, or{' '}
              <button type="button" className={styles.link} onClick={() => setStep(2)}>
                send a license request
              </button>
              .
            </p>
          )}

          <div
            className={styles.dropZone}
            role="button"
            tabIndex={0}
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onLicenseFile(e.dataTransfer.files?.[0]);
            }}
          >
            <Icon icon={licenseName ? 'mdi:file-check-outline' : 'mdi:file-upload-outline'} width={28} />
            <span>{licenseName ? <b>{licenseName}</b> : <>Drop <b>license.lic</b> here or click to choose the file</>}</span>
            <input
              ref={fileRef}
              type="file"
              accept=".lic,text/plain"
              hidden
              onChange={(e) => {
                onLicenseFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <details className={styles.pasteBox}>
            <summary>Or paste the content of license.lic</summary>
            <textarea
              className={clsx(styles.textarea, styles.mono)}
              rows={5}
              spellCheck={false}
              placeholder="# SNR NMS license&#10;SNR1.eyJ..."
              value={licenseText}
              onChange={(e) => {
                setLicenseText(e.target.value);
                setLicenseName('');
              }}
            />
          </details>
          {keyError && (
            <div className={styles.alertError}>
              <Icon icon="mdi:alert-circle-outline" width={18} />
              <span>{keyError}</span>
            </div>
          )}
          <div className={styles.actions}>
            <span className={styles.note}>
              Hardware ID: <span className={styles.mono}>{status?.hardware_id}</span>
            </span>
            <button type="submit" className={styles.primary} disabled={installing || licenseText.trim().length < 20}>
              {installing ? (
                <>
                  <Icon icon="mdi:loading" className={styles.spin} /> Checking…
                </>
              ) : (
                <>
                  Activate <Icon icon="mdi:shield-check-outline" />
                </>
              )}
            </button>
          </div>
        </form>
      );
    }

    // step 4: done
    return (
      <div className={styles.panel}>
        <div className={styles.successIcon}>
          <Icon icon="mdi:check-circle" width={44} />
        </div>
        <h2 className={styles.title}>Server activated</h2>
        <p className={styles.lead}>
          Licensed to <b>{result?.organization?.name || result?.organization?.code}</b>
          {result?.valid_until ? <> until <b>{formatDate(result.valid_until)}</b></> : null}
          {result?.days_remaining != null ? ` (${result.days_remaining} days)` : ''}.
        </p>
        <div className={styles.summary}>
          <div>
            <span>Devices</span>
            <b>{result?.limits?.max_devices ?? 'Unlimited'}</b>
          </div>
          <div>
            <span>Users / Client PCs</span>
            <b>
              {result?.limits?.max_users ?? '—'} / {result?.limits?.max_client_pcs ?? '—'}
            </b>
          </div>
        </div>
        {enabledModules.length > 0 && (
          <>
            <span className={styles.sectionLabel}>Licensed modules ({enabledModules.length})</span>
            <div className={styles.chips}>
              {enabledModules.map((m) => (
                <span key={m.key} className={styles.chip}>
                  <Icon icon="mdi:check" width={14} /> {m.label}
                </span>
              ))}
            </div>
          </>
        )}
        <p className={styles.note}>
          First sign in: <b>admin</b> / <b>admin@123</b> — change the password after signing in.
        </p>
        <div className={styles.actions}>
          <span />
          <button type="button" className={styles.primary} onClick={goToApp}>
            Continue <Icon icon="mdi:arrow-right" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <aside className={styles.rail}>
          <div className={styles.railHeader}>
            <span className={styles.railEyebrow}>SNR NMS</span>
            <h1>Activation</h1>
          </div>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => (
              <li key={s.key} className={clsx(styles.step, i === currentStep && styles.stepActive, i < currentStep && styles.stepDone)}>
                <span className={styles.stepIcon}>
                  <Icon icon={i < currentStep ? 'mdi:check' : s.icon} width={18} />
                </span>
                <span>{s.label}</span>
              </li>
            ))}
          </ol>
          <div className={styles.railFooter}>
            <Icon icon="mdi:shield-lock-outline" width={16} />
            Data and license stay on this server
          </div>
        </aside>
        <section className={styles.content}>
          <div className={styles.logo}>
            <Image src={snrLogo} alt="SNR Edatas" width={150} height={48} priority style={{ objectFit: 'contain' }} />
          </div>
          {renderBody()}
        </section>
      </div>
    </div>
  );
};

export default SetupScreen;
