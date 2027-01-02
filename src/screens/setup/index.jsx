'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { toast } from 'sonner';
import { snrLogo } from '@/resources/images/logo';
import { licenseInfoApiService } from '@/services/license-info-api';
import { useAuthContext } from '@/hooks/useauth';
import { usePermissions } from '@/hooks/usePermissions';
import { useDeploymentMode } from '@/hooks/use-deployment-mode';
import { apiError, copyToClipboard, formatDate, formatDateTime, formatLicenseDay } from '@/components/features/settings/license-info/utils';
import { formatTimesInText } from '@/utils/time';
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
// Shown while the request has not reached SNR because this server cannot send mail yet.
// Settings can be changed only during the trial or with a license that is not read-only.
const getNoMailServerText = (status) =>
  `This server could not email SNR by itself: it has no mail server yet. ${
    status?.active && !status.read_only
      ? `Set one in Settings › Mail Server${status.status === 'TRIAL' ? ' (sign in, the trial is running)' : ''} and request.req goes to SNR automatically. Or send it yourself now: `
      : 'Send it yourself: '
  }`;

const STEPS = [
  { key: 'agreement', label: 'License agreement', icon: 'mdi:file-document-check-outline' },
  { key: 'activation', label: 'Activation', icon: 'mdi:shield-key-outline' },
  { key: 'details', label: 'Your details', icon: 'mdi:domain' },
  { key: 'import', label: 'Import license', icon: 'mdi:file-certificate-outline' },
  { key: 'done', label: 'Ready', icon: 'mdi:check-decagram-outline' },
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Boxes to tick when accepting the agreement (the server sends the current list; this one is the fallback)
const DEFAULT_CONFIRMATIONS = [
  {
    key: 'terms',
    label: 'I have read and agree to the license agreement, and I am authorized to accept it on behalf of my organization.',
  },
  {
    key: 'license',
    label: "I understand that the license is bound to this server's hardware (Hardware ID) and that this server sends its license request and status reports to SNR.",
  },
];

// Project codes from SNR: P-XXXXXC (5 characters + a check character, Luhn mod 32 - same rule as the License
// Portal and the backend). A mistyped or made-up code is refused here, before anything is sent.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const projectCodeValid = (code) => {
  const body = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (body.length !== 7 || body[0] !== 'P' || [...body.slice(1)].some((c) => !CODE_CHARS.includes(c))) return false;
  let total = 0;
  let factor = 1;
  for (const ch of [...body.slice(1)].reverse()) {
    const addend = factor * CODE_CHARS.indexOf(ch);
    factor = factor === 1 ? 2 : 1;
    total += Math.floor(addend / 32) + (addend % 32);
  }
  return total % 32 === 0;
};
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
  const { isLoggedIn } = useAuthContext();
  const { isAdmin } = usePermissions();
  // Like the API: open until a license works here, then only for administrators
  const isLicenseInstalled = Boolean(status?.active && status?.activated);
  const canChange = !isLicenseInstalled || isAdmin;
  const [step, setStep] = useState(null);
  // "Renew / change license" on a licensed server: show the request / import steps instead of "licensed"
  const [renewing, setRenewing] = useState(false);

  // Agreement
  const [agreement, setAgreement] = useState(null);
  const [agreementError, setAgreementError] = useState('');
  const [readToEnd, setReadToEnd] = useState(false);
  const [confirmed, setConfirmed] = useState({}); // key -> ticked
  const [savingAgreement, setSavingAgreement] = useState(false);
  const textRef = useRef(null);

  // Request
  const [catalog, setCatalog] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [org, setOrg] = useState({ name: '', site: '', contact_person: '', email: '', phone: '', address: '' });
  const [modules, setModules] = useState({});
  const [needs, setNeeds] = useState({ max_devices: '', max_users: '', max_client_pcs: '' });
  const [notes, setNotes] = useState('');
  const [reviewing, setReviewing] = useState(false); // Back from "Import your license": details shown read-only
  useEffect(() => {
    if (step === 1 || step >= 3) setReviewing(false);
  }, [step]);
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
  const [isFirstActivation, setIsFirstActivation] = useState(null); // null: not known
  const fileRef = useRef(null);

  const request = status?.request;
  const stage = status?.stage;
  const trial = status?.trial;
  const inTrial = status?.status === 'TRIAL';
  const edition = status?.edition || 'both'; // saas | offline | both (set when the package was built)
  const offline = edition === 'offline';
  const project = status?.project; // from project.snr (installation email): details already known
  // This server can reach the SNR portal (address in the package): a request with the project code goes there
  // directly (no password on this server); else the client emails request.req from their own mailbox.
  const pendingCode = status?.request?.project_code;
  const onlineHere = Boolean(project?.online || (offline && status?.portal_online && pendingCode));
  const notFound = status?.online_result?.not_found && status.online_result.request_id === status?.request?.request_id
    ? status.online_result.error : '';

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

  const loadModules = useCallback(async () => {
    setCatalogError('');
    try {
      const list = await licenseInfoApiService.getModules();
      setCatalog(list);
      // Keep what is chosen already (the modules of the stored request)
      setModules((chosen) =>
        Object.keys(chosen).length ? chosen : Object.fromEntries(list.map((m) => [m.key, Boolean(m.default)]))
      );
    } catch (err) {
      setCatalogError(apiError(err, 'Could not load the modules'));
    }
  }, []);

  useEffect(() => {
    loadAgreement();
    loadModules();
  }, [loadAgreement, loadModules]);

  // A license was installed. `status` is still the one from before: without a license until now, and not taken
  // off a license by SNR, this is the first activation.
  const showActivated = (license) => {
    setIsFirstActivation(typeof status?.activated === 'boolean' ? !status.activated && status.status !== 'REMOVED' : null);
    setResult(license);
  };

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
        confirmations: confirmations.filter((c) => confirmed[c.key]).map((c) => c.key),
      });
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
    resumed.current = true; // not once more by itself when it fails
    setAutoActivating(true);
    try {
      const res = await licenseInfoApiService.createProjectRequest({});
      if (res.online?.activated) {
        showActivated(res.online.state || null);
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
      autoActivate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, status, stage, project]);

  // Waiting for the license (step 3) on a project server: try SNR again every minute, quietly
  useEffect(() => {
    if (step !== 3 || !onlineHere || notFound || status?.activated) return undefined;
    let busy = false;
    const t = setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const res = await licenseInfoApiService.activateOnline();
        if (res.activated) {
          showActivated(res.online?.state || res.state || null);
          await refresh();
          setAutoDone(true);
          setStep(4);
        } else if (res.not_found) {
          await refresh();   // SNR has no project with this code: stop trying, show it
        }
      } catch {
        await refresh().catch(() => {});   // not reachable yet, or already licensed meanwhile (status shows it)
      } finally {
        busy = false;
      }
    }, 60000);
    return () => clearInterval(t);
  }, [step, onlineHere, notFound, status?.activated, refresh]);

  // Waiting for the license (step 3): re-read the status each minute. The server may get its license by
  // itself (online activation in the background) or email request.req once it has a mail server; the page
  // then shows "licensed" / "Sent to SNR" without a reload
  useEffect(() => {
    if (step !== 3 || renewing || status?.activated) return undefined;
    const t = setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 60000);
    return () => clearInterval(t);
  }, [step, renewing, status?.activated, refresh]);

  const confirmations = agreement?.confirmations?.length ? agreement.confirmations : DEFAULT_CONFIRMATIONS;
  const allConfirmed = confirmations.every((c) => confirmed[c.key]);
  const canContinueAgreement = agreement && readToEnd && allConfirmed && !savingAgreement;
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

  // Only the project code is asked for; what was typed on the Subscription tab does not count here
  const canSendProject = (project?.code || projectCodeValid(projectCode)) && !sending;

  // Tells the client why "Request license" is still disabled
  const projectMissing = project?.code || sending || projectCodeValid(projectCode) ? '' : 'Enter a valid project code';

  const sendProjectRequest = async (e) => {
    e?.preventDefault();
    if (!canSendProject) return;
    setSending(true);
    setRequestError('');
    try {
      const res = await licenseInfoApiService.createProjectRequest({
        project_code: project?.code ? null : projectCode.trim(),
      });
      if (res.online?.activated) {
        // The server reached SNR: the license was made and installed automatically
        toast.success('Activated: the license from SNR is installed');
        showActivated(res.online?.state || res.state || null);
        await refresh();
        setStep(4);
        return;
      }
      if (res.online?.not_found) {
        // The portal answered at once: no project with this code. Stay here so the code can be corrected.
        setRequestError(res.online.error);
        await refresh();
        return;
      }
      if (res.online?.reachable) {
        toast.success(
          status?.activated
            ? 'Request received by SNR. This server asks SNR once a day for the new license'
            : 'Request received by SNR: the license is installed here as soon as SNR issues it'
        );
        await refresh();
        setStep(3);
        return;
      }
      if (res.email?.sent) {
        // Emailed to SNR by this server: SNR issues the license and emails license.lic back
        toast.success(`License request sent to SNR (${res.email.to}). license.lic comes back by email: import it here.`);
      } else {
        // Neither online nor email worked: the file flow. Save request.req for email / USB.
        saveText(res.request_file, 'request.req');
        toast.success(`request.req saved: email it to SNR${status?.snr_email ? ` (${status.snr_email})` : ''} from your own email`);
      }
      await refresh();
      setStep(3);
    } catch (err) {
      // The server may have finished the request after the page stopped waiting: then go on with it
      const before = status?.request?.request_id;
      const now = await refresh().catch(() => null);
      if (now?.request?.request_id && now.request.request_id !== before) {
        toast.success('License request created: download request.req on the next page and email it to SNR');
        setStep(3);
      } else {
        setRequestError(apiError(err, 'Could not create the license request'));
      }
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
        showActivated(res.online?.state || res.state || null);
        await refresh();
        setStep(4);
      } else {
        toast.error(res.error || 'SNR could not be reached');
        if (res.not_found) await refresh();
      }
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
      else {
        saveText(res.request_file, 'request.req');
        toast.success(`request.req saved: email it to SNR${status?.snr_email ? ` (${status.snr_email})` : ''} from your own email`);
      }
      await refresh();
      setStep(3);
    } catch (err) {
      // The server may have finished the request after the page stopped waiting: then go on with it
      const before = status?.request?.request_id;
      const now = await refresh().catch(() => null);
      if (now?.request?.request_id && now.request.request_id !== before) {
        toast.success('License request created: download request.req on the next page and email it to SNR');
        setStep(3);
      } else {
        setRequestError(apiError(err, 'Could not create the license request'));
      }
    } finally {
      setSending(false);
    }
  };

  // Back from the request screen: show the details of the stored request again (changing them and
  // sending makes a new request that replaces this one)
  const editRequest = (readOnly = false) => {
    if (request) {
      const o = request.organization || {};
      setOrg((s) => Object.fromEntries(Object.keys(s).map((k) => [k, o[k] ?? s[k] ?? ''])));
      if (request.project_code) {
        setKind('project');
        setProjectCode(request.project_code);
      }
      const r = request.requested || {};
      setNeeds((s) => Object.fromEntries(Object.keys(s).map((k) => [k, r[k] != null ? String(r[k]) : s[k]])));
      if (request.modules?.length) setModules(Object.fromEntries(request.modules.map((k) => [k, true])));
      if (request.notes) setNotes(request.notes);
    }
    setRequestError('');
    setReviewing(readOnly);
    setStep(2);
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
      showActivated(res);
      setStep(4);
      refresh();
    } catch (err) {
      setKeyError(apiError(err, 'The license could not be imported'));
      refresh().catch(() => {});   // e.g. the server got its license meanwhile: the page then shows it
    } finally {
      setInstalling(false);
    }
  };

  const enabledModules = useMemo(() => (result?.modules || []).filter((m) => m.enabled), [result]);
  const licensed = status?.active && status?.activated && !['GRACE', 'READ_ONLY'].includes(status?.status) && !result;
  // Still checking the server (step not known yet): no step is shown as done or current
  const currentStep = licensed ? 4 : reviewing ? 3 : step ?? -1; // viewing an earlier step: progress stays at "Import"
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
    if (loading || step === null || (isLicenseInstalled && isLoggedIn && isAdmin === null)) {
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

    if (licensed && !renewing) {
      return (
        <div className={styles.panel}>
          <div className={styles.successIcon}>
            <Icon icon="mdi:check-circle" width={44} />
          </div>
          <h2 className={styles.title}>This server is licensed</h2>
          {status?.warning && status?.message && (
            <div className={styles.alertWarn}>
              <Icon icon="mdi:alert-outline" width={18} />
              <span>{formatTimesInText(status.message)}</span>
            </div>
          )}
          <p className={styles.lead}>
            Licensed to <b>{status.organization_name || status.organization_code}</b>
            {status.valid_until ? <> until <b>{formatLicenseDay(status.valid_until)}</b></> : null}.
          </p>
          <div className={styles.actions}>
            {canChange ? (
              <button type="button" className={styles.secondary} onClick={() => { setRenewing(true); setStep(2); }}>
                Renew / change license
              </button>
            ) : (
              <span />
            )}
            <button type="button" className={styles.primary} onClick={goToApp}>
              Continue <Icon icon="mdi:arrow-right" />
            </button>
          </div>
        </div>
      );
    }

    // The license has expired (GRACE, READ_ONLY)
    if (!canChange && !result) {
      return (
        <div className={styles.panel}>
          <h2 className={styles.title}>Renew the license</h2>
          {status?.message && (
            <div className={styles.alertWarn}>
              <Icon icon="mdi:alert-outline" width={18} />
              <span>{formatTimesInText(status.message)}</span>
            </div>
          )}
          <p className={styles.lead}>
            {isLoggedIn ? 'Only administrators can change the license. Ask your administrator.' : 'Sign in as an administrator and open this page again.'}
          </p>
          <div className={styles.actions}>
            <span />
            <button type="button" className={styles.primary} onClick={goToApp}>
              {isLoggedIn ? 'Continue' : 'Go to sign in'} <Icon icon="mdi:arrow-right" />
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
          {reviewing ? (
            <>
              <p className={styles.note}>
                Accepted{status?.agreement?.accepted_by ? <> by <b>{status.agreement.accepted_by}</b></> : null}
                {status?.agreement?.accepted_at ? <> on {formatDateTime(status.agreement.accepted_at)}</> : null}
                {status?.agreement?.version ? <> (version {status.agreement.version})</> : null}.
              </p>
              <div className={styles.actions}>
                <span />
                <button type="button" className={styles.primary} onClick={() => setStep(3)}>
                  Continue <Icon icon="mdi:arrow-right" />
                </button>
              </div>
            </>
          ) : (
          <>
          {!readToEnd && <p className={styles.hint}>Scroll to the end of the agreement to accept it.</p>}
          <div className={styles.confirmations}>
            {confirmations.map((c) => (
              <label key={c.key} className={clsx(styles.checkbox, !readToEnd && styles.disabled)}>
                <input
                  type="checkbox"
                  checked={Boolean(confirmed[c.key])}
                  disabled={!readToEnd}
                  onChange={(e) => setConfirmed((v) => ({ ...v, [c.key]: e.target.checked }))}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>
          <div className={styles.actions}>
            <span />
            <button type="button" className={styles.primary} disabled={!canContinueAgreement} onClick={acceptAgreement}>
              {savingAgreement ? <Icon icon="mdi:loading" className={styles.spin} /> : null} I agree <Icon icon="mdi:arrow-right" />
            </button>
          </div>
          </>
          )}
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
              <span>{formatTimesInText(status?.reason || status?.message) || 'The free trial has ended.'} Request a license below.</span>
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
        <form className={styles.panel} onSubmit={(e) => { if (reviewing) { e.preventDefault(); setStep(3); return; } sendRequest(e); }}>
          <h2 className={styles.title}>{reviewing ? 'Details of your request' : 'Your details'}</h2>
          {reviewing && (
            <p className={styles.lead}>
              This is what was sent to SNR with request <b>{request?.request_id}</b>. Nothing can be changed here; click <b>Continue</b> to go back.
            </p>
          )}
          <fieldset disabled={reviewing} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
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
                      Click <b>Request license</b>: the request (bound to this server&apos;s Hardware ID <b className={styles.mono}>{status?.hardware_id}</b>)
                      {status?.portal_online || status?.request_mail_configured
                        ? ' goes to SNR by itself. Only if that is not possible, request.req is saved for you to send.'
                        : ' is saved as request.req: email it to SNR from your own email (reply to the installation email).'}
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
                  Enter the <b>project code</b> from SNR&apos;s installation email and click <b>Request license</b>.{' '}
                  {status?.portal_online || status?.request_mail_configured
                    ? 'This server sends the request to SNR by itself; only if that is not possible, request.req is saved for you to send.'
                    : 'request.req is saved on this computer: email it to SNR from your own email (reply to the installation email). The license comes back by email.'}
                </p>
                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="project-code">Project code *</label>
                    <input id="project-code" className={clsx(styles.input, styles.mono)} value={projectCode} maxLength={40} placeholder="P-XXXXXX"
                      autoFocus aria-invalid={projectCode.trim().length >= 3 && !projectCodeValid(projectCode)}
                      style={projectCode.trim().length >= 3 && !projectCodeValid(projectCode) ? { borderColor: '#dc2626' } : undefined}
                      onChange={(e) => setProjectCode(e.target.value.toUpperCase())} />
                    {projectCode.trim().length >= 3 && !projectCodeValid(projectCode) && (
                      <span style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>
                        Not a valid project code. Check it in the installation email from SNR (it looks like P-XXXXXX).
                      </span>
                    )}
                    {projectCodeValid(projectCode) && (
                      <span style={{ color: '#16a34a', fontSize: 12, marginTop: 4 }}>
                        Code format is correct. SNR checks that the project exists when the request arrives.
                      </span>
                    )}
                  </div>
                </div>
                <p className={styles.note} style={{ marginTop: 4 }}>
                  SNR already has your company, contact and email from the project: nothing else to fill in. The license is sent to the
                  email SNR registered for this project. This server&apos;s details (Hardware ID, server name, IP addresses) are added to
                  the request automatically.
                </p>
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
          <span className={styles.sectionLabel}>Modules{catalog.length ? ` (${selectedModules.length} selected)` : ''}</span>
          {catalogError && (
            <div className={styles.alertError}>
              <Icon icon="mdi:alert-circle-outline" width={18} />
              <span>{catalogError}</span>
              <button type="button" className={styles.link} onClick={loadModules}>
                Retry
              </button>
            </div>
          )}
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
          </fieldset>
          {requestError && (
            <div className={styles.alertError}>
              <Icon icon="mdi:alert-circle-outline" width={18} />
              <span>{requestError}</span>
            </div>
          )}
          <div className={styles.actions}>
            {reviewing ? <span /> : (
              <button type="button" className={styles.secondary} disabled={sending} onClick={() => setStep(1)}>
                <Icon icon="mdi:arrow-left" /> Back
              </button>
            )}
            {!reviewing && kind === 'project' && step === 2 && projectMissing && (
              <span style={{ marginLeft: 'auto', marginRight: 12, alignSelf: 'center', color: '#b45309', fontSize: 13 }}>
                {projectMissing}
              </span>
            )}
            <button type="submit" className={styles.primary} disabled={!reviewing && (kind === 'project' ? !canSendProject : !canSendRequest)}>
              {reviewing ? (
                <>
                  Continue <Icon icon="mdi:arrow-right" />
                </>
              ) : sending ? (
                <>
                  <Icon icon="mdi:loading" className={styles.spin} /> Sending…
                </>
              ) : (
                <>
                  {kind === 'project' ? (project?.online ? 'Activate' : 'Request license') : 'Send license request'}{' '}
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
          <h2 className={styles.title}>{onlineHere && request?.project_code && !notFound ? 'Waiting for the license from SNR' : 'Import your license'}</h2>
          {notFound && (
            <div className={styles.alertWarn} style={{ borderColor: '#dc2626', color: '#991b1b', background: '#fef2f2' }}>
              <Icon icon="mdi:alert-circle-outline" width={18} />
              <span>{notFound} Click <b>New request</b> below.</span>
            </div>
          )}
          {(stage === 'invalid' || ['GRACE', 'READ_ONLY', 'REMOVED'].includes(status?.status)) && status?.message && (
            <div className={styles.alertWarn}>
              <Icon icon="mdi:alert-outline" width={18} />
              <span>{formatTimesInText(status.message)}</span>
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
                {notFound ? (
                  <span className={styles.badgeWarn}>
                    <Icon icon="mdi:alert-circle-outline" width={14} /> Code not found
                  </span>
                ) : onlineHere && request.project_code ? (
                  <span className={styles.badgeWarn}>
                    <Icon icon="mdi:shield-sync-outline" width={14} /> {status?.activated ? 'SNR is asked once a day' : 'Retrying automatically'}
                  </span>
                ) : email?.sent ? (
                  <span className={styles.badgeOk}>
                    <Icon icon="mdi:email-check-outline" width={14} /> Sent to SNR
                  </span>
                ) : !status?.request_mail_configured ? (
                  <span className={styles.badgeWarn} title="This server has no mail server yet, so it could not email SNR">
                    <Icon icon="mdi:email-off-outline" width={14} /> Not sent: no mail server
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
                  : notFound
                    ? 'SNR has no project with this code, so nothing was issued.'
                  : request.project_code && onlineHere && status?.activated
                    ? `${status.online_result?.reachable === false ? 'SNR could not be reached from this server yet.' : 'The license of this server stays as it is until SNR issues the new one.'} This server asks SNR once a day and installs the new license by itself. Click Activate online to ask now, or import the license.lic you get from SNR below.`
                  : request.project_code && onlineHere
                    ? status?.online_result?.reachable
                      ? 'SNR received this request. The license is installed here by itself as soon as SNR issues it (this page checks every minute), then the login screen opens.'
                      : 'SNR could not be reached from this server yet. It keeps trying by itself every minute while this page is open (and every 5 minutes in the background): the license is installed automatically and the login screen opens. Click Activate online to try now. Only if this server can never reach SNR: send request.req to SNR and import the license.lic you get back below.'
                  : request.project_code && status?.request_mail_configured
                    ? `${email?.error ? `Not sent yet (${email.error}). ` : ''}Click Send to SNR to email it from this server. Without internet: download request.req and email it to SNR${status?.snr_email ? ` at ${status.snr_email}` : ''} from any PC, or hand it over on USB. SNR returns license.lic: import it below.`
                  : request.project_code
                    ? project?.organization?.email
                      ? `${getNoMailServerText(status)}reply to SNR's installation email (sent to ${project.organization.email}) with this request.req attached; it was saved to your Downloads folder (use the button to save it again). The license is made automatically and license.lic comes back to that address within a few minutes: import it below. No email on this computer? Send it from any PC, or hand it to SNR on USB.`
                      : `${getNoMailServerText(status)}email request.req (saved in your Downloads folder) to SNR${status?.snr_email ? ` at ${status.snr_email}` : ''} from your own email, from any PC, or hand it over on USB. The license is made automatically and license.lic comes back to your email within a few minutes: import it below.`
                    : status?.request_mail_configured
                      ? `${email?.error || 'The request has not been sent.'} Send it again, or download request.req and email it to SNR${status?.snr_email ? ` at ${status.snr_email}` : ''}.`
                      : `${getNoMailServerText(status)}email request.req (saved in your Downloads folder) to SNR${status?.snr_email ? ` at ${status.snr_email}` : ''} from your own email. SNR checks it and license.lic comes back to your email: import it below.`}
              </p>
              <div className={styles.requestActions}>
                {onlineHere && !notFound && (
                  <button type="button" className={styles.primary} disabled={activatingOnline} onClick={retryOnline}>
                    <Icon icon={activatingOnline ? 'mdi:loading' : 'mdi:shield-sync-outline'} className={activatingOnline ? styles.spin : undefined} /> Activate online
                  </button>
                )}
                {status?.request_mail_configured && (
                  <button type="button" className={email?.sent ? styles.secondary : styles.primary} disabled={sending} onClick={resend}>
                    <Icon icon={sending ? 'mdi:loading' : 'mdi:email-sync-outline'} className={sending ? styles.spin : undefined} />{' '}
                    {email?.sent ? 'Send again' : 'Send to SNR'}
                  </button>
                )}
                <button type="button" className={styles.secondary} onClick={downloadRequest}>
                  <Icon icon="mdi:download" /> request.req
                </button>
                {/* Shown whenever the request has not reached SNR yet (also when the online try or this server's own email failed) */}
                {status?.snr_email && !email?.sent && !(onlineHere && status?.online_result?.reachable) && (
                  <a className={styles.secondary} style={{ textDecoration: 'none' }}
                    href={`mailto:${status.snr_email}?subject=${encodeURIComponent(`NMS license request ${request.request_id}${request.project_code ? ` (project ${request.project_code})` : ''}`)}&body=${encodeURIComponent(requestMailBody(request, status))}`}>
                    <Icon icon="mdi:email-outline" /> Email SNR
                  </a>
                )}
                <button type="button" className={styles.link} onClick={() => editRequest(false)} title="Only if something was wrong (e.g. the project code): makes a new request that replaces this one">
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
            {inTrial && (
              <button type="button" className={styles.secondary} style={{ marginLeft: 'auto' }} onClick={goToApp}>
                Continue the trial
              </button>
            )}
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
          {result?.valid_until ? <> until <b>{formatLicenseDay(result.valid_until)}</b></> : null}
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
          {isFirstActivation ? (
            <>
              If nobody has signed in on this server yet: <b>admin</b> / <b>admin@123</b>. The login page then asks for your own password.
            </>
          ) : isFirstActivation === false ? (
            'Sign in with your own user name and password, as before.'
          ) : (
            'Sign in with your user name and password. The first sign-in is described in the installation guide.'
          )}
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
            {STEPS.map((s, i) => {
              // With a request waiting for its license, the agreement and the details can be opened read-only
              const viewable = Boolean(request) && !licensed && (i === 0 || i === 2 || i === 3) && i !== step;
              const open = () => {
                if (i === 0) {
                  setReviewing(true);
                  setStep(0);
                } else if (i === 2) editRequest(true);
                else setStep(3);
              };
              return (
                <li key={s.key} className={clsx(styles.step, i === (reviewing ? step : currentStep) && styles.stepActive, i < currentStep && i !== (reviewing ? step : -1) && styles.stepDone)}
                  {...(viewable ? { role: 'button', tabIndex: 0, title: i === 3 ? 'Back to the license import' : 'View (read-only)', onClick: open,
                    onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && open(), style: { cursor: 'pointer' } } : {})}>
                  <span className={styles.stepIcon}>
                    <Icon icon={i < currentStep ? 'mdi:check' : s.icon} width={18} />
                  </span>
                  <span>{s.label}</span>
                  {viewable && i !== 3 && <Icon icon="mdi:eye-outline" width={15} style={{ marginLeft: 'auto', opacity: 0.8 }} />}
                </li>
              );
            })}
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

// Text of the "Email SNR" message (opens in the client's own mail app). A mailto link cannot attach files:
// the text reminds the client to attach request.req.
function requestMailBody(request, status) {
  const lines = ['Hello SNR,', '', 'Please issue the SNR NetMonitor license for this server.', ''];
  lines.push(`Request: ${request.request_id}`);
  if (request.project_code) lines.push(`Project code: ${request.project_code}`);
  if (request.organization?.name) lines.push(`Company: ${request.organization.name}`);
  if (status?.hardware_id) lines.push(`Hardware ID: ${status.hardware_id}`);
  lines.push('', 'IMPORTANT: attach the file request.req (saved in your Downloads folder) before you send this email.', '', 'Thank you');
  return lines.join('\n');
}

export default SetupScreen;
