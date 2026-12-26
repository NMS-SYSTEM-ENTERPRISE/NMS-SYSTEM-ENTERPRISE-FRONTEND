'use client';
import {
  loginApi,
  replaceExpiredPasswordApi,
  requestPasswordResetApi,
  requestTfaResetApi,
  resetPasswordApi,
  tfaSetupApi,
  verifyTfaApi,
  verifyTfaResetApi,
} from '@/networking/auth/auth-apis';
import {
  getSsoLoginUrl,
  getSsoStatusApi,
  startSsoSessionApi,
} from '@/networking/settings/user/single-sign-on/sso-apis';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import NetworkBackground from './NetworkBackground';
import { useLogos } from '@/hooks/settings/useLogos';
import { snrLogo } from '@/resources/images/logo';
import Link from 'next/link';
import { useAuthContext } from '@/hooks/useauth';
import { useToast } from '@/hooks/useToast';
import styles from './styles.module.css';

const EMPTY_FORM = { username: '', password: '', email: '', code: '', newPassword: '', confirmPassword: '' };

// The steps of this page: title and button text
const STEPS = {
  password: { title: ['Sign In', 'To Your Account'], button: 'Sign In' },
  code: { title: ['Enter', 'Your Code'], button: 'Verify' },
  lostPhone: { title: ['Lost', 'Your Phone?'], button: 'Continue' },
  forgot: { title: ['Forgot', 'Your Password?'], button: 'Send Code' },
  expired: { title: ['Choose', 'A New Password'], button: 'Save And Sign In' },
  newPassword: { title: ['Choose', 'A New Password'], button: 'Change Password' },
};

