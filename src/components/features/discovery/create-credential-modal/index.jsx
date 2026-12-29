import { TagSelector } from '@/components/common/tag-selector';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/ui/delete-modal';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { useCredentialTags } from '@/hooks/discovery-settings/credential-profile/tags/useCredentialTags';
import { useCredentialGroups } from '@/hooks/discovery-settings/credential-profile/groups/useCredentialGroups';
import { required, useFormValidation } from '@/hooks/useFormValidation';
import { useModalClose } from '@/hooks/useModalClose';
import {
  AUTH_TYPES,
  COMMUNITY_TYPES,
  CREDENTIAL_TYPES,
  DEFAULT_PORTS,
  getSecurityLevel,
  OPTIONAL_AUTH_TYPES,
  SECURITY_LEVELS,
} from '@/utils/constants/settings/discovery/credential/types';
import { Icon } from '@iconify/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from './styles.module.css';

// Types the discovery engine cannot log in with yet
const NOT_USED_BY_DISCOVERY = {
  WMI: 'WMI is not used by discovery yet: Windows hosts are found by ping (add a Ping credential) or by SSH/HTTP.',
  IPMI: 'IPMI is not used by discovery yet.',
};

const usesLogin = ({ type }) => AUTH_TYPES.includes(type) || OPTIONAL_AUTH_TYPES.includes(type);
const usesPassword = (values) =>
  usesLogin(values) && (values.type !== 'SNMP v3' || values.securityLevel !== 'noAuthNoPriv');
const usesPrivacy = ({ type, securityLevel }) => type === 'SNMP v3' && securityLevel === 'authPriv';

// SNMP v3 refuses shorter passwords
const snmpPassword = (label) => (value) =>
  required(`${label} is required`)(value) || (value.length < 8 ? `${label} needs at least 8 characters` : null);

