/**
 * Constants — Settings > User Management > Roles
 *
 * Immutable config: table column definitions and empty-form defaults.
 * The permissions are in utils/constants/permissions.js.
 */

// ─── Table columns ────────────────────────────────────────────

/** Column definitions for the Roles data table. */
export const ROLES_COLUMNS = [
  { key: 'name', label: 'Role Name' },
  { key: 'description', label: 'Role Description' },
  { key: 'userCount', label: 'User Count' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

// ─── Form defaults ────────────────────────────────────────────

/** Default (empty) state for the Create Role form. */
export const EMPTY_ROLE = {
  name: '',
  description: '',
  permissions: {},
};

export const ROLE_TIMELINE_STEPS = [
  { title: 'Role Definition', description: 'Name the role and provide a clear description of its purpose.' },
  { title: 'Module Permissions', description: 'Select the system modules this role can access.' },
  { title: 'Action Granularity', description: 'Define Read, Read & Write, or Delete permissions per module.' },
  { title: 'Save & Assign', description: 'Create the role so it can be assigned to user profiles.' }
];
