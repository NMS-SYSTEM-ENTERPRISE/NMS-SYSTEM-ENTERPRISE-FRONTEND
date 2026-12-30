import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
import clsx from 'clsx';
import { useState } from 'react';
import styles from '../shared-settings-styles.module.css';
import {
  findDevicesBehind,
  formatDevice,
  formatTypes,
  getStatusBadge,
} from './dependencies';
import localStyles from './styles.module.css';

const PAGE_SIZE = 10;
const COLUMNS = [
  { key: 'name', label: 'Device' },
  { key: 'device_type', label: 'Type', width: '120px' },
  { key: 'parent', label: 'Depends on' },
  { key: 'status', label: 'Status', width: '110px' },
];

/** Window with the devices that are cut off when this one is down */
export const DevicesBehind = ({ device, devices, getParentName, onClose }) => {
  const [page, setPage] = useState(1);
  const behind = findDevicesBehind(devices, device.id);

  const renderCell = (item, { key }) => {
    switch (key) {
      case 'name':
        return formatDevice(item);
      case 'device_type':
        return item.device_type || '-';
      case 'parent':
        return getParentName(item);
      default: {
        const { variant, label } = getStatusBadge(item.status);
        return <Badge variant={variant}>{label}</Badge>;
      }
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Cut off when ${device.name} is down`}
      className={localStyles.behind}
    >
      <p className={`${styles.pageDescription} ${localStyles.summary}`}>
        {behind.length} {behind.length === 1 ? 'device' : 'devices'}.{' '}
        {formatTypes(behind)}
      </p>
      <Table
        className={clsx(styles.wideTable, localStyles.behindTable)}
        columns={COLUMNS}
        data={behind.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        keyExtractor={({ id }) => id}
        renderCell={renderCell}
      />
      <Pagination
        currentPage={page}
        totalItems={behind.length}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
      />
    </Modal>
  );
};