export const CreateCredentialModal = ({ credential, onClose, onSave }) => {
  const {
    getAllCredentialTags,
    createCredentialTag,
    editCredentialTag,
    deleteCredentialTag,
  } = useCredentialTags();

  const {
    getAllCredentialGroups,
    createCredentialGroup,
    editCredentialGroup,
    deleteCredentialGroup,
  } = useCredentialGroups();

  const [formData, setFormData] = useState({
    name: credential?.name || '',
    type: credential?.type || 'Ping',
    community_string: credential?.community_string || '',
    username: credential?.username || '',
    password: credential?.password || '',
    securityLevel: credential?.type === 'SNMP v3' ? getSecurityLevel(credential) : 'authPriv',
    authProtocol: credential?.auth_protocol || 'SHA',
    privProtocol: credential?.priv_protocol || 'AES',
    privPassword: credential?.privacy_password || '',
    port:
      credential?.port !== undefined && credential?.port !== null && credential?.port !== 0
        ? String(credential.port)
        : DEFAULT_PORTS[credential?.type || 'Ping'] ?? '',
    groups: Array.isArray(credential?.groups)
      ? credential.groups.map((g) => g.id || g)
      : [],
    tags: Array.isArray(credential?.tags)
      ? credential.tags.map((t) => t.id || t)
      : [],
  });

  const [groupOptions, setGroupOptions] = useState([]);
  const [activeInlineModal, setActiveInlineModal] = useState(null);
  const [inlineModalInputValue, setInlineModalInputValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isGroupFormOpen = Boolean(activeInlineModal) && !activeInlineModal.type.startsWith('delete-');
  const overlayProps = useModalClose(true, isSaving ? undefined : onClose);
  const groupFormOverlayProps = useModalClose(isGroupFormOpen, () => setActiveInlineModal(null));

  useEffect(() => {
    const loadGroups = async () => {
      const res = await getAllCredentialGroups({ limit: 1000 });
      if (res?.items) {
        setGroupOptions(res.items.map((g) => ({ value: g.id, label: g.name })));
      }
    };
    loadGroups();
  }, [getAllCredentialGroups]);

  const handleCreateGroup = async (inputValue) => {
    const res = await createCredentialGroup({ name: inputValue });
    if (res && res.id) {
      const newOption = { value: res.id, label: res.name || inputValue };
      setGroupOptions((prev) => [...prev, newOption]);
      setFormData((prev) => ({
        ...prev,
        groups: [...(prev.groups || []), res.id],
      }));
    }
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

  const handleFetchTags = useCallback(async () => {
    const res = await getAllCredentialTags({ limit: 1000 });
    if (res?.items) {
      return res.items.map((t) => ({ id: t.id, name: t.name }));
    }
    return [];
  }, [getAllCredentialTags]);

  const handleCreateTag = useCallback(
    async (name) => {
      const res = await createCredentialTag({ name });
      if (res && res.id) {
        return { id: res.id, name: res.name || name };
      }
      return null;
    },
    [createCredentialTag]
  );

  const handleEditTag = useCallback(
    async ({ id, name }) => {
      const res = await editCredentialTag({ id, name });
      return res;
    },
    [editCredentialTag]
  );

  const handleDeleteTag = useCallback(
    async (id) => {
      const res = await deleteCredentialTag(id);
      return res;
    },
    [deleteCredentialTag]
  );

  const validationRules = useMemo(
    () => ({
      name: required('Credential Name is required'),
      type: required('Credential Type is required'),
      community_string: (value, values) =>
        COMMUNITY_TYPES.includes(values.type)
          ? required('Community String is required')(value)
          : null,
      username: (value, values) =>
        AUTH_TYPES.includes(values.type)
          ? required('Username is required')(value)
          : null,
      password: (value, values) => {
        if (!usesPassword(values) || OPTIONAL_AUTH_TYPES.includes(values.type)) return null;
        return values.type === 'SNMP v3'
          ? snmpPassword('Auth Password')(value)
          : required('Password is required')(value);
      },
      privPassword: (value, values) =>
        usesPrivacy(values) ? snmpPassword('Privacy Password')(value) : null,
      port: (value, values) => {
        const port = value.trim();
        if (values.type === 'Ping' || !port) return null;
        return /^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535
          ? null
          : 'Port must be a number from 1 to 65535';
      },
    }),
    []
  );

  const { getFieldError, handleBlur, validateAll, revalidateField } =
    useFormValidation(formData, validationRules, { isActive: true });

  const isSnmpV3 = formData.type === 'SNMP v3';

  const updateField = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      // A new type brings its own port, unless the user typed a different one
      if (field === 'type' && (prev.port === '' || prev.port === (DEFAULT_PORTS[prev.type] ?? ''))) {
        next.port = DEFAULT_PORTS[value] ?? '';
      }
      if (field === 'type' && value === 'Ping') next.port = '';
      return next;
    });
    revalidateField(field);
  };

  useEffect(() => {
    revalidateField('community_string');
    revalidateField('username');
    revalidateField('password');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.type]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving || !validateAll()) return;

    const payload = {
      name: formData.name.trim(),
      type: formData.type,
      // 0 = the protocol's default port (the engine applies it)
      port: formData.type === 'Ping' ? 0 : Number(formData.port),
      community_string: COMMUNITY_TYPES.includes(formData.type) ? formData.community_string : null,
      username: (usesLogin(formData) && formData.username.trim()) || null,
      password: (usesPassword(formData) && formData.password) || null,
      security_level: isSnmpV3 ? formData.securityLevel : null,
      auth_protocol: isSnmpV3 && usesPassword(formData) ? formData.authProtocol : null,
      priv_protocol: usesPrivacy(formData) ? formData.privProtocol : null,
      privacy_password: usesPrivacy(formData) ? formData.privPassword : null,
      tag_ids: formData.tags,
      group_ids: Array.isArray(formData.groups) ? formData.groups : [],
    };

    setIsSaving(true);
    await onSave(payload);
    setIsSaving(false);
  };

  const passwordLabel = isSnmpV3 ? 'Auth Password' : 'Password';
  const passwordField = (
    <FormField label={passwordLabel} required={AUTH_TYPES.includes(formData.type)}>
      <Input
        type="password"
        autoComplete="new-password"
        value={formData.password}
        onChange={(e) => updateField('password', e.target.value)}
        onBlur={() => handleBlur('password')}
        error={getFieldError('password')}
        placeholder={`Enter ${passwordLabel.toLowerCase()}`}
      />
    </FormField>
  );

  return (
    <>
      <div className={styles.modalOverlay} {...overlayProps}>
        <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
          <div className={styles.modal_header}>
            <h2 className={styles.modal_title}>
              {credential?.id
                ? 'Edit Credential Profile'
                : 'Create Credential Profile'}
            </h2>
            <button
              type="button"
              className={styles.modal_close}
              onClick={onClose}
              disabled={isSaving}
            >
              <Icon icon="mdi:close" width={20} height={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className={styles.modal_body} noValidate>
            <FormField label="Credential Name" required>
              <Input
                value={formData.name}
                onChange={(e) => updateField('name', e.target.value)}
                onBlur={() => handleBlur('name')}
                error={getFieldError('name')}
                placeholder="Enter credential name"
              />
            </FormField>

            <FormField label="Credential Type" required>
              <SelectComponent
                className={styles.select}
                compact
                value={formData.type}
                onChange={(e) => updateField('type', e.target.value)}
                onBlur={() => handleBlur('type')}
                options={CREDENTIAL_TYPES.map((type) => ({
                  value: type,
                  label: type,
                }))}
                placeholder="Select credential type"
                error={getFieldError('type')}
                isClearable={false}
              />
            </FormField>

            {formData.type !== 'Ping' && (
              <FormField label="Port">
                <Input
                  value={formData.port}
                  onChange={(e) => updateField('port', e.target.value)}
                  onBlur={() => handleBlur('port')}
                  error={getFieldError('port')}
                  placeholder={formData.type === 'HTTP/HTTPS' ? '443, then 80' : 'Default'}
                />
              </FormField>
            )}

            {COMMUNITY_TYPES.includes(formData.type) && (
              <FormField label="Community String" required>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={formData.community_string}
                  onChange={(e) => updateField('community_string', e.target.value)}
                  onBlur={() => handleBlur('community_string')}
                  error={getFieldError('community_string')}
                  placeholder="Enter community string"
                />
              </FormField>
            )}

            {NOT_USED_BY_DISCOVERY[formData.type] && (
              <p className={styles.helpText}>{NOT_USED_BY_DISCOVERY[formData.type]}</p>
            )}

            {usesLogin(formData) && (
              <FormField label="Username" required={AUTH_TYPES.includes(formData.type)}>
                <Input
                  autoComplete="off"
                  value={formData.username}
                  onChange={(e) => updateField('username', e.target.value)}
                  onBlur={() => handleBlur('username')}
                  error={getFieldError('username')}
                  placeholder="Enter username"
                />
              </FormField>
            )}

            {!isSnmpV3 && usesPassword(formData) && passwordField}

            {isSnmpV3 && (
              <FormField label="Security Level" required>
                <SelectComponent
                  className={styles.select}
                  compact
                  value={formData.securityLevel}
                  onChange={(e) => updateField('securityLevel', e.target.value)}
                  options={Object.entries(SECURITY_LEVELS).map(([value, label]) => ({ value, label }))}
                  isClearable={false}
                />
              </FormField>
            )}

            {isSnmpV3 && usesPassword(formData) && (
              <div className={styles.formRow}>
                <FormField label="Auth Protocol" required>
                  <SelectComponent
                    compact
                    value={formData.authProtocol}
                    onChange={(e) =>
                      updateField('authProtocol', e.target.value)
                    }
                    options={[
                      { value: 'MD5', label: 'MD5' },
                      { value: 'SHA', label: 'SHA' },
                      { value: 'SHA-224', label: 'SHA-224' },
                      { value: 'SHA-256', label: 'SHA-256' },
                      { value: 'SHA-384', label: 'SHA-384' },
                      { value: 'SHA-512', label: 'SHA-512' },
                    ]}
                    placeholder="Select auth protocol"
                    isClearable={false}
                  />
                </FormField>

                {passwordField}
              </div>
            )}

            {usesPrivacy(formData) && (
              <div className={styles.formRow}>
                <FormField label="Priv Protocol" required>
                  <SelectComponent
                    compact
                    value={formData.privProtocol}
                    onChange={(e) =>
                      updateField('privProtocol', e.target.value)
                    }
                    options={[
                      { value: 'DES', label: 'DES' },
                      { value: 'AES', label: 'AES' },
                      { value: 'AES-192', label: 'AES-192' },
                      { value: 'AES-256', label: 'AES-256' },
                    ]}
                    placeholder="Select priv protocol"
                    isClearable={false}
                  />
                </FormField>

                <FormField label="Privacy Password" required>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={formData.privPassword}
                    onChange={(e) => updateField('privPassword', e.target.value)}
                    onBlur={() => handleBlur('privPassword')}
                    error={getFieldError('privPassword')}
                    placeholder="Enter privacy password"
                  />
                </FormField>
              </div>
            )}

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
                  updateField('groups', values);
                }}
                options={groupOptions}
                placeholder="Add Groups"
                noOptionsMessage={({ inputValue }) =>
                  inputValue
                    ? `No groups found matching "${inputValue}".`
                    : 'No groups found.'
                }
              />
            </div>

            <FormField label="Tags">
              <TagSelector
                selectedTags={formData.tags}
                onChange={(tags) => updateField('tags', tags)}
                placeholder="Add Tags"
                onFetchTags={handleFetchTags}
                onCreateTag={handleCreateTag}
                onEditTag={handleEditTag}
                onDeleteTag={handleDeleteTag}
              />
            </FormField>

            <p className={styles.mandatoryNote}>* fields are mandatory</p>

            <div className={styles.modal_footer}>
              <Button type="button" onClick={onClose} variant="secondary" disabled={isSaving}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {credential?.id ? 'Update' : 'Create'} Credential
              </Button>
            </div>
          </form>
        </div>
      </div>

      {activeInlineModal?.type?.startsWith('delete-') && (
        <DeleteConfirmationModal
          isOpen={true}
          onClose={() => setActiveInlineModal(null)}
          onConfirm={async () => {
            const opt = activeInlineModal.opt;
            const res = await deleteCredentialGroup(opt.value);
            if (res) {
              setGroupOptions((prev) => prev.filter((g) => g.value !== opt.value));
              setFormData((prev) => ({
                ...prev,
                groups: (prev.groups || []).filter((id) => id !== opt.value),
              }));
            }
            setActiveInlineModal(null);
          }}
          itemName={activeInlineModal.opt.label}
          itemType="Group"
        />
      )}

      {isGroupFormOpen && (
        <div
          className={styles.modalOverlay}
          style={{ zIndex: 1100 }}
          {...groupFormOverlayProps}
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
                {activeInlineModal.type.includes('create') ? 'Create' : 'Edit'} Group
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
                  placeholder="Enter group name..."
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
              <Button variant="secondary" onClick={() => setActiveInlineModal(null)}>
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
                      const res = await editCredentialGroup({
                        id: activeInlineModal.opt.value,
                        name: val,
                      });
                      if (res)
                        setGroupOptions((prev) =>
                          prev.map((g) =>
                            g.value === activeInlineModal.opt.value ? { ...g, label: val } : g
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
