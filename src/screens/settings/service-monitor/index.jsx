'use client';

import { ServerChecks } from '../monitor/server-checks';

const ServiceMonitorSettings = () => (
  <ServerChecks
    kinds={['service']}
    title="NMS Server Services"
    description="Warns when a service of the NMS server does not run."
    note="Services of other servers cannot be watched: the NMS would need a login on them over SSH."
    itemType="Service"
    targetLabel="Service"
    searchPlaceholder="Search services..."
  />
);

export default ServiceMonitorSettings;