const LoginScreen = () => {
  const [step, setStep] = useState('password');
  const [form, setForm] = useState(EMPTY_FORM);
  const [tfa, setTfa] = useState(null); // { token, message, qrCode, secret, byApp } of the step after the password
  const [isBusy, setIsBusy] = useState(false);
  const logos = useLogos();
  const [showPassword, setShowPassword] = useState(false);
  const { userLogin, isLoading } = useAuthContext();
  const { showSuccess, showError } = useToast();
  const busy = isBusy || isLoading;

  const [hasSso, setHasSso] = useState(false);

  useEffect(() => {
    getSsoStatusApi()
      .then(({ data }) => setHasSso(data.is_active))
      .catch((error) => console.error('Single sign-on is not known:', error));
  }, []);

  // Back from the company login, with a token for the session or a message
  useEffect(() => {
    const answer = new URLSearchParams(window.location.hash.slice(1));
    const token = answer.get('sso_token');
    const message = answer.get('sso_error');
    if (!token && !message) return;
    window.history.replaceState(null, '', window.location.pathname);
    if (message) showError(message);
    else userLogin(() => startSsoSessionApi(token));
  }, [showError, userLogin]);

  const goTo = (next) => {
    setForm((prev) => ({ ...prev, code: '', newPassword: '', confirmPassword: '' }));
    setStep(next);
  };

  const startAgain = () => {
    setTfa(null);
    setForm((prev) => ({ ...EMPTY_FORM, username: prev.username }));
    setStep('password');
  };

  /** Runs a call that is not the login itself; null when it failed */
  const call = async (request) => {
    setIsBusy(true);
    try {
      return (await request()).data;
    } catch (error) {
      showError(error?.detail || error?.message || 'Something went wrong. Please try again.');
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  /** The QR code for the authenticator app */
  const openAppSetup = async (token) => {
    const setup = await call(() => tfaSetupApi({ pre_auth_token: token }));
    if (!setup) return;
    setTfa({
      token,
      message: 'Scan this picture with your authenticator app, then enter the code it shows.',
      qrCode: setup.qr_code,
      secret: setup.secret,
    });
    goTo('code');
  };

  /** True when the password is too old: a new one is the last step */
  const openExpired = (answer) => {
    if (!answer.requires_new_password) return false;
    setTfa({ token: answer.pre_auth_token, message: answer.message });
    goTo('expired');
    return true;
  };

  const submit = {
    password: async () => {
      const answer = await userLogin(() =>
        loginApi({ username_or_email: form.username, password: form.password })
      );
      if (!answer || openExpired(answer)) return;
      const token = answer.pre_auth_token;
      if (answer.is_setup_required) return openAppSetup(token);
      setTfa({ token, message: answer.message, byApp: answer.message.includes('authenticator') });
      goTo('code');
    },
    code: async () => {
      const answer = await userLogin(() => verifyTfaApi({ pre_auth_token: tfa.token, otp_code: form.code }));
      if (answer) openExpired(answer);
    },
    expired: () => {
      if (form.newPassword !== form.confirmPassword) return showError('The passwords do not match.');
      return userLogin(() => replaceExpiredPasswordApi({ pre_auth_token: tfa.token, new_password: form.newPassword }));
    },
    lostPhone: async () => {
      const done = await call(() => verifyTfaResetApi({ pre_auth_token: tfa.token, otp_code: form.code }));
      if (done) await openAppSetup(tfa.token);
    },
    forgot: async () => {
      const sent = await call(() => requestPasswordResetApi({ email: form.email }));
      if (!sent) return;
      showSuccess(sent.message);
      goTo('newPassword');
    },
    newPassword: async () => {
      const done = await call(() =>
        resetPasswordApi({
          email: form.email,
          otp_code: form.code,
          new_password: form.newPassword,
          confirm_password: form.confirmPassword,
        })
      );
      if (!done) return;
      showSuccess(done.message);
      startAgain();
    },
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submit[step]();
  };

  const handleLostPhone = async () => {
    const sent = await call(() => requestTfaResetApi({ pre_auth_token: tfa.token }));
    if (!sent) return;
    showSuccess(sent.message);
    goTo('lostPhone');
  };

  const input = (name, label, props = {}) => {
    const isPassword = props.type === 'password';
    return (
      <div className={styles.formGroup}>
        <label htmlFor={name}>{label}</label>
        <div className={styles.inputWrapper}>
          <input
            id={name}
            name={name}
            className={styles.loginInput}
            value={form[name]}
            onChange={(e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))}
            required
            {...props}
            type={isPassword && showPassword ? 'text' : props.type || 'text'}
          />
          {isPassword && (
            <button
              type="button"
              className={styles.passwordToggle}
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <Icon icon={showPassword ? 'lucide:eye-off' : 'lucide:eye'} width={18} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const codeInput = input('code', 'Code', { inputMode: 'numeric', autoComplete: 'one-time-code', autoFocus: true });

  return (
    <div className={styles.pageWrapper}>
      <NetworkBackground />

      <div className={styles.card}>
        {/* Left Side - Graphic & Welcome Text */}
        <div className={styles.cardLeft}>
          <div className={styles.shape1}></div>
          <div className={styles.shape2}></div>
          <div className={styles.sphere1}></div>
          <div className={styles.sphere2}></div>
          <div className={styles.sphere3}></div>

          <div className={styles.leftContent}>
            <h1>Welcome Back</h1>
            <p>
              Enter your credentials to access your secure enterprise dashboard.
            </p>
          </div>

        </div>

        {/* Right Side - Form */}
        <div className={styles.cardRight}>
          <div className={styles.logoTopRight}>
            <div className={styles.logoImageWrapper}>
              {logos?.login ? (
                <img src={logos.login} alt="Logo" className={styles.ownLogo} />
              ) : (
                <Image
                  src={snrLogo}
                  alt="SNR Edatas"
                  width={200}
                  height={65}
                  priority
                  style={{ objectFit: 'contain', visibility: logos ? 'visible' : 'hidden' }}
                />
              )}
            </div>
          </div>

          <div className={styles.rightHeader}>
            <span className={styles.greeting}>NetMonitor System</span>
            <h2 className={styles.rightTitle}>
              <span>{STEPS[step].title[0]}</span> {STEPS[step].title[1]}
            </h2>
          </div>

          <form onSubmit={handleSubmit} key={step}>
            {step === 'password' && (
              <>
                {input('username', 'Username or Email', { placeholder: 'e.g. admin@nms.com', autoComplete: 'username' })}
                {input('password', 'Password', {
                  type: 'password',
                  placeholder: '••••••••',
                  autoComplete: 'current-password',
                })}
              </>
            )}

            {step === 'code' && (
              <>
                <p className={styles.stepText}>{tfa.message}</p>
                {tfa.qrCode && (
                  <div className={styles.qrCode}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={tfa.qrCode} alt="QR code for the authenticator app" width={150} height={150} />
                    <span>
                      No camera? Type this key in the app: <code>{tfa.secret}</code>
                    </span>
                  </div>
                )}
                {codeInput}
              </>
            )}

            {step === 'lostPhone' && (
              <>
                <p className={styles.stepText}>
                  Enter the code from your e-mail. Then you can set up the authenticator app again.
                </p>
                {codeInput}
              </>
            )}

            {step === 'forgot' && (
              <>
                <p className={styles.stepText}>
                  We send a code to your e-mail address. If you use your company (LDAP) account, change the password there.
                </p>
                {input('email', 'Email', { type: 'email', autoComplete: 'email', autoFocus: true })}
              </>
            )}

            {(step === 'newPassword' || step === 'expired') && (
              <>
                {step === 'expired' ? <p className={styles.stepText}>{tfa.message}</p> : codeInput}
                {input('newPassword', 'New Password', { type: 'password', autoComplete: 'new-password' })}
                {input('confirmPassword', 'New Password Again', { type: 'password', autoComplete: 'new-password' })}
              </>
            )}

            <div className={styles.actionsArea}>
              {step === 'password' ? (
                <button type="button" className={styles.forgotPass} onClick={() => goTo('forgot')}>
                  Forgot password?
                </button>
              ) : (
                <button type="button" className={styles.forgotPass} onClick={startAgain}>
                  Back to sign in
                </button>
              )}
              {step === 'code' && tfa.byApp && (
                <button type="button" className={styles.forgotPass} onClick={handleLostPhone} disabled={busy}>
                  Lost your phone?
                </button>
              )}
            </div>

            <button type="submit" className={styles.submitBtn} disabled={busy}>
              {busy ? <Icon icon="line-md:loading-twotone-loop" width={24} /> : STEPS[step].button}
            </button>

            {step === 'password' && hasSso && (
              <button
                type="button"
                className={styles.ssoBtn}
                onClick={() => window.location.assign(getSsoLoginUrl())}
                disabled={busy}
              >
                Sign in with your company account
              </button>
            )}
          </form>

          <div className={styles.footerText}>
            Need assistance? <Link href="/manual">Read the User Manual</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
