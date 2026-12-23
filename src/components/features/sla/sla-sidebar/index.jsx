'use client';

import { ServiceLevelMenu } from '@/components/features/service-level/side-menu';
import { useSla } from '@/hooks/sla';

/** A device type filters the report, and inside it a group. */
export const SlaSidebar = () => {
  const { options, query, setFilters } = useSla();
  const { filters } = query;

  return (
    <ServiceLevelMenu
      types={options.types}
      type={filters.device_type}
      group={filters.device_group}
      onSelect={(device_type, device_group) => setFilters({ ...filters, device_type, device_group })}
    />
  );
};
