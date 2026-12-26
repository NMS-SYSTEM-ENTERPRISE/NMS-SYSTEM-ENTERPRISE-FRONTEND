import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { useCredentialProfile } from '@/hooks/discovery-settings/credential-profile/profile/useCredentialProfile';
import { useDiscoveryGroups } from '@/hooks/discovery-settings/discovery-profile/groups/useDiscoveryGroups';
import { useDiscoveryTags } from '@/hooks/discovery-settings/discovery-profile/tags/useDiscoveryTags';
import { useToast } from '@/hooks/useToast';
import {
  deviceTypesApi,
  uploadCsvApi,
} from '@/networking/discovery-settings/discovery-profile/profile/profile-apis';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';
import { CsvUploader } from './components/csv-uploader';
import { DiscoveryTypeSelector } from './components/discovery-type-selector';
import { TargetInputMethod } from './components/target-input-method';
import styles from './styles.module.css';

// Saved discovery_type -> type selector value (anything else is a custom "Other" type)
const TYPE_TO_SELECTOR = {
  'Network Device': 'network',
  Server: 'server',
  Virtualization: 'virtualization',
  Storage: 'storage',
  Application: 'application',
};
const selectorType = (saved) => {
  if (!saved) return { type: 'network', otherType: '' };
  if (TYPE_TO_SELECTOR[saved]) return { type: TYPE_TO_SELECTOR[saved], otherType: '' };
  if (Object.values(TYPE_TO_SELECTOR).includes(saved)) return { type: saved, otherType: '' };
  return { type: 'other', otherType: saved };
};

