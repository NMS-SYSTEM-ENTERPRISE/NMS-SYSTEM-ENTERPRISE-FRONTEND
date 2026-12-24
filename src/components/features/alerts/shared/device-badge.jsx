import sharedStyles from './styles.module.css';
import { DEFAULT_DEVICE_STYLE, DEVICE_CATEGORY_STYLES } from '@/utils/constants/alerts';
import { Icon } from '@iconify/react';

/** Device name and address, with the icon of its category. */
export const DeviceBadge = ({ name, ip, category }) => {
  const { icon, color } = DEVICE_CATEGORY_STYLES[category] || DEFAULT_DEVICE_STYLE;
  const hasName = name && name !== ip;
  return (
    <div className={sharedStyles.rowIdentityPill} title={category}>
      <div className={sharedStyles.identityInitialsRow}
        style={{ color, background: `${color}1a`, borderColor: `${color}33` }}>
        <Icon icon={icon} width={16} />
      </div>
      <div className={sharedStyles.identityText}>
        <span className={sharedStyles.identityNameRow}>{hasName ? name : ip}</span>
        {hasName && <span className={sharedStyles.identityIp}>{ip}</span>}
      </div>
    </div>
  );
};
