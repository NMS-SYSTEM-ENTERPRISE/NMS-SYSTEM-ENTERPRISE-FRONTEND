'use client';

import { Button } from '@/components/ui/button';
import { getGroupIcon, groupLabel } from '@/utils/constants/service-level';
import { Icon } from '@iconify/react';
import clsx from 'clsx';
import { useState } from 'react';
import styles from './styles.module.css';

/**
 * Left menu of the SLO and SLA screens: the device types, and the groups of the selected one.
 * types: [{ name, devices, groups: [{ name, devices }] }]; onSelect(type, group), '' for all
 */
export const ServiceLevelMenu = ({ types, type, group, onSelect }) => {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <aside className={clsx(styles.sidebar, !isOpen && styles.sidebarCollapsed)}>
      <div className={styles.sidebarHeader}>
        <span className={clsx(styles.sidebarTitle, !isOpen && styles.hidden)}>Device Types</span>
        <Button
          variant="ghost"
          size="icon"
          className={styles.collapseBtn}
          onClick={() => setIsOpen(!isOpen)}
          title={isOpen ? 'Collapse' : 'Expand'}
        >
          <Icon icon={isOpen ? 'mdi:menu-open' : 'mdi:menu'} width={20} />
        </Button>
      </div>

      <nav className={styles.sidebarNav}>
        <button
          type="button"
          className={clsx(styles.treeRoot, !type && !group && styles.treeRootActive)}
          onClick={() => onSelect('', '')}
          title="All devices"
        >
          <span className={styles.itemIconWrapper}>
            <Icon icon="mdi:server-network" className={styles.rootIcon} width={18} />
          </span>
          <span className={styles.rootLabel}>All devices</span>
          <span className={styles.count}>{types.reduce((sum, { devices }) => sum + devices, 0)}</span>
        </button>

        {types.map(({ name, devices, groups }) => {
          const isCurrent = name === type;
          // The only group of a type is the type once more
          const shown = groups.filter((entry) => entry.devices < devices);
          return (
            <div key={name}>
              <button
                type="button"
                className={clsx(styles.treeRoot, isCurrent && styles.treeRootActive)}
                onClick={() => onSelect(isCurrent && !group ? '' : name, '')}
                title={name}
              >
                <span className={styles.itemIconWrapper}>
                  <Icon icon={getGroupIcon(name)} className={styles.rootIcon} width={18} />
                </span>
                <span className={styles.rootLabel}>{name}</span>
                <span className={styles.count}>{devices}</span>
              </button>

              {isCurrent && isOpen && shown.length > 0 && (
                <div className={styles.treeChildren}>
                  {shown.map((entry) => (
                    <button
                      type="button"
                      key={entry.name}
                      className={clsx(styles.navItem, entry.name === group && styles.navItemActive)}
                      onClick={() => onSelect(name, entry.name === group ? '' : entry.name)}
                    >
                      <span className={styles.treeBranch} />
                      <span className={styles.navText}>{groupLabel(entry.name)}</span>
                      <span className={styles.count}>{entry.devices}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};
