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
import { apiError, copyToClipboard, formatDate, formatDateTime } from '@/components/features/settings/license-info/utils';
import styles from './styles.module.css';

/**
 * Activation of a client server. No connection to SNR is needed:
 *   0. License agreement   only when the installer did not record it
 *   1. Activation          trial status, Hardware ID; continue the trial or request a license
 *   2. Your details        subscription: company, site, devices / users / client PCs, modules
 *                          project: details come from SNR's project file (project.snr)
 *                          -> request.req emailed to SNR, or downloaded and taken to SNR (offline site)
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
  const [kind, setKind] = useState('subscription'); // subscription | project (SNR already has the details)
  const [projectCode, setProjectCode] = useState('');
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
  const edition = status?.edition || 'both'; // saas | offline | both (set when the package was built)
  const offline = edition === 'offline';
  const project = status?.project; // from project.snr (installation email): details already known
  const [projectText, setProjectText] = useState('');
  const [importingProject, setImportingProject] = useState(false);
  const projectFileRef = useRef(null);

  // The person accepting the agreement: prefilled from the project's contact
  useEffect(() => {
    const who = project?.organization?.contact_person;
    if (who) setAcceptedBy((v) => v || who);
  }, [project]);

  const importProject = async (text) => {
    const value = (text ?? projectText).trim();
    if (!value) return;
    setImportingProject(true);
    setRequestError('');
    try {
      await licenseInfoApiService.importProject(value);
      setProjectText('');
      await refresh();
      toast.success('Project file imported');
    } catch (err) {
      setRequestError(apiError(err, 'This is not a valid project file (project.snr)'));
    } finally {
      setImportingProject(false);
    }
  };

  const onProjectFile = async (file) => {
    if (!file) return;
    if (file.size > 20000) {
      setRequestError('This file is too large to be a project file (project.snr).');
      return;
    }
    importProject(await file.text());
  };

  useEffect(() => {
    if (edition === 'offline') setKind('project');
    else if (edition === 'saas') setKind('subscription');
  }, [edition]);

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
      if (project?.online && !status?.activated) {
        // Project server that can reach SNR: get and install the license right away, then go to the login
        await autoActivate();
        return;
      }
      setStep(1);
    } catch (err) {
      setAgreementError(apiError(err, 'Could not save your acceptance'));
      if (err?.response?.status === 409) loadAgreement();
    } finally {
      setSavingAgreement(false);
    }
  };

  const [autoActivating, setAutoActivating] = useState(false);
  const [autoDone, setAutoDone] = useState(false);
  const autoActivate = async () => {
    setAutoActivating(true);
    try {
      const res = await licenseInfoApiService.createProjectRequest({});
      if (res.online?.activated) {
        setResult(res.online.state || null);
        await refresh();
        setAutoDone(true);
        setStep(4);
        return;
      }
      // SNR not reachable (or the project is full): the file way
      saveText(res.request_file, 'request.req');
      toast.error(res.online?.error || 'SNR could not be reached: request.req was saved instead');
      await refresh();
      setStep(3);
    } catch (err) {
      toast.error(apiError(err, 'Automatic activation failed'));
      setStep(1);
    } finally {
      setAutoActivating(false);
    }
  };

  // After automatic activation: show "Ready" briefly, then the login screen
  useEffect(() => {
    if (step !== 4 || !autoDone) return undefined;
    const t = setTimeout(() => {
      refresh().finally(() => router.replace('/'));
    }, 4000);
    return () => clearTimeout(t);
  }, [step, autoDone, router, refresh]);

  // Project server reopened before it got its license (page reloaded, SNR was down): carry on by itself
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || step === null || !status || !project?.online || status.activated) return;
    if (stage === 'setup' && step === 1) {
      resumed.current = true;
      autoActivate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, status, stage, project]);

  // Waiting for the license (step 3) on a project server: try SNR again every minute, quietly
  useEffect(() => {
    if (step !== 3 || !project?.online || status?.activated) return undefined;
    let busy = false;
    const t = setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const res = await licenseInfoApiService.activateOnline();
        if (res.activated) {
          setResult(res.online?.state || res.state || null);
          await refresh();
          setAutoDone(true);
          setStep(4);
        }
      } catch {
        /* still not reachable: the next try comes in a minute */
      } finally {
        busy = false;
      }
    }, 60000);
    return () => clearInterval(t);
  }, [step, project, status?.activated, refresh]);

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

  const canSendProject =
    (Boolean(project?.code) || projectCode.trim().length >= 3) && (!org.email.trim() || EMAIL_RE.test(org.email.trim())) && !sending;

  const sendProjectRequest = async (e) => {
    e?.preventDefault();
    if (!canSendProject) return;
    setSending(true);
    setRequestError('');
    try {
      const res = await licenseInfoApiService.createProjectRequest({
        project_code: project?.code ? null : projectCode.trim(),
        site: org.site.trim() || null,
        contact_person: org.contact_person.trim() || null,
        email: org.email.trim() || null,
        phone: org.phone.trim() || null,
        notes: notes.trim() || null,
      });
      if (res.online?.activated) {
        // The server reached SNR: the license was made and installed automatically
        toast.success('Activated: the license from SNR is installed');
        setResult(res.online?.state || res.state || null);
        await refresh();
        setStep(4);
        return;
      }
      // No connection to SNR (or not issued yet): the file flow. Save request.req for email / USB.
      saveText(res.request_file, 'request.req');
      if (res.online && !res.online.activated) toast.error(res.online.error || 'SNR could not be reached');
      else toast.success('request.req saved: send it to SNR');
      await refresh();
      setStep(3);
    } catch (err) {
      setRequestError(apiError(err, 'Could not create the license request'));
    } finally {
      setSending(false);
    }
  };

  const [activatingOnline, setActivatingOnline] = useState(false);
  const retryOnline = async () => {
    setActivatingOnline(true);
    try {
      const res = await licenseInfoApiService.activateOnline();
      if (res.activated) {
        toast.success('Activated: the license from SNR is installed');
        setResult(res.online?.state || res.state || null);
        await refresh();
        setStep(4);
      } else toast.error(res.error || 'SNR could not be reached');
    } catch (err) {
      toast.error(apiError(err, 'SNR could not be reached'));
    } finally {
      setActivatingOnline(false);
    }
  };

  const sendRequest = async (e) => {
    e?.preventDefault();
    if (kind === 'project') return sendProjectRequest(e);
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
  const goToApp = () => refresh().finally(() => router.replace('/'));

  const renderBody = () => {
    if (autoActivating) {
      return (
        <div className={styles.center}>
          <Icon icon="mdi:loading" className={styles.spin} width={28} />
          <span>Getting your license from SNR for this server (Hardware ID {status?.hardware_id})…</span>
        </div>
      );
    }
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
          <p className={styles.lead}>This is SNR's own server: it needs no license. Clients, projects and licenses are managed in the SNR License Portal.</p>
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
                <b>{offline ? 'Enter your project code' : edition === 'saas' ? 'Enter your details' : 'Enter your details, or your project code'}</b>
                <span>
                  {offline
                    ? 'SNR already has your company details and the agreed devices, users and modules.'
                    : edition === 'saas'
                      ? 'Company, site, and how many devices, users and client PCs you need.'
                      : 'Subscription: company, site, devices, users, client PCs. Project: your details come from the SNR project file.'}
                </span>
              </div>
            </li>
            <li>
              <Icon icon="mdi:email-fast-outline" width={20} />
              <div>
                <b>{offline ? 'Take request.req to SNR' : 'Your request goes to SNR'}</b>
                <span>
                  {offline
                    ? `A small file bound to this server's Hardware ID: email it to ${status?.snr_email || 'SNR'} from any PC, or hand it over on USB.`
                    : 'As request.req, bound to this server\'s Hardware ID, by email.'}
                </span>
              </div>
            </li>
            <li>
              <Icon icon="mdi:file-certificate-outline" width={20} />
              <div>
                <b>Import license.lic</b>
                <span>SNR sends back the license file (email or USB). It is checked on this server; no internet needed.</span>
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
          {edition === 'both' && (
          <div className={styles.kindSwitch} role="tablist">
            <button type="button" role="tab" aria-selected={kind === 'subscription'} className={clsx(styles.kindOption, kind === 'subscription' && styles.kindOptionOn)} onClick={() => setKind('subscription')}>
              <Icon icon="mdi:card-account-details-outline" width={20} />
              <span><b>Subscription</b>Enter your company, needs and modules</span>
            </button>
            <button type="button" role="tab" aria-selected={kind === 'project'} className={clsx(styles.kindOption, kind === 'project' && styles.kindOptionOn)} onClick={() => setKind('project')}>
              <Icon icon="mdi:briefcase-check-outline" width={20} />
              <span><b>Project</b>SNR already has your details (project file)</span>
            </button>
          </div>
          )}
          {kind === 'project' ? (
            project?.code ? (
              <>
                <p className={styles.lead}>
                  Your details come from SNR&apos;s project file: nothing to fill in.{' '}
                  {project.online ? (
                    <>
                      Click <b>Activate</b>: this server (Hardware ID <b className={styles.mono}>{status?.hardware_id}</b>) gets its license from SNR
                      and installs it automatically. Without a connection to SNR, request.req is saved instead: reply to the installation email with it.
                    </>
                  ) : (
                    <>
                      Click <b>Create request.req</b>; it is bound to this server&apos;s Hardware ID (<b className={styles.mono}>{status?.hardware_id}</b>).
                      Send it back to SNR (reply to the installation email, or on USB).
                    </>
                  )}
                </p>
                <div className={styles.summary}>
                  <div>
                    <span>Project</span>
                    <b>{project.name} ({project.code})</b>
                  </div>
                  <div>
                    <span>Company</span>
                    <b>{project.organization?.name || '—'}</b>
                  </div>
                  <div>
                    <span>Site</span>
                    <b>{project.organization?.site || '—'}</b>
                  </div>
                  <div>
                    <span>Contact</span>
                    <b>{[project.organization?.contact_person, project.organization?.email].filter(Boolean).join(' · ') || '—'}</b>
                  </div>
                  <div>
                    <span>Agreed</span>
                    <b>
                      {project.terms?.max_devices} devices · {project.terms?.max_users} users · {project.terms?.max_client_pcs} client PCs · until{' '}
                      {formatDate(project.terms?.valid_until)}
                    </b>
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className={styles.lead}>
                  Import the project file <b>project.snr</b> from SNR&apos;s installation email: your details are then filled in for you.
                </p>
                <div
                  className={styles.dropZone}
                  role="button"
                  tabIndex={0}
                  onClick={() => projectFileRef.current?.click()}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && projectFileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    onProjectFile(e.dataTransfer.files?.[0]);
                  }}
                >
                  <Icon icon={importingProject ? 'mdi:loading' : 'mdi:briefcase-upload-outline'} width={28} className={importingProject ? styles.spin : undefined} />
                  <b>Drop project.snr here, or click to choose it</b>
                  <input ref={projectFileRef} type="file" accept=".snr,.txt" hidden onChange={(e) => onProjectFile(e.target.files?.[0])} />
                </div>
                <details className={styles.note}>
                  <summary>No project file? Enter the project code instead</summary>
                  <div className={styles.grid2}>
                    <div className={styles.field}>
                      <label htmlFor="project-code">Project code</label>
                      <input id="project-code" className={clsx(styles.input, styles.mono)} value={projectCode} maxLength={40} placeholder="P-XXXXX"
                        onChange={(e) => setProjectCode(e.target.value.toUpperCase())} />
                    </div>
                    {field('contact_person', 'Contact person', { maxLength: 255 })}
                  </div>
                </details>
              </>
            )
          ) : (
          <>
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
          </>
          )}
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
            <button type="submit" className={styles.primary} disabled={kind === 'project' ? !canSendProject : !canSendRequest}>
              {sending ? (
                <>
                  <Icon icon="mdi:loading" className={styles.spin} /> Sending…
                </>
              ) : (
                <>
                  {kind === 'project' ? (project?.online ? 'Activate' : 'Create request.req') : 'Send license request'}{' '}
                  <Icon icon={kind === 'project' ? (project?.online ? 'mdi:shield-check-outline' : 'mdi:file-download-outline') : 'mdi:send'} />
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
          <h2 className={styles.title}>{project?.online && request?.project_code ? 'Waiting for the license from SNR' : 'Import your license'}</h2>
          {(stage === 'invalid' || ['GRACE', 'READ_ONLY', 'REMOVED'].includes(status?.status)) && status?.message && (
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
                  <b>{request.request_id}</b> · {request.organization?.name || (request.project_code ? `Project ${request.project_code}` : '')}
                  {request.organization?.site ? ` (${request.organization.site})` : ''} · {formatDateTime(request.created_at)}
                </div>
                {project?.online && request.project_code ? (
                  <span className={styles.badgeWarn}>
                    <Icon icon="mdi:shield-sync-outline" width={14} /> Retrying automatically
                  </span>
                ) : offline ? (
                  <span className={styles.badgeWarn}>
                    <Icon icon="mdi:email-arrow-right-outline" width={14} /> Send to SNR
                  </span>
                ) : email?.sent ? (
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
                  ? `Sent to ${email.to} on ${formatDateTime(email.at)}. SNR sends license.lic back${request.organization?.email ? ` to ${request.organization.email}` : ''}.`
                  : request.project_code && project?.online
                    ? 'SNR could not be reached from this server yet. It keeps trying by itself every minute while this page is open (and every 5 minutes in the background): the license is installed automatically and the login screen opens. Click Activate online to try now. Only if this server can never reach SNR: send request.req to SNR and import the license.lic you get back below.'
                  : request.project_code
                    ? project?.organization?.email
                      ? `Next: reply to SNR's installation email (sent to ${project.organization.email}) with this request.req attached; it was saved to your Downloads folder (use the button to save it again). The license is made automatically and license.lic comes back to that address within a few minutes: import it below. No email on this computer? Send it from any PC, or hand it to SNR on USB.`
                      : `Next: send request.req to SNR${status?.snr_email ? ` at ${status.snr_email}` : ''} (email it from any PC, or on USB). SNR returns license.lic: import it below.`
                    : `${email?.error || 'The request has not been sent.'} Send it again, or download request.req and email it to SNR${status?.snr_email ? ` at ${status.snr_email}` : ''}.`}
              </p>
              <div className={styles.requestActions}>
                {project?.online && (
                  <button type="button" className={styles.primary} disabled={activatingOnline} onClick={retryOnline}>
                    <Icon icon={activatingOnline ? 'mdi:loading' : 'mdi:shield-sync-outline'} className={activatingOnline ? styles.spin : undefined} /> Activate online
                  </button>
                )}
                {!offline && (
                  <button type="button" className={styles.secondary} disabled={sending} onClick={resend}>
                    <Icon icon={sending ? 'mdi:loading' : 'mdi:email-sync-outline'} className={sending ? styles.spin : undefined} /> Send again
                  </button>
                )}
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
          {autoDone ? ' The license came from SNR automatically. Opening the login screen…' : ''}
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
