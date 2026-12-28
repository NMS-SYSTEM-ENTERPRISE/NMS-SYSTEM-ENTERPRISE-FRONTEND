'use client';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import { usePermissions } from '@/hooks/usePermissions';
import landingStyles from './settings-landing.module.css';
import styles from './shared-settings-styles.module.css';

const SettingsLanding = () => {
  const router = useRouter();
  const { canOpen } = usePermissions();

  const settingCards = [
    {
      icon: 'mdi:account',
      title: 'My Account',
      description: 'Manage personal account details and preferences',
      path: '/settings/my-account',
      color: '#00AEEF',
    },
    {
      icon: 'mdi:account-group',
      title: 'User Management',
      description: 'Manage users, roles, and access controls',
      path: '/settings/user/users',
      color: '#4CAF50',
    },
    {
      icon: 'mdi:cog',
      title: 'System Settings',
      description: 'Mail server, two factor login, data retention and rebranding',
      path: '/settings/system/mail-server',
      color: '#607D8B',
    },
    {
      icon: 'mdi:radio',
      title: 'Discovery Settings',
      description: 'Configure discovery and credential profiles',
      path: '/settings/discovery/credential',
      color: '#9C27B0',
    },
    {
      icon: 'mdi:file-cog',
      title: 'NCM Settings',
      description: 'Device logins, backup schedules, baseline, compliance policies and routing',
      path: '/settings/ncm/device-logins',
      color: '#009688',
    },
    {
      icon: 'mdi:target-variant',
      title: 'Service Level',
      description: 'Set the SLO and SLA targets of all devices, types, groups or single devices',
      path: '/settings/service-level',
      color: '#FF9800',
    },
  ];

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
          {settingCards.filter((card) => canOpen(card.path) !== false).map((card, index) => (
            <div
              key={index}
              className={landingStyles.settingCard}
              onClick={() => router.push(card.path)}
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
                <h3 className={landingStyles.cardTitle}>{card.title}</h3>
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
