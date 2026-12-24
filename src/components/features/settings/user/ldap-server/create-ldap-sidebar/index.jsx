import { FilterSidebar } from '@/components/ui/filter-sidebar';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Button } from '@/components/ui/button';
import { required, useFormValidation } from '@/hooks/useFormValidation';
import { SERVER_TYPE_OPTIONS } from '@/utils/constants/settings/users/ldap-server';
import { Icon } from '@iconify/react';
import mainStyles from '@/screens/settings/shared-settings-styles.module.css';
import localStyles from './styles.module.css';
import { useMemo, useState } from 'react';

export const CreateLdapSidebar = ({ isOpen, onClose, server, setServer, onApply, onReset, isEditing, onTest }) => {
  const [isTesting, setIsTesting] = useState(false);

  const rules = useMemo(
    () => ({
      primary_host: required('The host is required'),
      domain_name: required('The domain name is required'),
      port: (value) => (Number(value) >= 1 && Number(value) <= 65535 ? null : 'A number from 1 to 65535'),
      user_name: required('The user name is required'),
      password: (value) => (!isEditing && !value ? 'The password is required' : null),
    }),
    [isEditing]
  );
  const { getFieldError, handleBlur, validateAll } = useFormValidation(server, rules, { isActive: isOpen });

  // false keeps the form open
  const handleSubmit = () => (validateAll() ? onApply() : false);

  const handleTestConnection = async () => {
    if (!validateAll()) return;
    setIsTesting(true);
    await onTest({
      id: server.id, // the saved password is used when none is typed
      host: server.primary_host,
      port: Number(server.port),
      username: server.user_name,
      password: server.password,
      use_ssl: server.secure_ldap,
    });
    setIsTesting(false);
  };

  return (
    <FilterSidebar
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit LDAP Server' : 'Add LDAP Server'}
      filters={[]}
      onApply={handleSubmit}
      onReset={onReset}
      applyButtonText={isEditing ? 'Save Changes' : 'Add LDAP Server'}
      resetButtonText="Reset"
    >
      <div className={mainStyles.formGrid}>
        <FormField label="Primary IP/Host" required>
          <Input
            type="text"
            placeholder="e.g. 192.168.1.1 or prod.snr-edatas.com"
            value={server.primary_host}
            onChange={(e) => setServer({ ...server, primary_host: e.target.value })}
            onBlur={() => handleBlur('primary_host')}
            error={getFieldError('primary_host')}
          />
        </FormField>

        <FormField label="Secondary IP/Host">
          <Input
            type="text"
            placeholder="e.g. 192.168.1.1 or prod.snr-edatas.com"
            value={server.secondary_host}
            onChange={(e) => setServer({ ...server, secondary_host: e.target.value })}
          />
        </FormField>

        <FormField label="Domain Name" required>
          <Input
            type="text"
            placeholder="e.g. prod.snr-edatas.com"
            value={server.domain_name}
            onChange={(e) => setServer({ ...server, domain_name: e.target.value })}
            onBlur={() => handleBlur('domain_name')}
            error={getFieldError('domain_name')}
          />
        </FormField>

        <FormField label="Server Type" required>
          <SelectComponent
            value={server.server_type}
            onChange={(e) => setServer({ ...server, server_type: e.target.value })}
            options={SERVER_TYPE_OPTIONS}
            placeholder="Select"
          />
        </FormField>

        <FormField label="Secure LDAP">
          <ToggleSwitch
            checked={server.secure_ldap}
            onChange={(val) =>
              setServer({
                ...server,
                secure_ldap: val,
                // The usual port of the choice, unless another one was typed
                port: ['389', '636'].includes(String(server.port)) ? (val ? '636' : '389') : server.port,
              })
            }
          />
        </FormField>

        <FormField label="Port" required>
          <Input
            type="text"
            value={server.port}
            onChange={(e) => setServer({ ...server, port: e.target.value })}
            onBlur={() => handleBlur('port')}
            error={getFieldError('port')}
          />
        </FormField>

        <FormField label="User Name" required>
          <Input
            type="text"
            placeholder="Account that searches the users, e.g. nms@domain.com"
            value={server.user_name}
            onChange={(e) => setServer({ ...server, user_name: e.target.value })}
            onBlur={() => handleBlur('user_name')}
            error={getFieldError('user_name')}
          />
        </FormField>

        <FormField label="Password" required={!isEditing}>
          <div className={localStyles.passwordRow}>
            <div className={localStyles.passwordInput}>
              <Input
                type="password"
                value={server.password}
                onChange={(e) => setServer({ ...server, password: e.target.value })}
                onBlur={() => handleBlur('password')}
                error={getFieldError('password')}
                placeholder={isEditing ? 'Empty = no change' : ''}
                autoComplete="new-password"
              />
            </div>
            <Button 
              variant="secondary"
              onClick={handleTestConnection} 
              disabled={isTesting}
              className={localStyles.testButton}
            >
              {isTesting ? <Icon icon="eos-icons:loading" width={16} /> : 'Test'}
            </Button>
          </div>
        </FormField>

        <FormField label="Users can sign in to the NMS">
          <ToggleSwitch
            checked={server.ldap_auth}
            onChange={(val) => setServer({ ...server, ldap_auth: val })}
          />
        </FormField>

        <FormField label="Only these LDAP groups">
          <Input
            type="text"
            placeholder="e.g. NOC, IT Admins (empty = all users)"
            value={server.ldap_groups}
            onChange={(e) => setServer({ ...server, ldap_groups: e.target.value })}
          />
        </FormField>
      </div>

      <p className={localStyles.helpTextMain}>
        A user is added to Users at the first sign in, without a role. An administrator then gives the role.
      </p>
      <p className={localStyles.helpTextSub}>
        * fields are mandatory
      </p>
    </FilterSidebar>
  );
};
