'use client';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import { useSettingsMenu } from '@/hooks/settings/useSettingsMenu';
import landingStyles from './settings-landing.module.css';
import styles from './shared-settings-styles.module.css';

const SettingsLanding = () => {
  const router = useRouter();
  const cards = useSettingsMenu().flatMap((group) => group.items);

  return (
    <div className={styles.mainContent}>
      <div className={styles.landingContent}>
        <div className={landingStyles.landingHeader}>
          <div className={landingStyles.landingHeaderIcon}>
            <Icon icon="mdi:cog-box" width={48} height={48} />
          </div>
          <div>
            <h2 className={landingStyles.landingTitle}>Settings Overview</h2>
            <p className={landingStyles.landingDescription}>
              Manage all your application settings from one central location
            </p>
          </div>
        </div>

        <div className={landingStyles.cardsGrid}>
          {cards.map((card) => (
            <div
              key={card.path}
              className={landingStyles.settingCard}
              onClick={() => router.push(card.subItems?.[0].path ?? card.path)}
            >
              <div
                className={landingStyles.cardIcon}
                style={{
                  backgroundColor: `${card.color}20`,
                  color: card.color,
                }}
              >
                <Icon icon={card.icon} width={32} height={32} />
              </div>
              <div className={landingStyles.cardContent}>
                <h3 className={landingStyles.cardTitle}>{card.label}</h3>
                <p className={landingStyles.cardDescription}>
                  {card.description}
                </p>
              </div>
              <div className={landingStyles.cardArrow}>
                <Icon icon="mdi:chevron-right" width={24} height={24} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SettingsLanding;
