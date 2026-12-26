'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { SettingsStatusMessage } from '@/components/features/settings/shared/settings-status-message';
import { SsoForm } from '@/components/features/settings/user/single-sign-on/sso-form';
import { TimelineModal } from '@/components/ui/timeline-modal';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import {
  getSsoConfigApi,
  readSsoMetadataApi,
  resetSsoConfigApi,
  updateSsoConfigApi,
} from '@/networking/settings/user/single-sign-on/sso-apis';
import sharedStyles from '@/screens/settings/shared-settings-styles.module.css';
import { SSO_TIMELINE_STEPS } from '@/utils/constants/settings/users/single-sign-on';
import { Icon } from '@iconify/react';
import { useEffect, useState } from 'react';

const SingleSignOn = () => {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [showTimeline, setShowTimeline] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const { busy, run } = useRequest();
  const { showSuccess, showInfo } = useToast();

  useEffect(() => {
    getSsoConfigApi()
      .then(({ data }) => setConfig(data))
      .catch((err) => setError(err?.detail || err?.message));
  }, []);

  const handleSave = async () => {
    const { is_active, idp_type, idp_entity_id, idp_login_url, idp_logout_url, nameid_format, x509_certificate } = config;
    const saved = await run('save', () =>
      updateSsoConfigApi({
        is_active,
        idp_type,
        idp_entity_id,
        idp_login_url,
        idp_logout_url,
        nameid_format,
        x509_certificate,
      })
    );
    if (!saved) return;
    setConfig(saved);
    showSuccess(`Saved. Single sign-on is ${saved.is_active ? 'on' : 'off'}.`);
  };

  const handleReset = async () => {
    setIsResetOpen(false);
    const defaults = await run('reset', resetSsoConfigApi);
    if (!defaults) return;
    setConfig(defaults);
    showSuccess('The default single sign-on settings are back.');
  };

  const handleMetadataFile = async (file) => {
    const provider = await run('metadata', () => readSsoMetadataApi(file));
    if (!provider) return;
    setConfig((prev) => ({ ...prev, ...provider }));
    showInfo('The file is read into the form. Check the values, then save.');
  };

  return (
    <div className={sharedStyles.mainContent}>
      <div className={`${sharedStyles.contentArea} ${sharedStyles.formPageContent}`}>
        <div className={sharedStyles.contentHeader}>
          <div>
            <h2 className={sharedStyles.pageTitle}>Single Sign-On</h2>
            <p className={sharedStyles.pageDescription}>
              Users sign in to the NMS with their company account (SAML 2.0). A person who signs in for the first time is
              added to Users without a role. For more information:{' '}
              <button type="button" className={sharedStyles.linkBlue} onClick={() => setShowTimeline(true)}>
                Single Sign-On <Icon icon="mdi:open-in-new" width={14} height={14} />
              </button>
            </p>
          </div>
        </div>

        {config ? (
          <SsoForm
            config={config}
            onChange={(key, value) => setConfig((prev) => ({ ...prev, [key]: value }))}
            onMetadataFile={handleMetadataFile}
            onSave={handleSave}
            onReset={() => setIsResetOpen(true)}
            busy={busy}
          />
        ) : (
          <SettingsStatusMessage variant={error ? 'error' : undefined}>
            {error || 'Loading SSO Configuration...'}
          </SettingsStatusMessage>
        )}
      </div>

      <ConfirmModal
        isOpen={isResetOpen}
        title="Reset single sign-on to default?"
        confirmText="Reset to default"
        danger
        onConfirm={handleReset}
        onClose={() => setIsResetOpen(false)}
      >
        <p>This is saved at once:</p>
        <ul>
          <li>Single sign-on is switched off, and its button leaves the sign-in page.</li>
          <li>The identity provider&apos;s entity ID, login URL, logout URL and certificate are cleared.</li>
          <li>Company users can no longer sign in. Their accounts stay in Users.</li>
        </ul>
        <p>This cannot be undone. To use it again, upload the metadata file again.</p>
      </ConfirmModal>

      <TimelineModal
        isOpen={showTimeline}
        onClose={() => setShowTimeline(false)}
        title="Single Sign-On Setup"
        steps={SSO_TIMELINE_STEPS}
      />
    </div>
  );
};

export default SingleSignOn;
