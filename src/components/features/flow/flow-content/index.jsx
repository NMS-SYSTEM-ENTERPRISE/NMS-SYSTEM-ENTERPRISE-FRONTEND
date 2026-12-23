'use client';

import { FlowAnalytics } from '@/components/features/flow/flow-analytics';
import { FlowDashboard } from '@/components/features/flow/flow-dashboard';
import { FlowExplorer } from '@/components/features/flow/flow-explorer';
import { FlowHeader } from '@/components/features/flow/flow-header';
import { FlowSidebar } from '@/components/features/flow/flow-sidebar';
import { OverallFlowAnalysis } from '@/components/features/flow/overall-flow-analysis';
import sharedStyles from '@/components/features/flow/shared/styles.module.css';
import { useFlow } from '@/hooks/flow';

export const FlowContent = () => {
  const { activeView } = useFlow();

  return (
    <div className={sharedStyles.flow}>
      <FlowSidebar />

      <div className={sharedStyles.mainContentWrapper}>
        <FlowHeader />

        <div className={sharedStyles.contentArea}>
          {activeView === 'dashboard' && <FlowDashboard />}
          {activeView === 'explorer' && <FlowExplorer />}
          {activeView === 'analytics' && <FlowAnalytics />}
          {activeView === 'overall_flow' && <OverallFlowAnalysis />}
        </div>
      </div>
    </div>
  );
};
