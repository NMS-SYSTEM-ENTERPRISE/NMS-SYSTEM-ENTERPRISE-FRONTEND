'use client';

/**
 * NCM · Routing — how NCM reaches each device over SSH.
 *   Devices:        access mode per device (Direct / Jump host / Auto) + route policy
 *   Route policies: ordered jump host chains with timeouts
 *   Jump hosts:     bastion servers NCM logs in to first
 * Nothing on this page changes a network device; it only decides the SSH path.
 */

import { Button } from '@/components/ui/button';
import {
  listJumpHostsApi,
  listRoutePoliciesApi,
} from '@/networking/ncm/ncm-apis';
import { Icon } from '@iconify/react';
import { useCallback, useMemo, useState } from 'react';
import {
  AdminOnly,
  NcmPage,
  PageTabs,
  useConfirm,
  useLoader,
  useUrlParams,
} from '@/screens/ncm/shared/components';
import { errorMessage } from '@/screens/ncm/shared/ncm-utils';
import styles from '@/screens/ncm/shared/ncm.module.css';
import { DevicesTab } from './devices-tab';
import { PoliciesTab } from './policies-tab';
import { JumpHostsTab } from './jump-hosts-tab';

const TABS = [
  {
    key: 'devices',
    label: 'Devices',
    icon: 'lucide:server',
    hint: 'Which path NCM uses for each device',
  },
  {
    key: 'policies',
    label: 'Route Policies',
    icon: 'lucide:git-branch',
    hint: 'Ordered jump host chains',
  },
  {
    key: 'jump-hosts',
    label: 'Jump Hosts',
    icon: 'lucide:server-cog',
    hint: 'Bastion servers NCM logs in to first',
  },
];

/* ═════════════════════════════ Page ═════════════════════════════ */

/** Data of another tab that this tab needs and that could not be loaded. */
const LoadNotice = ({ what, state }) => (
  <div className={styles.notice}>
    Could not load the {what}: {errorMessage(state.error)}{' '}
    <button type="button" className={styles.linkButton} onClick={() => state.reload()}>
      Retry
    </button>
  </div>
);

const Routing = () => {
  const [params, setParams] = useUrlParams();
  const tab = TABS.some((t) => t.key === params.tab) ? params.tab : 'devices';
  const [ask, confirmDialog] = useConfirm();
  const [footer, setFooter] = useState({});
  const [createIn, setCreateIn] = useState(null); // the tab whose empty form has to open
  const clearCreate = useCallback(() => setCreateIn(null), []);
  const policiesState = useLoader(() => listRoutePoliciesApi({ page_size: 500 }), []);
  const jumpHostsState = useLoader(() => listJumpHostsApi({ page_size: 500 }), []);
  const policies = useMemo(() => policiesState.data?.items || [], [policiesState.data]);
  const jumpHosts = useMemo(() => jumpHostsState.data?.items || [], [jumpHostsState.data]);

  const openTab = (key, extra = {}) =>
    setParams({ tab: key === 'devices' ? null : key, policy: null, ...extra }, { push: true });
  const tabs = TABS.map((t) => ({
    ...t,
    count: t.key === 'policies' ? (policiesState.data ? policies.length : null) : t.key === 'jump-hosts' ? (jumpHostsState.data ? jumpHosts.length : null) : null,
  }));

  const newButton =
    tab === 'policies' ? (
      <AdminOnly>
        <Button variant="primary" size="sm" onClick={() => setCreateIn('policies')}>
          <Icon icon="lucide:plus" width={14} /> New route policy
        </Button>
      </AdminOnly>
    ) : tab === 'jump-hosts' ? (
      <AdminOnly>
        <Button variant="primary" size="sm" onClick={() => setCreateIn('jump-hosts')}>
          <Icon icon="lucide:plus" width={14} /> New jump host
        </Button>
      </AdminOnly>
    ) : null;

  return (
    <NcmPage
      title="Routing"
      adminNote="Only administrators can change routes, route policies and jump hosts."
      icon="lucide:route"
      description="How NCM reaches each device over SSH: directly or through a jump host."
      actions={newButton}
      tabs={<PageTabs tabs={tabs} value={tab} onChange={openTab} />}
      footer={footer}
    >
      {tab === 'devices' && policiesState.error && (
        <LoadNotice what="route policies" state={policiesState} />
      )}
      {tab === 'policies' && jumpHostsState.error && (
        <LoadNotice what="jump hosts" state={jumpHostsState} />
      )}
      {tab === 'devices' && <DevicesTab policies={policies} hasPolicies={Boolean(policiesState.data)} ask={ask} setFooter={setFooter} initialPolicy={params.policy} />}
      {tab === 'policies' && (
        <PoliciesTab
          policiesState={policiesState}
          jumpHosts={jumpHosts}
          hasJumpHosts={Boolean(jumpHostsState.data)}
          ask={ask}
          setFooter={setFooter}
          isCreating={createIn === 'policies'}
          onCreateOpened={clearCreate}
          openDevices={(id) => openTab('devices', { policy: id })}
        />
      )}
      {tab === 'jump-hosts' && (
        <JumpHostsTab
          jumpHostsState={jumpHostsState}
          ask={ask}
          setFooter={setFooter}
          isCreating={createIn === 'jump-hosts'}
          onCreateOpened={clearCreate}
          onChanged={() => policiesState.reload(true)}
        />
      )}
      {confirmDialog}
    </NcmPage>
  );
};

export default Routing;
