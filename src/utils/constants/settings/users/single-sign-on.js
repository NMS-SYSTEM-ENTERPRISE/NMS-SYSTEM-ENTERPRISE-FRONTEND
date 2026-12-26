/**
 * Constants — Settings > User Management > Single Sign-On
 *
 * Immutable config: select options and the steps of the setup.
 */

// ─── Select options ───────────────────────────────────────────

/** Available identity provider platforms. */
export const IDENTITY_PROVIDER_OPTIONS = [
  { value: 'OneLogin', label: 'OneLogin' },
  { value: 'Okta',     label: 'Okta' },
  { value: 'Azure AD', label: 'Azure AD' },
  { value: 'Custom',   label: 'Custom' },
];

/** Standard SAML NameID formats. */
export const NAME_ID_FORMAT_OPTIONS = [
  { value: 'Unspecified', label: 'Unspecified' },
  { value: 'Email',       label: 'Email' },
  { value: 'Persistent',  label: 'Persistent' },
];

export const SSO_TIMELINE_STEPS = [
  {
    title: 'Service Provider Setup',
    description: 'Copy entity ID, redirect URL, and login/logout URLs into your identity provider.',
  },
  {
    title: 'Choose Identity Provider',
    description: 'Select OneLogin, Okta, or Azure AD and upload its metadata file, or type the values.',
  },
  {
    title: 'Configure SAML Endpoints',
    description: 'Enter identity provider entity ID, login URL, logout URL, and NameID format.',
  },
  {
    title: 'Upload Certificate',
    description: 'Add the X.509 certificate. Only answers signed with it are accepted.',
  },
  {
    title: 'Save & Test',
    description: 'Switch single sign-on on, save, and test the button on the sign-in page with a test account.',
  },
];
