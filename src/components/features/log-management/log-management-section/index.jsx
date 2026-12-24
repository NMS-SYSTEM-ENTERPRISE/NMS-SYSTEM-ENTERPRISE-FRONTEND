'use client';

import sharedStyles from '@/components/features/log-management/shared/styles.module.css';
import { useLogManagement } from '@/hooks/log-management';
import { Icon } from '@iconify/react';
import clsx from 'clsx';

/** A part of the dashboard that opens and closes. */
export const LogManagementSection = ({ id, title, icon, headerClass, children }) => {
  const { expandedSections, toggleSection } = useLogManagement();
  const isOpen = expandedSections.has(id);

  return (
    <div className={sharedStyles.accordionGroup}>
      <div className={sharedStyles.accordionHeaderWrap}>
        <button
          type="button"
          className={clsx(sharedStyles.accordionHeader, sharedStyles.accordionHeaderBtn)}
          onClick={() => toggleSection(id)}
          aria-expanded={isOpen}
        >
          <div className={clsx(sharedStyles.headerNode, headerClass)}>
            <Icon icon={icon} width={16} height={16} />
          </div>
          <div className={sharedStyles.headerInfo}>
            <h3 className={sharedStyles.sectionTitle}>{title}</h3>
          </div>
          <Icon
            icon="lucide:chevron-down"
            className={clsx(sharedStyles.accordionChevron, isOpen && sharedStyles.accordionChevronExpanded)}
            width={18}
          />
        </button>
      </div>
      {isOpen && <div className={sharedStyles.accordionContent}>{children}</div>}
    </div>
  );
};
