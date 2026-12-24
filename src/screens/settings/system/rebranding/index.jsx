'use client';

import { Button } from '@/components/ui/button';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { setLogos, useLogos } from '@/hooks/settings/useLogos';
import { useRequest } from '@/hooks/settings/useRequest';
import { useToast } from '@/hooks/useToast';
import { removeLogoApi, uploadLogoApi } from '@/networking/settings/system/system-apis';
import clsx from 'clsx';
import styles from '../../shared-settings-styles.module.css';
import own from './styles.module.css';

const PLACES = [
  {
    place: 'login',
    title: 'Login page',
    description: 'Shown on a white background.',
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
  const { busy, run } = useRequest();
  const { showSuccess } = useToast();

  if (!logos) return null;

  const upload = async (place, file) => {
    if (!file) return;
    const changed = await run(place, () => uploadLogoApi(place, file));
    if (!changed) return;
    setLogos(changed);
    showSuccess('Logo saved.');
  };

  const remove = async (place) => {
    const changed = await run(place, () => removeLogoApi(place));
    if (!changed) return;
    setLogos(changed);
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
          {PLACES.map(({ place, title, description, product }) => (
            <div key={place} className={styles.settingsSection}>
              <h3 className={styles.sectionTitle}>{title}</h3>
              <div className={own.row}>
                <div className={clsx(own.preview, own[place])}>
                  <img src={logos[place] || product} alt={`Logo of the ${title.toLowerCase()}`} />
                </div>
                <div>
                  <p className={styles.pageDescription}>
                    {description} {logos[place] ? 'Your own logo is used.' : 'The product logo is used.'}
                  </p>
                  {isAdmin && (
                    <div className={own.actions}>
                      <input
                        id={`logo-${place}`}
                        type="file"
                        accept=".svg,.png,.jpg,.jpeg"
                        hidden
                        onChange={(e) => {
                          upload(place, e.target.files[0]);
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
                        <Button variant="secondary" disabled={!!busy} onClick={() => remove(place)}>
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
    </div>
  );
};

export default Rebranding;
