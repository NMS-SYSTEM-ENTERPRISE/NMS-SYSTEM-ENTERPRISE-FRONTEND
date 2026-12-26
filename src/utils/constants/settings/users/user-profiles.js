/**
 * Constants — Settings > User Management > User Profiles
 *
 * Immutable config: table column definitions
 * and empty-form defaults.
 */

// ─── Table columns ────────────────────────────────────────────

/** Column definitions for the User Profiles data table. */
export const PROFILE_COLUMNS = [
  { key: 'name', label: 'User Profile Name' },
  { key: 'description', label: 'Description' },
  { key: 'userNames', label: 'User' },
  { key: 'roleName', label: 'Role' },
  { key: 'groupNames', label: 'Group' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

// ─── Form defaults ────────────────────────────────────────────

/** Default (empty) state for the Create User Profile form. */
export const EMPTY_PROFILE = {
  name: '',
  description: '',
  user: '',
  role: '',
  groups: '',
};

export const PROFILE_TIMELINE_STEPS = [
  { title: 'Profile Identification', description: 'Provide a clear name and description for the user profile.' },
  { title: 'Assign Target Users', description: 'Select the user account this profile belongs to.' },
  { title: 'Determine Role & Scope', description: 'Map the appropriate role and access groups.' },
  { title: 'Save', description: 'The user gets the role and group of the profile at once.' },
];
