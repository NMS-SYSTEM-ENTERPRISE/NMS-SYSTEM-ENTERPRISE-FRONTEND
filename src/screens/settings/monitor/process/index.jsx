'use client';

import { ServerChecks } from '../server-checks';

const ProcessMonitorSettings = () => (
  <ServerChecks
    kinds={['process']}
    title="Process Monitor Settings"
    description="Warns when a program does not run on a server."
    note="Processes of other servers are read over SNMP. A server that does not show them cannot be watched."
    itemType="Process Monitor"
    targetLabel="Process name"
    searchPlaceholder="Search processes..."
  />
);

export default ProcessMonitorSettings;
