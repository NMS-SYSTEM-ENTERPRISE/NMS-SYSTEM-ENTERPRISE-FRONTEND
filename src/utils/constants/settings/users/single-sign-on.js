/**
 * Constants — Settings > User Management > Single Sign-On
 *
 * Immutable config: select options and default SSO configuration values.
 */

// ─── Select options ───────────────────────────────────────────

/** Available identity provider platforms. */
export const IDENTITY_PROVIDER_OPTIONS = [
  { value: 'OneLogin', label: 'OneLogin' },
  { value: 'Okta',     label: 'Okta' },
  { value: 'Azure AD', label: 'Azure AD' },
];

/** Standard SAML NameID formats. */
export const NAME_ID_FORMAT_OPTIONS = [
  { value: 'Unspecified', label: 'Unspecified' },
  { value: 'Email',       label: 'Email' },
  { value: 'Persistent',  label: 'Persistent' },
];

// ─── Form defaults ────────────────────────────────────────────

/** Default configuration for Single Sign-On. */
export const DEFAULT_SSO_SETTINGS = {
  // Empty: every installation enters its own service / identity provider addresses
  serviceProviderEntityId:    '',
  redirectURL:                '',
  serviceProviderLoginURL:    '',
  serviceProviderLogoutURL:   '',
  identityProvider:           'OneLogin',
  identityProviderEntityId:   '',
  identityProviderLoginURL:   '',
  identityProviderLogoutURL:  '',
  nameIdFormat:               'Unspecified',
};

export const SSO_TIMELINE_STEPS = [
  {
    title: 'Service Provider Setup',
    description: 'Copy entity ID, redirect URL, and login/logout URLs into your identity provider.',
  },
  {
    title: 'Choose Identity Provider',
    description: 'Select OneLogin, Okta, or Azure AD and upload metadata or configure manually.',
  },
  {
    title: 'Configure SAML Endpoints',
    description: 'Enter identity provider entity ID, login URL, logout URL, and NameID format.',
  },
  {
    title: 'Upload Certificate',
    description: 'Add the X.509 certificate or fingerprint to complete the trust relationship.',
  },
  {
    title: 'Save & Test',
    description: 'Save the configuration and verify SSO login with a test user account.',
  },
];
