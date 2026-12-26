import { useState, useMemo } from 'react';
import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { ALL_PERMISSIONS, PERMISSION_GROUPS, PERMISSION_MODULES } from '@/utils/constants/permissions';
import { PermissionChecks, PermissionGroup } from './PermissionGroup';
import { useFormValidation, required } from '@/hooks/useFormValidation';
import mainStyles from '@/screens/settings/shared-settings-styles.module.css';
import roleStyles from './styles.module.css';
import classNames from 'classnames';

/** Create Role slide-in sidebar */
export const CreateRoleSidebar = ({
  isOpen,
  onClose,
  role,
  isEditing,
  onChange,
  onSubmit,
  onReset,
  onInfoClick,
}) => {
  const [expandedGroups, setExpandedGroups] = useState({});
  // A role without a list is not limited
  const permissions = role.permissions || ALL_PERMISSIONS;

  const validationRules = useMemo(
    () => ({
      name: required('Role Name is required'),
      permissions: (value) => value && !Object.keys(value).length && 'Choose at least one module the role can open',
    }),
    []
  );

  const { getFieldError, handleBlur, validateAll, revalidateField } = useFormValidation(
    role,
    validationRules,
    { isActive: isOpen }
  );

  const updateField = (field, value) => {
    onChange(field, value);
    revalidateField(field);
  };

  const changePermissions = (value) => updateField('permissions', value);

  // false keeps the form open
  const handleSubmit = () => (validateAll() ? onSubmit() : false);

  const toggleGroup = (name) =>
    setExpandedGroups((prev) => ({ ...prev, [name]: !prev[name] }));

  return (
    <FilterSidebar
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Role' : 'Create Role'}
      filters={[]}
      onApply={handleSubmit}
      onReset={onReset}
      applyButtonText={isEditing ? 'Update Role' : 'Create Role'}
      resetButtonText="Reset"
    >
      <FormField label="Role Name" required>
        <Input
          type="text"
          placeholder="Must be unique"
          value={role.name}
          onChange={(e) => updateField('name', e.target.value)}
          onBlur={() => handleBlur('name')}
          error={getFieldError('name')}
        />
      </FormField>

      <FormField label="Role Description">
        <Input
          type="text"
          value={role.description}
          onChange={(e) => updateField('description', e.target.value)}
          onBlur={() => handleBlur('description')}
          error={getFieldError('description')}
        />
      </FormField>

      {role.isAdminRole ? (
        <p className={roleStyles.permissionsNote}>This role can open and change everything.</p>
      ) : (
        <>
          <p className={roleStyles.permissionsNote}>
            Users with this role see only the modules ticked here. Where there is only a Read box, changes are for
            administrators. Read & Write for NCM means starting backups, checks and connection tests; other NCM changes
            are for administrators. My Account is open to everyone, Activity Logs only to administrators.
          </p>

          <div className={roleStyles.permissionsHeader}>
            <PermissionChecks
              label="All Modules"
              modules={PERMISSION_MODULES}
              permissions={permissions}
              onChange={changePermissions}
              leftClass={roleStyles.permissionsHeaderLeft}
              rightClass={roleStyles.permissionsHeaderRight}
              showLevels
            />
          </div>
          {getFieldError('permissions') && (
            <p className={roleStyles.permissionsError}>{getFieldError('permissions')}</p>
          )}

          {PERMISSION_GROUPS.map((group) => (
            <PermissionGroup
              key={group.name}
              group={group}
              isExpanded={!!expandedGroups[group.name]}
              onToggle={() => toggleGroup(group.name)}
              permissions={permissions}
              onChange={changePermissions}
            />
          ))}
        </>
      )}

      <p className={classNames(mainStyles.helpText, roleStyles.helpTextMain)}>
        For more information:{' '}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onInfoClick?.();
          }}
          className={mainStyles.link}
        >
          Creating New Role
        </a>
      </p>
      <p className={classNames(mainStyles.helpText, roleStyles.helpTextMain)}>
        * fields are mandatory
      </p>
    </FilterSidebar>
  );
};
