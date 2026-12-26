'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectComponent } from '@/components/ui/select';
import { Icon } from '@iconify/react';
import { useRouter } from 'next/navigation';
import sharedStyles from '@/components/features/reports/shared/styles.module.css';
import { useReports } from '@/hooks/reports';
import { usePermissions } from '@/hooks/usePermissions';
import { REPORT_KIND_OPTIONS } from '@/utils/constants/reports';

export const ReportsToolbar = () => {
  const router = useRouter();
  const { can } = usePermissions();
  const { totalReports, searchQuery, setSearchQuery, reportKind, setReportKind } = useReports();

  return (
    <div className={sharedStyles.toolbar}>
      <span className={sharedStyles.resultCount}>
        {totalReports} report{totalReports !== 1 ? 's' : ''}
      </span>
      <div className={sharedStyles.toolbarRight}>
        <Input
          type="text"
          placeholder="Search reports..."
          containerClassName={sharedStyles.searchBar}
          icon={<Icon icon="mdi:magnify" width={16} />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <SelectComponent
          className={sharedStyles.kindSelect}
          options={REPORT_KIND_OPTIONS}
          value={reportKind}
          onChange={(e) => setReportKind(e.target.value)}
          placeholder="Default and Custom"
          isSearchable={false}
        />
        {can('reports', 'write') && (
          <Button className={sharedStyles.createBtn} onClick={() => router.push('/reports/create-custom')}>
            Create Custom Report
          </Button>
        )}
      </div>
    </div>
  );
};
