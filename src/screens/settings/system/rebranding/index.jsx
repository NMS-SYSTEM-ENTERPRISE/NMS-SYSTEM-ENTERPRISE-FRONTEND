'use client';

import { ConfirmModal } from '@/components/features/settings/shared/confirm-modal';
import { LoadError } from '@/components/features/settings/shared/load-error';
import { Button } from '@/components/ui/button';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { setLogos, useLogos } from '@/hooks/settings/useLogos';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { removeLogoApi, uploadLogoApi } from '@/networking/settings/system/system-apis';
import clsx from 'clsx';
import { useState } from 'react';
import styles from '../../shared-settings-styles.module.css';
import localStyles from './styles.module.css';

const LOGO_PLACES = [
  {
    place: 'login',
    title: 'Login page',
    description: 'Shown on a white background. Also in the SLA report (PDF), the user manual and on the page for a wrong address.',
    product: '/images/snr-logo-xl.svg',
  },
  {
    place: 'menu',
    title: 'Side menu',
    description: 'Shown on a dark background, in place of the product name.',
    product: '/images/snr-logo-sm.svg',
  },
];

const Rebranding = () => {
  const logos = useLogos();
  const isAdmin = useIsAdmin();
  const [placeToRemove, setPlaceToRemove] = useState(null);
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  if (!logos) return null;
  if (logos.hasFailed) return <LoadError text="Please reload this page." />;

  const handleUpload = async (place, file) => {
    if (!file) return;
    const updatedLogos = await run(place, () => uploadLogoApi(place, file));
    if (!updatedLogos) return;
    setLogos(updatedLogos);
    showSuccess('Logo saved.');
  };

  const handleRemove = async () => {
    const { place } = placeToRemove;
    setPlaceToRemove(null);
    const updatedLogos = await run(place, () => removeLogoApi(place));
    if (!updatedLogos) return;
    setLogos(updatedLogos);
    showSuccess('The product logo is back.');
  };

  return (
    <div className={styles.mainContent}>
      <div className={`${styles.contentArea} ${styles.formPageContent}`}>
        <div className={styles.contentHeader}>
          <div>
            <h2 className={styles.pageTitle}>Rebranding</h2>
            <p className={styles.pageDescription}>
              Use your own logo. SVG, PNG or JPG, 5 MB at most (SVG 300 KB). A wide logo with a transparent background
              looks best.
            </p>
          </div>
        </div>

        <div className={styles.settingsFormPanel}>
          {LOGO_PLACES.map(({ place, title, description, product }) => (
            <div key={place} className={styles.settingsSection}>
              <h3 className={styles.sectionTitle}>{title}</h3>
              <div className={localStyles.row}>
                <div className={clsx(localStyles.preview, localStyles[place])}>
                  <img src={logos[place] || product} alt={`Logo of the ${title.toLowerCase()}`} />
                </div>
                <div>
                  <p className={styles.pageDescription}>
                    {description} {logos[place] ? 'Your own logo is used.' : 'The product logo is used.'}
                  </p>
                  {isAdmin && (
                    <div className={localStyles.actions}>
                      <input
                        id={`logo-${place}`}
                        type="file"
                        accept=".svg,.png,.jpg,.jpeg"
                        hidden
                        onChange={(e) => {
                          handleUpload(place, e.target.files[0]);
                          e.target.value = ''; // the same file can be selected again
                        }}
                      />
                      <Button
                        variant="cyan"
                        disabled={!!busy}
                        onClick={() => document.getElementById(`logo-${place}`).click()}
                      >
                        {busy === place ? 'Saving…' : 'Browse Logo'}
                      </Button>
                      {logos[place] && (
                        <Button variant="secondary" disabled={!!busy} onClick={() => setPlaceToRemove({ place, title })}>
                          Use the product logo
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ConfirmModal
        isOpen={!!placeToRemove}
        title={`Remove your logo: ${placeToRemove?.title}?`}
        confirmText="Use the product logo"
        onConfirm={handleRemove}
        onClose={() => setPlaceToRemove(null)}
      >
        <p>The product logo is shown again. To use your logo later, upload it once more.</p>
      </ConfirmModal>
    </div>
  );
};

export default Rebranding;
