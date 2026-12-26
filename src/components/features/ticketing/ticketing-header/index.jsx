'use client';

import sharedStyles from '@/components/features/ticketing/shared/styles.module.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTicketing } from '@/hooks/ticketing';
import { usePermissions } from '@/hooks/usePermissions';
import { TICKETING_SIDEBAR_ITEMS } from '@/utils/constants/ticketing';
import { Icon } from '@iconify/react';
import clsx from 'clsx';

export const TicketingHeader = () => {
  const {
    activeCategory,
    searchQuery,
    setSearchQuery,
    handleOpenSidebar,
    setActiveCategory,
    filters,
    setShowFilterSidebar,
    summary,
  } = useTicketing();
  const { can } = usePermissions();

  const activeItem = TICKETING_SIDEBAR_ITEMS.find(
    (i) => i.id === activeCategory
  );

  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <header className={sharedStyles.header}>
      <div className={sharedStyles.headerLeft}>
        <div className={sharedStyles.headerIcon}>
          <Icon icon={activeItem?.icon || 'mdi:ticket'} width={20} />
        </div>
        <h1 className={sharedStyles.headerTitle}>
          {activeItem?.id === 'dashboard' ? 'Support Desk' : (activeItem?.label || 'Tickets')}
        </h1>
      </div>

      <div className={sharedStyles.headerRight}>
        <div className={sharedStyles.headerToolbar}>
          <Input
            type="text"
            placeholder="Search tickets..."
            containerClassName={sharedStyles.searchBox}
            className={sharedStyles.searchField}
            icon={<Icon icon="mdi:magnify" width={16} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <div className={sharedStyles.viewToggleGroup}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={clsx(
                sharedStyles.actionBtn,
                activeCategory === 'dashboard' && sharedStyles.activeActionBtn
              )}
              onClick={() => setActiveCategory('dashboard')}
              title="Dashboard View"
            >
              <Icon icon="mdi:view-dashboard-outline" width={18} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={clsx(
                sharedStyles.actionBtn,
                activeCategory !== 'dashboard' && sharedStyles.activeActionBtn
              )}
              onClick={() => activeCategory === 'dashboard' && setActiveCategory('all')}
              title="List View"
            >
              <Icon icon="mdi:format-list-bulleted" width={18} />
            </Button>
          </div>

          <div className={sharedStyles.headerActions}>
            {can('tickets', 'write') && (
              <Button
                type="button"
                variant="cyan"
                size="md"
                className={sharedStyles.createBtn}
                onClick={() => handleOpenSidebar('create')}
              >
                <Icon icon="mdi:plus" width={16} />
                <span>New Ticket</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="md"
              className={sharedStyles.actionBtn}
              onClick={() => setShowFilterSidebar(true)}
              title="Filters"
            >
              <Icon icon="mdi:filter-variant" width={20} />
              {hasFilters && <span className={clsx(sharedStyles.notificationDot, sharedStyles.filterDot)} />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="md"
              className={sharedStyles.actionBtn}
              onClick={() => handleOpenSidebar('open-tickets')}
              title="Open tickets"
            >
              <Icon icon="mdi:bell-outline" width={20} />
              {summary?.open_tickets > 0 && <span className={sharedStyles.notificationDot} />}
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
};
