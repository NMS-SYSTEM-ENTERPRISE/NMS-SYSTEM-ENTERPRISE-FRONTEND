'use client';

import { ServiceLevelMenu } from '@/components/features/service-level/side-menu';
import { useSlo } from '@/hooks/slo';

/** A device type filters the list, and inside it a group. */
export const SloSidebar = () => {
  const { types, filters, setFilters } = useSlo();

  return (
    <ServiceLevelMenu
      types={types}
      type={filters.deviceType}
      group={filters.deviceGroup}
      onSelect={(deviceType, deviceGroup) => setFilters({ ...filters, deviceType, deviceGroup })}
    />
  );
};
