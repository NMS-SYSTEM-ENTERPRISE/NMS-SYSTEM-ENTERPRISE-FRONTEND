import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { useCredentialProfile } from '@/hooks/discovery-settings/credential-profile/profile/useCredentialProfile';
import { useDiscoveryGroups } from '@/hooks/discovery-settings/discovery-profile/groups/useDiscoveryGroups';
import { useDiscoveryTags } from '@/hooks/discovery-settings/discovery-profile/tags/useDiscoveryTags';
import { useModalClose } from '@/hooks/useModalClose';
import {
  deviceTypesApi,
  uploadCsvApi,
} from '@/networking/discovery-settings/discovery-profile/profile/profile-apis';
import {
  getCredentialLabel,
  getCsvFileName,
  PING_ONLY_TEXT,
} from '@/utils/constants/settings/discovery/profile/details';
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

const MODE_TO_METHOD = {
  single: 'Single IP',
  range: 'IP Range',
  cidr: 'CIDR Notation',
  csv: 'CSV Upload',
};
// Profiles saved earlier can have the short names
const METHOD_TO_MODE = {
  ...Object.fromEntries(Object.entries(MODE_TO_METHOD).map(([mode, method]) => [method, mode])),
  CIDR: 'cidr',
  CSV: 'csv',
};

const MAX_TARGETS = 65536; // the server's limit for one profile, a /16

/** An IPv4 address as a number; null when it is not one */
const parseIp = (text) => {
  const parts = text.trim().split('.');
  const isIp = parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) < 256);
  return isIp ? parts.reduce((number, part) => number * 256 + Number(part), 0) : null;
};

const NOT_AN_IP = 'Enter an IP address such as 192.168.1.10.';

