import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { useToast } from '@/hooks/useToast';
import { IDENTITY_PROVIDER_OPTIONS, NAME_ID_FORMAT_OPTIONS } from '@/utils/constants/settings/users/single-sign-on';
import { copyToClipboard } from '@/utils/copyToClipboard';
import { Icon } from '@iconify/react';
import { useRef } from 'react';
import mainStyles from '@/screens/settings/shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const CopyableField = ({ label, value }) => {
  const { showSuccess } = useToast();
  const handleCopy = async () => {
    if (await copyToClipboard(value)) showSuccess(`${label} copied to clipboard`);
  };

  return (
    <FormField label={label}>
      <div className={localStyles.inputWithCopy}>
        <input type="text" value={value} readOnly aria-label={label} />
        <button type="button" className={localStyles.copyButton} title="Copy to clipboard" onClick={handleCopy}>
          <Icon icon="mdi:content-copy" width={18} height={18} />
        </button>
      </div>
    </FormField>
  );
};

/** A button that opens the file dialog and gives the chosen file */
const FileButton = ({ children, accept, onFile, disabled }) => {
  const inputRef = useRef(null);
  const handleChange = (e) => {
    const [file] = e.target.files;
    e.target.value = ''; // the same file can be chosen again
    if (file) onFile(file);
  };

  return (
    <>
      <input ref={inputRef} type="file" accept={accept} onChange={handleChange} hidden />
      <Button variant="secondary" type="button" onClick={() => inputRef.current.click()} disabled={disabled}>
        {children}
      </Button>
    </>
  );
};

export const SsoForm = ({ config, onChange, onMetadataFile, onSave, onReset, busy }) => {
  const isAdmin = useIsAdmin();

  const renderInput = (key, label, props) => (
    <FormField label={label} {...props}>
      <Input
        type="text"
        value={config[key] || ''}
        onChange={(e) => onChange(key, e.target.value)}
        disabled={!isAdmin}
      />
    </FormField>
  );

  return (
    <div className={mainStyles.settingsFormPanel}>
      <div className={mainStyles.settingsSection}>
        <h3 className={mainStyles.sectionTitle}>Service Provider Details</h3>
        <p className={localStyles.sectionNote}>Copy these values into your identity provider.</p>
        <div className={mainStyles.formGrid}>
          <CopyableField label="Service Provider Entity ID" value={config.sp_entity_id} />
          <CopyableField label="Redirect / ACS URL" value={config.sp_acs_url} />
          <CopyableField label="Service Provider Login URL" value={config.sp_login_url} />
          <CopyableField label="Service Provider Logout URL" value={config.sp_logout_url} />
        </div>
      </div>

      <div className={mainStyles.settingsSection}>
        <h3 className={mainStyles.sectionTitle}>Identity Provider Details</h3>
        <div className={mainStyles.formGrid}>
          <FormField label="Single Sign-On" helpText="On: the sign-in page shows a button for the company account.">
            <ToggleSwitch
              checked={config.is_active}
              onChange={(value) => onChange('is_active', value)}
              disabled={!isAdmin}
              showInlineLabel
            />
          </FormField>

          <FormField label="Identity Provider Configuration" helpText="Fills the fields below from the file.">
            <div className={localStyles.buttonGroup}>
              <FileButton accept=".xml,text/xml" onFile={onMetadataFile} disabled={!isAdmin || !!busy}>
                Upload Metadata File
              </FileButton>
            </div>
          </FormField>

          <FormField label="Identity Provider">
            <SelectComponent
              value={config.idp_type}
              onChange={(e) => onChange('idp_type', e.target.value)}
              options={IDENTITY_PROVIDER_OPTIONS}
              isDisabled={!isAdmin}
              isClearable={false}
            />
          </FormField>
          <FormField label="NameID Format">
            <SelectComponent
              value={config.nameid_format}
              onChange={(e) => onChange('nameid_format', e.target.value)}
              options={NAME_ID_FORMAT_OPTIONS}
              isDisabled={!isAdmin}
              isClearable={false}
            />
          </FormField>
          {renderInput('idp_entity_id', 'Identity Provider Entity ID', { required: config.is_active })}
          {renderInput('idp_login_url', 'Identity Provider Login URL', { required: config.is_active })}
          {renderInput('idp_logout_url', 'Identity Provider Logout URL')}
          {config.certificate_fingerprint && (
            <CopyableField label="Fingerprint of the saved certificate (SHA-256)" value={config.certificate_fingerprint} />
          )}
        </div>

        <FormField
          className={localStyles.certificateField}
          label="Identity Provider X.509 Certificate"
          required={config.is_active}
          helpText="Only answers signed with this certificate are accepted. An uploaded file must be in PEM format: text that starts with -----BEGIN CERTIFICATE-----."
        >
          <textarea
            className={`${mainStyles.formTextarea} ${localStyles.certificate}`}
            value={config.x509_certificate || ''}
            onChange={(e) => onChange('x509_certificate', e.target.value)}
            placeholder="-----BEGIN CERTIFICATE-----"
            aria-label="Identity Provider X.509 Certificate"
            spellCheck={false}
            disabled={!isAdmin}
          />
          <div className={localStyles.buttonGroup}>
            <FileButton
              accept=".pem,.crt,.cer,.cert"
              onFile={async (file) => onChange('x509_certificate', await file.text())}
              disabled={!isAdmin}
            >
              Upload Certificate
            </FileButton>
          </div>
        </FormField>
      </div>

      {isAdmin && (
        <div className={localStyles.actionButtons}>
          <Button variant="secondary" onClick={onReset} type="button" disabled={!!busy}>
            Reset to Defaults
          </Button>
          <Button variant="primary" onClick={onSave} type="button" disabled={!!busy}>
            {busy === 'save' ? 'Saving…' : 'Save Configuration'}
          </Button>
        </div>
      )}
    </div>
  );
};
