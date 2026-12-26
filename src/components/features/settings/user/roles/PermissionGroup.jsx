import { Icon } from '@iconify/react';
import { Checkbox } from '@/components/ui/checkbox';
import { PERMISSION_LEVELS, changePermissions, hasPermission } from '@/utils/constants/permissions';
import roleStyles from './styles.module.css';

const ALL_LEVELS = PERMISSION_LEVELS.map(({ key }) => key);

/** One row of checkboxes for some modules: all levels together, then each level that the modules have */
export const PermissionChecks = ({ label, modules, permissions, onChange, leftClass, rightClass, icons, showLevels }) => {
  const setLevels = (levels) => (e) => onChange(changePermissions(permissions, modules, levels, e.target.checked));

  return (
    <>
      <div className={leftClass}>
        {icons}
        <Checkbox
          label={label}
          checked={ALL_LEVELS.every((level) => hasPermission(permissions, modules, level))}
          onChange={setLevels(ALL_LEVELS)}
        />
      </div>
      <div className={rightClass}>
        {PERMISSION_LEVELS.map(({ key, label: levelLabel }) =>
          modules.some(({ levels }) => levels.includes(key)) ? (
            <Checkbox
              key={key}
              className={roleStyles.levelCheck}
              label={showLevels ? levelLabel : undefined}
              title={levelLabel}
              aria-label={`${label}: ${levelLabel}`}
              checked={hasPermission(permissions, modules, key)}
              onChange={setLevels([key])}
            />
          ) : (
            <span key={key} />
          )
        )}
      </div>
    </>
  );
};

/** The modules of one menu group: click to open the list */
export const PermissionGroup = ({ group, isExpanded, onToggle, permissions, onChange }) => (
  <div className={roleStyles.permissionModule}>
    <div className={roleStyles.moduleHeader}>
      <PermissionChecks
        label={group.name}
        modules={group.modules}
        permissions={permissions}
        onChange={onChange}
        leftClass={roleStyles.moduleHeaderLeft}
        rightClass={roleStyles.moduleHeaderRight}
        icons={
          <button
            type="button"
            className={roleStyles.expandButton}
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-label={`${isExpanded ? 'Close' : 'Open'} ${group.name}`}
          >
            <Icon icon={isExpanded ? 'mdi:chevron-down' : 'mdi:chevron-right'} width={20} />
            <Icon icon={group.icon} width={20} />
          </button>
        }
      />
    </div>
    {isExpanded && (
      <div className={roleStyles.permissionsList}>
        {group.modules.map((item) => (
          <div key={item.key} className={roleStyles.permissionItem}>
            <PermissionChecks
              label={item.label}
              modules={[item]}
              permissions={permissions}
              onChange={onChange}
              leftClass={roleStyles.permissionName}
              rightClass={roleStyles.permissionChecks}
            />
          </div>
        ))}
      </div>
    )}
  </div>
);