// The same rules as on the server, field by field for each input method
const findTargetErrors = (mode, { host, startIP, endIP, cidr, csvFile }) => {
  if (mode === 'single') {
    const target = host.trim();
    if (!target) return { host: 'IP Address or Hostname is required.' };
    if (/^[\d.]+$/.test(target)) return parseIp(target) === null ? { host: NOT_AN_IP } : {};
    return /^[a-z0-9][a-z0-9.-]*$/i.test(target) ? {} : { host: 'Enter one IP address or hostname.' };
  }
  if (mode === 'range') {
    const [first, last] = [parseIp(startIP), parseIp(endIP)];
    const found = {};
    if (first === null) found.startIP = startIP.trim() ? NOT_AN_IP : 'Start IP is required.';
    if (last === null) found.endIP = endIP.trim() ? NOT_AN_IP : 'End IP is required.';
    if (first !== null && last !== null) {
      if (last < first) found.endIP = 'End IP must be the same as Start IP or higher.';
      else if (last - first >= MAX_TARGETS) found.endIP = `The range is too large: at most ${MAX_TARGETS} addresses.`;
    }
    return found;
  }
  if (mode === 'cidr') {
    if (!cidr.trim()) return { cidr: 'CIDR Notation is required.' };
    // 192.168.1.* is accepted as 192.168.1.0/24
    const [address, prefix = '32', ...rest] = cidr.trim().replace('*', '0/24').split('/');
    if (parseIp(address) === null || rest.length || !/^\d{1,2}$/.test(prefix) || Number(prefix) > 32)
      return { cidr: 'Enter a network such as 192.168.1.0/24.' };
    return Number(prefix) < 16 ? { cidr: `The network is too large: at most a /16 (${MAX_TARGETS} addresses).` } : {};
  }
  if (mode === 'csv' && !csvFile) return { csvFile: 'CSV File is required.' };
  return {};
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
      ? { name: getCsvFileName(profile.csv_file_path), serverPath: profile.csv_file_path }
      : null,
    timeout: String(profile?.timeout || 30),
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
  const [isUploading, setIsUploading] = useState(false);
  const overlayProps = useModalClose(true, isSaving ? undefined : onClose);

  const [inputMode, setInputMode] = useState(METHOD_TO_MODE[profile?.target_input_method] || null);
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
  const isInlineFormOpen = Boolean(activeInlineModal) && !activeInlineModal.type.startsWith('delete-');
  const inlineFormOverlayProps = useModalClose(isInlineFormOpen, () => setActiveInlineModal(null));

  useEffect(() => {
    const loadDropdownData = async () => {
      const [creds, groups, tags, types] = await Promise.all([
        getAllCredentialProfiles({ limit: 1000 }),
        getAllDiscoveryGroups({ limit: 1000 }),
        getAllDiscoveryTags({ limit: 1000 }),
        deviceTypesApi().catch(() => null),
      ]);
      if (types?.data?.items)
        setDeviceTypeOptions(types.data.items.map((t) => ({ value: t, label: t })));
      if (creds?.items)
        setCredentialOptions(
          creds.items.map((c) => ({ value: c.id, label: getCredentialLabel(c) }))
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

    Object.assign(newErrors, findTargetErrors(inputMode, formData));
    const timeout = Number(formData.timeout);
    if (!/^\d+$/.test(formData.timeout) || timeout < 10 || timeout > 300)
      newErrors.timeout = 'Timeout must be a whole number from 10 to 300 seconds.';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // The file is sent when it is chosen, so its addresses are counted before the profile is saved
  const handleCsvFileChange = async (file) => {
    clearError('csvFile');
    setIsUploading(true);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await uploadCsvApi(body);
      setFormData((prev) => ({
        ...prev,
        csvFile: {
          name: data.file_name,
          serverPath: data.csv_file_path,
          ipCount: data.ip_count,
          invalidRows: data.invalid_rows,
          file, // for the preview
        },
      }));
    } catch (error) {
      const message = (typeof error?.detail === 'string' && error.detail) || error?.message || 'CSV upload failed.';
      setErrors((prev) => ({ ...prev, csvFile: `${file.name}: ${message}` }));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving || isUploading) return;
    if (validateForm()) {
      setIsSaving(true);
      // Map frontend type to API-expected discovery_type string
      const discoveryTypeMap = {
        network: 'Network Device',
        server: 'Server',
        virtualization: 'Virtualization',
        storage: 'Storage',
        application: 'Application',
        other: formData.otherType.trim(),
      };

      // Build the API-compliant payload
      const apiPayload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        discovery_type: discoveryTypeMap[formData.type],
        target_input_method: MODE_TO_METHOD[inputMode],
        // Only the field of the chosen method; the others are emptied
        ip_address_or_hostname: inputMode === 'single' ? formData.host.trim() : null,
        start_ip: inputMode === 'range' ? formData.startIP.trim() : null,
        end_ip: inputMode === 'range' ? formData.endIP.trim() : null,
        cidr_notation: inputMode === 'cidr' ? formData.cidr.trim() : null,
        csv_file_path: inputMode === 'csv' ? formData.csvFile.serverPath : null,
        timeout: Number(formData.timeout),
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
      <div className={styles.modalOverlay} {...overlayProps}>
        <div
          className={styles.modalContent}
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.modal_header}>
            <h2 className={styles.modal_title}>
              {profile?.id ? 'Edit Discovery Profile' : 'Create Discovery Profile'}
            </h2>
            <button type="button" className={styles.modal_close} onClick={onClose} disabled={isSaving}>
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
                clearError('otherType');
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
                ['inputMode', 'host', 'startIP', 'endIP', 'cidr', 'csvFile'].forEach(clearError);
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
                isUploading={isUploading}
                onFileChange={handleCsvFileChange}
                error={errors.csvFile}
              />
            )}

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
              <p className={styles.helpText}>
                How long to wait for a device to answer a credential, at least 10 seconds. A ping
                waits up to 3 seconds.
              </p>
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
              <p className={styles.helpText}>
                {formData.credentials.length > 0
                  ? 'Each address is tried with these. The port is set in the credential.'
                  : PING_ONLY_TEXT}
              </p>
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
                credential or none) are added to monitoring once each run finishes, up to the license device limit.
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

            {Object.keys(errors).length > 0 && (
              <span className={styles.errorText} role="alert">
                Not saved: correct the fields marked in red.
              </span>
            )}

            <div className={styles.modal_footer}>
              <Button type="button" onClick={onClose} variant="secondary" disabled={isSaving}>
                Cancel
              </Button>
              <Button type="submit" variant="cyan" disabled={isSaving || isUploading}>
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
      {isInlineFormOpen && (
        <div
          className={styles.modalOverlay}
          style={{ zIndex: 1100 }}
          {...inlineFormOverlayProps}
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
