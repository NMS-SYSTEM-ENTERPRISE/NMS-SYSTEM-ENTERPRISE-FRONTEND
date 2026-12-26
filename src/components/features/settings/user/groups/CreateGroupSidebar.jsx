import { Checkbox } from '@/components/ui/checkbox';
import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useFormValidation, required } from '@/hooks/useFormValidation';
import { useToast } from '@/hooks/useToast';
import { getDeviceGroupsApi } from '@/networking/settings/user/groups/group-apis';
import mainStyles from '@/screens/settings/shared-settings-styles.module.css';
import { useEffect, useMemo, useState } from 'react';
import styles from './styles.module.css';

export const CreateGroupSidebar = ({
  isOpen,
  onClose,
  group,
  isEditing,
  onChange,
  onSubmit,
  onReset,
  onInfoClick,
}) => {
  const validationRules = useMemo(
    () => ({
      name: required('Group Name is required'),
      description: required('Description is required'),
    }),
    []
  );

  const { getFieldError, handleBlur, validateAll, revalidateField } = useFormValidation(
    group,
    validationRules,
    { isActive: isOpen }
  );

  const updateField = (field, value) => {
    onChange(field, value);
    revalidateField(field);
  };

  const [deviceGroups, setDeviceGroups] = useState([]);
  const { showError } = useToast();

  useEffect(() => {
    if (!isOpen) return;
    getDeviceGroupsApi()
      .then(({ data }) => setDeviceGroups(data))
      .catch((error) => showError(error?.detail || error?.message));
  }, [isOpen, showError]);

  // A chosen group without devices any more stays in the list, so it can be unticked
  const options = [...new Set([...deviceGroups, ...group.deviceGroups])].sort();

  const toggleDeviceGroup = (name) =>
    updateField(
      'deviceGroups',
      group.deviceGroups.includes(name)
        ? group.deviceGroups.filter((item) => item !== name)
        : [...group.deviceGroups, name]
    );

  // false keeps the form open
  const handleSave = () => (validateAll() ? onSubmit() : false);

  return (
    <FilterSidebar
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Group' : 'Create Group'}
      onApply={handleSave}
      onReset={onReset}
      applyButtonText={isEditing ? 'Update Group' : 'Create Group'}
      resetButtonText="Reset"
    >
      <div className={mainStyles.formGrid}>
          <FormField label="Group Name" required>
            <Input
              value={group.name}
              onChange={(e) => updateField('name', e.target.value)}
              onBlur={() => handleBlur('name')}
              error={getFieldError('name')}
            />
          </FormField>
          <FormField label="Description" required>
            <Input
              value={group.description}
              onChange={(e) => updateField('description', e.target.value)}
              onBlur={() => handleBlur('description')}
              error={getFieldError('description')}
            />
          </FormField>
        </div>

        <fieldset className={styles.deviceGroups}>
          <legend className={styles.title}>Device Groups</legend>
          <p className={styles.note}>
            Users of this group see only the devices of the ticked groups, in every module.
            Administrators always see all devices.
          </p>
          <div className={styles.options}>
            {options.map((name) => (
              <Checkbox
                key={name}
                label={name}
                checked={group.deviceGroups.includes(name)}
                onChange={() => toggleDeviceGroup(name)}
              />
            ))}
          </div>
        </fieldset>

        <p className={mainStyles.helpText} style={{ marginTop: 'var(--margin-lg)' }}>
          For more information:{' '}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onInfoClick?.();
            }}
            className={mainStyles.linkBlue}
          >
            Creating New Group
          </a>
        </p>
        <p className={mainStyles.helpText} style={{ marginTop: 'var(--margin-sm)' }}>
          * fields are mandatory
        </p>
    </FilterSidebar>
  );
};
