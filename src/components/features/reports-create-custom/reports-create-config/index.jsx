'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NoDataFound } from '@/components/ui/no-data-found';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/reports-create-custom/shared/styles.module.css';
import { useReportsCreateCustom } from '@/hooks/reports-create-custom';
import { getReportIcon } from '@/utils/constants/reports';

export const ReportsCreateConfig = () => {
  const router = useRouter();
  const {
    options,
    error,
    loadOptions,
    selectedReportType,
    reportConfig,
    updateReportConfig,
    nameError,
    isSaving,
    saveReport,
  } = useReportsCreateCustom();

  if (error) {
    return (
      <div className={`${sharedStyles.rightPanel} ${sharedStyles.message}`}>
        <NoDataFound title="Options Not Loaded" description="The server did not answer." icon="mdi:alert-circle" />
        <Button onClick={loadOptions}>Try Again</Button>
      </div>
    );
  }
  if (!options || !selectedReportType) {
    return <div className={`${sharedStyles.rightPanel} ${sharedStyles.message}`}>Loading options...</div>;
  }

  return (
    <div className={sharedStyles.rightPanel}>
      <div className={sharedStyles.configHeader}>
        <div className={sharedStyles.configHeaderLeft}>
          <Icon icon={getReportIcon(selectedReportType.id)} width={24} />
          <div>
            <h2>{selectedReportType.name} Report</h2>
            <p>{selectedReportType.description}</p>
          </div>
        </div>
      </div>

      <div className={sharedStyles.configContent}>
        <div className={sharedStyles.configSection}>
          <div className={sharedStyles.sectionHeader}>
            <Icon icon="mdi:information" width={16} />
            <span>Basic Information</span>
          </div>
          <div className={sharedStyles.sectionContent}>
            <div className={sharedStyles.formGroup}>
              <label htmlFor="report-name">Report Name *</label>
              <Input
                id="report-name"
                value={reportConfig.name}
                onChange={(e) => updateReportConfig({ name: e.target.value })}
                placeholder="Enter report name"
                maxLength={255}
                error={nameError}
              />
            </div>
            <div className={sharedStyles.formGroupFullWidth}>
              <label htmlFor="report-description">Description</label>
              <textarea
                id="report-description"
                className={sharedStyles.textarea}
                value={reportConfig.description}
                onChange={(e) => updateReportConfig({ description: e.target.value })}
                placeholder="Enter description"
                maxLength={1000}
                rows={3}
              />
            </div>
          </div>
        </div>

        <div className={sharedStyles.configSection}>
          <div className={sharedStyles.sectionHeader}>
            <Icon icon="mdi:database" width={16} />
            <span>Data Selection</span>
          </div>
          <div className={sharedStyles.sectionContent}>
            <div className={sharedStyles.formGroup}>
              <label>Time Range</label>
              {selectedReportType.fixed_period ? (
                <Input value={selectedReportType.fixed_period} title="This report type has a fixed period" disabled />
              ) : (
                <SelectComponent
                  value={reportConfig.timeRange}
                  onChange={(e) => updateReportConfig({ timeRange: e.target.value })}
                  options={options.time_range_options}
                  isClearable={false}
                  isSearchable={false}
                />
              )}
            </div>
            {selectedReportType.uses_metrics && (
              <div className={sharedStyles.formGroup}>
                <label>Metrics</label>
                <SelectComponent
                  isMulti
                  value={reportConfig.metrics}
                  onChange={(e) => updateReportConfig({ metrics: e.target.value })}
                  options={options.metric_options}
                  placeholder="All metrics"
                />
              </div>
            )}
            <div className={sharedStyles.formGroup}>
              <label>Devices</label>
              <SelectComponent
                isMulti
                value={reportConfig.devices}
                onChange={(e) => updateReportConfig({ devices: e.target.value })}
                options={options.device_options}
                placeholder={reportConfig.groups.length ? 'Only the devices of the groups' : 'All devices'}
              />
            </div>
            <div className={sharedStyles.formGroup}>
              <label>Groups</label>
              <SelectComponent
                isMulti
                value={reportConfig.groups}
                onChange={(e) => updateReportConfig({ groups: e.target.value })}
                options={options.group_options}
                placeholder={reportConfig.devices.length ? 'Only the selected devices' : 'All groups'}
              />
            </div>
          </div>
        </div>
      </div>

      <div className={sharedStyles.configFooter}>
        <Button onClick={() => router.push('/reports')} variant="secondary">
          Cancel
        </Button>
        <Button onClick={saveReport} disabled={isSaving}>
          <Icon icon="mdi:check" width={18} />
          {isSaving ? 'Creating...' : 'Create Report'}
        </Button>
      </div>
    </div>
  );
};
