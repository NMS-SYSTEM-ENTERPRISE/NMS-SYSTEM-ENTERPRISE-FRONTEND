'use client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from './styles.module.css';

const NOT_AVAILABLE = 'Not available: this version of the NMS has no APM agent';

const AgentConfig = () => {
  const router = useRouter();
  const [selectedLanguage, setSelectedLanguage] = useState('java');
  const [deploymentType, setDeploymentType] = useState('Host/VM');
  const [serviceName, setServiceName] = useState('');
  const [applicationPath, setApplicationPath] = useState('');

  const languages = [
    { value: 'java', label: 'Java', icon: 'mdi:language-java' },
    { value: 'dotnet', label: '.NET', icon: 'mdi:dot-net' },
    { value: 'php', label: 'PHP', icon: 'mdi:language-php' },
    { value: 'nodejs', label: 'Node.js', icon: 'mdi:nodejs' },
  ];

  return (
    <div className={styles.agentConfig}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            className={styles.backBtn}
            onClick={() => router.push('/apm')}
          >
            <Icon icon="mdi:chevron-left" width={20} height={20} />
          </button>
          <div className={styles.configIcon}>
            <Icon icon="mdi:cog" width={24} height={24} />
          </div>
          <h1 className={styles.title}>Agent Configuration</h1>
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        <button className={`${styles.tab} ${styles.tabActive}`}>Metric</button>
        <button className={styles.tab} disabled title={NOT_AVAILABLE} style={{ opacity: 0.5, cursor: 'not-allowed' }}>Log</button>
        <button className={styles.tab} disabled title={NOT_AVAILABLE} style={{ opacity: 0.5, cursor: 'not-allowed' }}>Trace</button>
      </div>

      {/* Content */}
      <div className={styles.content}>
        {/* APM Agent Status */}
        <div className={styles.statusSection}>
          <div className={styles.statusLabel}>APM Agent Status</div>
          <div className={styles.statusBadge}>
            <span>Not available</span>
          </div>
        </div>

        {/* New Service Setup */}
        <div className={styles.setupSection}>
          <h2 className={styles.sectionTitle}>New Service Setup</h2>

          {/* Language Selection */}
          <div className={styles.formGroup}>
            <label>Choose Your Language</label>
            <div className={styles.languageGrid}>
              {languages.map((lang) => (
                <button
                  key={lang.value}
                  className={`${styles.languageBtn} ${
                    selectedLanguage === lang.value
                      ? styles.languageBtnActive
                      : ''
                  }`}
                  onClick={() => setSelectedLanguage(lang.value)}
                >
                  <Icon icon={lang.icon} width={24} height={24} />
                  <span>{lang.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Deployment Type */}
          <div className={styles.formGroup}>
            <label>
              Deployment Type <span className={styles.required}>*</span>
            </label>
            <div className={styles.deploymentTypes}>
              <button
                className={`${styles.deploymentBtn} ${
                  deploymentType === 'Host/VM' ? styles.deploymentBtnActive : ''
                }`}
                onClick={() => setDeploymentType('Host/VM')}
              >
                Host/VM
              </button>
              <button
                className={`${styles.deploymentBtn} ${
                  deploymentType === 'Docker' ? styles.deploymentBtnActive : ''
                }`}
                onClick={() => setDeploymentType('Docker')}
              >
                Docker
              </button>
            </div>
          </div>

          {/* Service Name */}
          <div className={styles.formGroup}>
            <label>
              Service Name <span className={styles.required}>*</span>
            </label>
            <Input
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder="Enter your service name"
            />
          </div>

          {/* Application Path */}
          <div className={styles.formGroup}>
            <label>
              Application Path <span className={styles.required}>*</span>
              <Icon
                icon="mdi:information-outline"
                width={16}
                height={16}
                className={styles.infoIcon}
              />
            </label>
            <Input
              value={applicationPath}
              onChange={(e) => setApplicationPath(e.target.value)}
              placeholder="/home/user/app/application.jar"
            />
          </div>

          {/* Service Attributes */}
          <div className={styles.formGroup}>
            <label>Service Attributes</label>
            <button className={styles.addBtn} disabled title={NOT_AVAILABLE} style={{ opacity: 0.5, cursor: 'not-allowed' }}>
              <Icon icon="mdi:plus-circle" width={18} height={18} />
              Add Service Attributes
            </button>
          </div>

          {/* Custom Parameters */}
          <div className={styles.formGroup}>
            <label>Custom Parameters</label>
            <button className={styles.addBtn} disabled title={NOT_AVAILABLE} style={{ opacity: 0.5, cursor: 'not-allowed' }}>
              <Icon icon="mdi:plus-circle" width={18} height={18} />
              Add Custom Parameters
            </button>
          </div>

          {/* Apply Configuration Button */}
          <div className={styles.formActions}>
            <Button disabled title={NOT_AVAILABLE}>
              Apply Configuration
            </Button>
          </div>
        </div>

        {/* Instrumentation Command */}
        <div className={styles.commandSection}>
          <h3 className={styles.commandTitle}>Instrumentation command</h3>
          <p className={styles.commandSubtitle}>No data: this version of the NMS has no APM agent to install.</p>
        </div>
      </div>
    </div>
  );
};

export default AgentConfig;