export const CreateDiscoveryModal = ({ profile, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    name: profile?.name || '',
    ...selectorType(profile?.discovery_type || profile?.type),
    host: profile?.ip_address_or_hostname || profile?.host || '',
    startIP: profile?.start_ip || '',
    endIP: profile?.end_ip || '',
    cidr: profile?.cidr_notation || '',
    // An existing profile keeps its server-side CSV path until a new file is chosen
    csvFile: profile?.csv_file_path
      ? { name: profile.csv_file_path.split('/').pop(), serverPath: profile.csv_file_path }
      : null,
    port: profile?.port || '',
    timeout: profile?.timeout || '30',
    retries: '3',
    credentials: Array.isArray(profile?.credential_profiles)
      ? profile.credential_profiles.map((c) => c.id || c)
      : [],
    groups: Array.isArray(profile?.groups)
      ? profile.groups.map((g) => g.id || g)
      : [],
    tags: Array.isArray(profile?.tags)
      ? profile.tags.map((t) => t.id || t)
      : [],
    description: profile?.description || '',
    autoCommission: Boolean(profile?.auto_commission),
    // [{ deviceType, groupId }]: devices of that detected type go into that group
    typeGroupRules: Array.isArray(profile?.type_group_rules)
      ? profile.type_group_rules.map((r) => ({ deviceType: r.device_type, groupId: r.group_id }))
      : [],
  });
  const [isSaving, setIsSaving] = useState(false);
  const { showError } = useToast();

  // The backend accepts both the old and the current method names
  const methodToMode = {
    'Single IP': 'single',
    'IP Range': 'range',
    'CIDR Notation': 'cidr',
    CIDR: 'cidr',
    'CSV Upload': 'csv',
    CSV: 'csv',
  };
  const [inputMode, setInputMode] = useState(
    methodToMode[profile?.target_input_method] || null
  );
  const [errors, setErrors] = useState({});

  const { getAllCredentialProfiles } = useCredentialProfile();
  const {
    getAllDiscoveryGroups,
    createDiscoveryGroup,
    editDiscoveryGroup,
    deleteDiscoveryGroup,
  } = useDiscoveryGroups();
  const {
    getAllDiscoveryTags,
    createDiscoveryTag,
    editDiscoveryTag,
    deleteDiscoveryTag,
  } = useDiscoveryTags();

  const [credentialOptions, setCredentialOptions] = useState([]);
  const [groupOptions, setGroupOptions] = useState([]);
  const [tagOptions, setTagOptions] = useState([]);
  const [deviceTypeOptions, setDeviceTypeOptions] = useState([]);

  const [activeInlineModal, setActiveInlineModal] = useState(null);
  const [inlineModalInputValue, setInlineModalInputValue] = useState('');

  useEffect(() => {
    const loadDropdownData = async () => {
      const [creds, groups, tags, types] = await Promise.all([
        getAllCredentialProfiles({ limit: 1000 }),
        getAllDiscoveryGroups({ limit: 1000 }),
        getAllDiscoveryTags({ limit: 1000 }),
        deviceTypesApi().catch(() => null),
      ]);
      if (types?.items)
        setDeviceTypeOptions(types.items.map((t) => ({ value: t, label: t })));
      if (creds?.items)
        setCredentialOptions(
          creds.items.map((c) => ({ value: c.id, label: c.name }))
        );
      if (groups?.items)
        setGroupOptions(
          groups.items.map((g) => ({ value: g.id, label: g.name }))
        );
      if (tags?.items)
        setTagOptions(tags.items.map((t) => ({ value: t.id, label: t.name })));
    };
    loadDropdownData();
  }, []);

  const handleCreateGroup = async (inputValue) => {
    const res = await createDiscoveryGroup({ name: inputValue });
    if (res && res.id) {
      const newOption = { value: res.id, label: res.name || inputValue };
      setGroupOptions((prev) => [...prev, newOption]);
      setFormData((prev) => ({
        ...prev,
        groups: [...(prev.groups || []), res.id],
      }));
    }
  };

  const updateRule = (index, change) => {
    setFormData((prev) => ({
      ...prev,
      typeGroupRules: prev.typeGroupRules.map((r, i) => (i === index ? { ...r, ...change } : r)),
    }));
    clearError('typeGroupRules');
  };
  const addRule = () =>
    setFormData((prev) => ({
      ...prev,
      typeGroupRules: [...prev.typeGroupRules, { deviceType: '', groupId: '' }],
    }));
  const removeRule = (index) => {
    setFormData((prev) => ({
      ...prev,
      typeGroupRules: prev.typeGroupRules.filter((_, i) => i !== index),
    }));
    clearError('typeGroupRules');
  };

  const handleStaticCreateGroup = () => {
    setActiveInlineModal({ type: 'create-group', opt: null });
    setInlineModalInputValue('');
  };

  const handleEditGroupClick = (opt) => {
    setActiveInlineModal({ type: 'edit-group', opt });
    setInlineModalInputValue(opt.label);
  };

  const handleDeleteGroupClick = (opt) => {
    setActiveInlineModal({ type: 'delete-group', opt });
  };

  const handleCreateTag = async (inputValue) => {
    const res = await createDiscoveryTag({ name: inputValue });
    if (res && res.id) {
      const newOption = { value: res.id, label: res.name || inputValue };
      setTagOptions((prev) => [...prev, newOption]);
      setFormData((prev) => ({
        ...prev,
        tags: [...(prev.tags || []), res.id],
      }));
    }
  };

  const handleStaticCreateTag = () => {
    setActiveInlineModal({ type: 'create-tag', opt: null });
    setInlineModalInputValue('');
  };

  const handleEditTagClick = (opt) => {
    setActiveInlineModal({ type: 'edit-tag', opt });
    setInlineModalInputValue(opt.label);
  };

  const handleDeleteTagClick = (opt) => {
    setActiveInlineModal({ type: 'delete-tag', opt });
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = 'Profile Name is required.';
    if (!formData.type) newErrors.type = 'Discovery Type is required.';
    if (formData.type === 'other' && !formData.otherType.trim())
      newErrors.otherType = 'Custom Device Type is required.';
    if (!inputMode) newErrors.inputMode = 'Target Input Method is required.';
    const ruleTypes = formData.typeGroupRules.map((r) => r.deviceType);
    if (formData.typeGroupRules.some((r) => !r.deviceType || !r.groupId))
      newErrors.typeGroupRules = 'Choose a device type and a group in every rule, or remove the rule.';
    else if (new Set(ruleTypes).size !== ruleTypes.length)
      newErrors.typeGroupRules = 'Each device type can have only one group rule.';

    if (inputMode === 'single' && !formData.host.trim())
      newErrors.host = 'IP Address or Hostname is required.';
    if (inputMode === 'range') {
      if (!formData.startIP.trim()) newErrors.startIP = 'Start IP is required.';
      if (!formData.endIP.trim()) newErrors.endIP = 'End IP is required.';
    }
    if (inputMode === 'cidr' && !formData.cidr.trim())
      newErrors.cidr = 'CIDR Notation is required.';
    if (inputMode === 'csv' && !formData.csvFile)
      newErrors.csvFile = 'CSV File is required.';
    const timeout = parseInt(formData.timeout, 10);
    if (formData.timeout !== '' && (Number.isNaN(timeout) || timeout < 1 || timeout > 300))
      newErrors.timeout = 'Timeout must be between 1 and 300 seconds.';
    if (formData.port !== '' && formData.port !== null) {
      const port = parseInt(formData.port, 10);
      if (Number.isNaN(port) || port < 1 || port > 65535)
        newErrors.port = 'Port must be between 1 and 65535.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // A newly chosen CSV is uploaded first; the profile stores the server path
  const uploadCsvFile = async () => {
    if (inputMode !== 'csv' || !formData.csvFile) return '';
    if (formData.csvFile.serverPath) return formData.csvFile.serverPath;
    const body = new FormData();
    body.append('file', formData.csvFile);
    try {
      const { data } = await uploadCsvApi(body);
      setFormData((prev) => ({
        ...prev,
        csvFile: { name: data.file_name, serverPath: data.csv_file_path },
      }));
      return data.csv_file_path;
    } catch (error) {
      const message =
        (typeof error?.detail === 'string' && error.detail) ||
        error?.message ||
        'CSV upload failed.';
      setErrors((prev) => ({ ...prev, csvFile: message }));
      showError(message);
      return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (validateForm()) {
      setIsSaving(true);
      const csvPath = await uploadCsvFile();
      if (csvPath === null) {
        setIsSaving(false);
        return;
      }
      // Map inputMode to API-expected target_input_method string
      const targetInputMethodMap = {
        single: 'Single IP',
        range: 'IP Range',
        cidr: 'CIDR Notation',
        csv: 'CSV Upload',
      };

      // Map frontend type to API-expected discovery_type string
      const discoveryTypeMap = {
        network: 'Network Device',
        server: 'Server',
        virtualization: 'Virtualization',
        storage: 'Storage',
        application: 'Application',
        other: formData.otherType || 'Other',
      };

      // Build the API-compliant payload
      const apiPayload = {
        name: formData.name,
        description: formData.description || '',
        discovery_type: discoveryTypeMap[formData.type] || formData.type,
        target_input_method: targetInputMethodMap[inputMode] || inputMode,
        ip_address_or_hostname: formData.host || '',
        start_ip: formData.startIP || '',
        end_ip: formData.endIP || '',
        cidr_notation: formData.cidr || '',
        csv_file_path: csvPath,
        port: formData.port ? parseInt(formData.port, 10) : null,
        timeout: formData.timeout ? parseInt(formData.timeout, 10) : 30,
        auto_commission: formData.autoCommission,
        credential_ids: Array.isArray(formData.credentials)
          ? formData.credentials
          : [],
        group_ids: Array.isArray(formData.groups) ? formData.groups : [],
        type_group_rules: formData.typeGroupRules.map((r) => ({
          device_type: r.deviceType,
          group_id: r.groupId,
        })),
        tag_ids: Array.isArray(formData.tags) ? formData.tags : [],
      };

      try {
        await onSave(apiPayload);
      } finally {
        setIsSaving(false);
      }
    }
  };

  const clearError = (field) => {
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[field];
      return newErrors;
    });
  };

  return (
    <>
      <div className={styles.modalOverlay} onClick={onClose}>
        <div
          className={styles.modalContent}
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.modal_header}>
            <h2 className={styles.modal_title}>
              {profile?.id ? 'Edit Discovery Profile' : 'Create Discovery Profile'}
            </h2>
            <button className={styles.modal_close} onClick={onClose}>
              <Icon icon="mdi:close" width={20} height={20} />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className={styles.modal_body}
            noValidate
          >
            <div className={styles.formGroup}>
              <label>Profile Name *</label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                onFocus={() => clearError('name')}
                placeholder="Enter profile name"
                error={errors.name}
              />
            </div>

            <DiscoveryTypeSelector
              value={formData.type}
              otherValue={formData.otherType}
              onChange={(val) => {
                setFormData({ ...formData, type: val });
                clearError('type');
              }}
              onOtherChange={(val) => {
                setFormData({ ...formData, otherType: val });
                clearError('otherType');
              }}
              error={errors.type || errors.otherType}
            />
            <p className={styles.helpText}>
              Discovery reads each device's own type (switch, router, camera, UPS...). This
              type is used only for devices that do not report one.
            </p>

            <TargetInputMethod
              value={inputMode}
              onChange={(val) => {
                setInputMode(val);
                clearError('inputMode');
              }}
              error={errors.inputMode}
            />

            {inputMode === 'single' && (
              <div className={styles.formGroup}>
                <label>IP Address or Hostname *</label>
                <Input
                  value={formData.host}
                  onChange={(e) =>
                    setFormData({ ...formData, host: e.target.value })
                  }
                  onFocus={() => clearError('host')}
                  placeholder="192.168.1.1 or hostname.domain.com"
                  error={errors.host}
                />
              </div>
            )}

            {inputMode === 'range' && (
              <div className={styles.formRow}>
                <div className={styles.formGroup}>
                  <label>Start IP *</label>
                  <Input
                    value={formData.startIP}
                    onChange={(e) =>
                      setFormData({ ...formData, startIP: e.target.value })
                    }
                    onFocus={() => clearError('startIP')}
                    placeholder="192.168.1.1"
                    error={errors.startIP}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label>End IP *</label>
                  <Input
                    value={formData.endIP}
                    onChange={(e) =>
                      setFormData({ ...formData, endIP: e.target.value })
                    }
                    onFocus={() => clearError('endIP')}
                    placeholder="192.168.1.254"
                    error={errors.endIP}
                  />
                </div>
              </div>
            )}

            {inputMode === 'cidr' && (
              <div className={styles.formGroup}>
                <label>CIDR Notation *</label>
                <Input
                  value={formData.cidr}
                  onChange={(e) =>
                    setFormData({ ...formData, cidr: e.target.value })
                  }
                  onFocus={() => clearError('cidr')}
                  placeholder="192.168.1.0/24"
                  error={errors.cidr}
                />
              </div>
            )}

            {inputMode === 'csv' && (
              <CsvUploader
                file={formData.csvFile}
                onFileChange={(file) => {
                  setFormData({ ...formData, csvFile: file });
                  clearError('csvFile');
                }}
                error={errors.csvFile}
              />
            )}

            <div className={styles.formRow}>
              <div className={styles.formGroup}>
                <label>Port (optional)</label>
                <Input
                  type="number"
                  value={formData.port}
                  onChange={(e) =>
                    setFormData({ ...formData, port: e.target.value })
                  }
                  onFocus={() => clearError('port')}
                  placeholder="Leave empty for default"
                  error={errors.port}
                />
              </div>
              <div className={styles.formGroup}>
                <label>Timeout (seconds)</label>
                <Input
                  type="number"
                  value={formData.timeout}
                  onChange={(e) =>
                    setFormData({ ...formData, timeout: e.target.value })
                  }
                  onFocus={() => clearError('timeout')}
                  placeholder="30"
                  error={errors.timeout}
                />
              </div>
            </div>

            <div className={styles.formGroup}>
              <label>Credentials (select multiple)</label>
              <SelectComponent
                className={styles.select}
                isMulti
                value={formData.credentials || []}
                onChange={(e) => {
                  const values = e.target.value || [];
                  setFormData({ ...formData, credentials: values });
                }}
                options={credentialOptions}
                placeholder="Select credentials"
                noOptionsMessage={() => 'No data found'}
              />
              <p className={styles.helpText}>Select multiple credentials</p>
            </div>

            <div className={styles.formGroup}>
              <label>Groups</label>
              <SelectComponent
                className={styles.select}
                isMulti
                isCreatable
                onCreateOption={handleCreateGroup}
                onCreateStaticClick={handleStaticCreateGroup}
                createStaticText="Create New Group"
                onEditOption={handleEditGroupClick}
                onDeleteOption={handleDeleteGroupClick}
                value={formData.groups || []}
                onChange={(e) => {
                  const values = e.target.value || [];
                  setFormData({ ...formData, groups: values });
                }}
                options={groupOptions}
                placeholder="Add Groups"
                noOptionsMessage={({ inputValue }) =>
                  inputValue
                    ? `No groups found matching "${inputValue}".`
                    : 'No groups found.'
                }
              />
              <p className={styles.helpText}>
                Default group for devices found by this profile (the first one if several).
                Devices that already have a group keep it.
              </p>
            </div>

            <div className={styles.formGroup}>
              <label>Group by device type (optional)</label>
              {formData.typeGroupRules.map((rule, index) => (
                <div key={index} className={styles.ruleRow}>
                  <SelectComponent
                    className={styles.select}
                    value={rule.deviceType}
                    options={deviceTypeOptions.filter(
                      (o) =>
                        o.value === rule.deviceType ||
                        !formData.typeGroupRules.some((r) => r.deviceType === o.value)
                    )}
                    placeholder="Device type"
                    onChange={(e) => updateRule(index, { deviceType: e.target.value })}
                  />
                  <SelectComponent
                    className={styles.select}
                    value={rule.groupId}
                    options={groupOptions}
                    placeholder="Group"
                    noOptionsMessage={() => 'Create groups in the Groups field above.'}
                    onChange={(e) => updateRule(index, { groupId: e.target.value })}
                  />
                  <button
                    type="button"
                    className={styles.ruleRemove}
                    onClick={() => removeRule(index)}
                    aria-label="Remove rule"
                    title="Remove rule"
                  >
                    <Icon icon="mdi:close" />
                  </button>
                </div>
              ))}
              {formData.typeGroupRules.length < deviceTypeOptions.length && (
                <button type="button" className={styles.ruleAdd} onClick={addRule}>
                  <Icon icon="mdi:plus" /> Add rule
                </button>
              )}
              {errors.typeGroupRules && (
                <span className={styles.errorText}>{errors.typeGroupRules}</span>
              )}
              <p className={styles.helpText}>
                Devices whose detected type has a rule go into that group instead of the
                default (for example CCTV to Cameras, UPS to Power). Changes apply to devices
                commissioned from then on.
              </p>
            </div>

            <div className={styles.formGroup}>
              <label>Tags</label>
              <SelectComponent
                className={styles.select}
                isMulti
                isCreatable
                onCreateOption={handleCreateTag}
                onCreateStaticClick={handleStaticCreateTag}
                createStaticText="Create New Tag"
                onEditOption={handleEditTagClick}
                onDeleteOption={handleDeleteTagClick}
                value={formData.tags || []}
                onChange={(e) => {
                  const values = e.target.value || [];
                  setFormData({ ...formData, tags: values });
                }}
                options={tagOptions}
                placeholder="Add Tags"
                noOptionsMessage={({ inputValue }) =>
                  inputValue
                    ? `No tags found matching "${inputValue}".`
                    : 'No tags found.'
                }
              />
            </div>

            <div className={styles.formGroup}>
              <Checkbox
                checked={formData.autoCommission}
                onChange={(e) =>
                  setFormData({ ...formData, autoCommission: e.target.checked })
                }
                label="Auto-commission discovered devices"
              />
              <p className={styles.helpText}>
                Devices this profile finds (through its credentials, or by ping when it has a Ping
                credential) are added to monitoring once each run finishes, up to the license device limit.
              </p>
            </div>

            <div className={styles.formGroup}>
              <label>Description</label>
              <textarea
                className={styles.textarea}
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                placeholder="Enter description for this discovery profile"
                rows={3}
              />
            </div>

            <div className={styles.modal_footer}>
              <Button type="button" onClick={onClose} variant="secondary">
                Cancel
              </Button>
              <Button type="submit" variant="cyan" disabled={isSaving}>
                {isSaving ? 'Saving...' : `${profile?.id ? 'Update' : 'Create'} Profile`}
              </Button>
            </div>
          </form>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {activeInlineModal?.type?.startsWith('delete-') && (
        <DeleteConfirmationModal
          isOpen={true}
          onClose={() => setActiveInlineModal(null)}
          onConfirm={async () => {
            const type = activeInlineModal.type;
            const opt = activeInlineModal.opt;
            if (type === 'delete-group') {
              const res = await deleteDiscoveryGroup(opt.value);
              if (res) {
                setGroupOptions((prev) =>
                  prev.filter((g) => g.value !== opt.value)
                );
                setFormData((prev) => ({
                  ...prev,
                  groups: (prev.groups || []).filter((id) => id !== opt.value),
                  // the server deletes rules of a deleted group as well
                  typeGroupRules: prev.typeGroupRules.filter((r) => r.groupId !== opt.value),
                }));
              }
            } else {
              const res = await deleteDiscoveryTag(opt.value);
              if (res) {
                setTagOptions((prev) =>
                  prev.filter((t) => t.value !== opt.value)
                );
                setFormData((prev) => ({
                  ...prev,
                  tags: (prev.tags || []).filter((id) => id !== opt.value),
                }));
              }
            }
            setActiveInlineModal(null);
          }}
          itemName={activeInlineModal.opt.label}
          itemType={activeInlineModal.type === 'delete-group' ? 'Group' : 'Tag'}
        />
      )}

      {/* Create/Edit Text Modal */}
      {activeInlineModal && !activeInlineModal.type.startsWith('delete-') && (
        <div
          className={styles.modalOverlay}
          style={{ zIndex: 1100 }}
          onClick={() => setActiveInlineModal(null)}
        >
          <div
            className={styles.modalContent}
            style={{
              width: '400px',
              minWidth: '300px',
              height: 'fit-content',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              bottom: 'auto',
              right: 'auto',
              borderRadius: 'var(--radius-md)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modal_header}>
              <h2 className={styles.modal_title}>
                {activeInlineModal.type.includes('create') ? 'Create' : 'Edit'}{' '}
                {activeInlineModal.type.includes('group') ? 'Group' : 'Tag'}
              </h2>
              <button
                className={styles.modal_close}
                onClick={() => setActiveInlineModal(null)}
              >
                <Icon icon="mdi:close" width={20} />
              </button>
            </div>
            <div className={styles.modal_body}>
              <div className={styles.formGroup}>
                <label>Name</label>
                <Input
                  autoFocus
                  value={inlineModalInputValue}
                  onChange={(e) => setInlineModalInputValue(e.target.value)}
                  placeholder={`Enter ${activeInlineModal.type.includes('group') ? 'group' : 'tag'} name...`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      document.getElementById('inlineModalSaveBtn').click();
                    }
                  }}
                />
              </div>
            </div>
            <div className={styles.modal_footer}>
              <Button
                variant="secondary"
                onClick={() => setActiveInlineModal(null)}
              >
                Cancel
              </Button>
              <Button
                id="inlineModalSaveBtn"
                onClick={async () => {
                  const val = inlineModalInputValue.trim();
                  if (!val) return;

                  if (activeInlineModal.type === 'create-group') {
                    await handleCreateGroup(val);
                  } else if (activeInlineModal.type === 'edit-group') {
                    if (val !== activeInlineModal.opt.label) {
                      const res = await editDiscoveryGroup({
                        id: activeInlineModal.opt.value,
                        name: val,
                      });
                      if (res)
                        setGroupOptions((prev) =>
                          prev.map((g) =>
                            g.value === activeInlineModal.opt.value
                              ? { ...g, label: val }
                              : g
                          )
                        );
                    }
                  } else if (activeInlineModal.type === 'create-tag') {
                    await handleCreateTag(val);
                  } else if (activeInlineModal.type === 'edit-tag') {
                    if (val !== activeInlineModal.opt.label) {
                      const res = await editDiscoveryTag({
                        id: activeInlineModal.opt.value,
                        name: val,
                      });
                      if (res)
                        setTagOptions((prev) =>
                          prev.map((t) =>
                            t.value === activeInlineModal.opt.value
                              ? { ...t, label: val }
                              : t
                          )
                        );
                    }
                  }
                  setActiveInlineModal(null);
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
