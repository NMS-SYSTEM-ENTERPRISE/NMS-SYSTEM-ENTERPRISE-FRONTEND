'use client';

import { useEffect, useMemo, useState } from 'react';
import { NoDataFound } from '@/components/ui/no-data-found';
import sharedStyles from '@/components/features/alarm-history/shared/styles.module.css';
import { useAlarmHistory } from '@/hooks/alarm-history';
import { getNetworkTopology } from '@/networking/network-monitoring/network-monitoring-apis';

const POSITIONS = [
  { nodeClass: 'nodePos20', x: '25%' },
  { nodeClass: 'nodePos47', x: '50%' },
  { nodeClass: 'nodePos72', x: '75%' },
];
// Two rows of three devices
const ROWS = [
  { rowClass: 'topologyLevel2', circleClass: 'nodeCirclePurple', lineEnd: '200' },
  { rowClass: 'topologyLevel3', circleClass: 'nodeCircleSmall', lineEnd: '350' },
];
const MAX_NEIGHBOURS = ROWS.length * POSITIONS.length;

const getNeighbours = ({ devices, connections }, ip) => {
  const device = devices.find((item) => item.ip === ip);
  if (!device) return [];
  const ids = new Set(
    connections
      .filter(({ source, target }) => source === device.id || target === device.id)
      .map(({ source, target }) => (source === device.id ? target : source))
  );
  return devices.filter(({ id }) => ids.has(id));
};

/** The device of the alert and the devices it is connected to */
export const AlarmHistoryTopology = () => {
  const { alert } = useAlarmHistory();
  const [topology, setTopology] = useState(null);
  const [isFailed, setIsFailed] = useState(false);

  useEffect(() => {
    let isOpen = true;
    getNetworkTopology()
      .then((data) => isOpen && setTopology(data))
      .catch((error) => {
        console.error('Failed to load the topology:', error);
        if (isOpen) setIsFailed(true);
      });
    return () => {
      isOpen = false;
    };
  }, []);

  const neighbours = useMemo(
    () => (topology ? getNeighbours(topology, alert.deviceIp) : []),
    [topology, alert.deviceIp]
  );

  const renderContent = () => {
    if (isFailed) {
      return <NoDataFound title="Topology Not Loaded" description="The connections of the device could not be loaded." />;
    }
    if (!topology) return null;
    if (neighbours.length === 0) {
      return <NoDataFound title="No Connections" description="No connection of this device is known." />;
    }
    return (
      <div className={sharedStyles.topologyCanvas}>
        <div className={sharedStyles.topologyRoot}>
          <div className={sharedStyles.nodeIcon}>
            <div className={sharedStyles.nodeCircle} title={alert.deviceName || alert.deviceIp}>
              <span className={sharedStyles.nodeLabel}>{alert.deviceIp}</span>
            </div>
          </div>
        </div>

        <svg className={sharedStyles.connectionSvg}>
          {neighbours.slice(0, MAX_NEIGHBOURS).map(({ id }, index) => (
            <line
              key={id}
              x1="50%"
              y1="80"
              x2={POSITIONS[index % POSITIONS.length].x}
              y2={ROWS[Math.floor(index / POSITIONS.length)].lineEnd}
              className={sharedStyles.topologyLine}
            />
          ))}
        </svg>

        {ROWS.map(({ rowClass, circleClass }, row) => (
          <div key={rowClass} className={sharedStyles[rowClass]}>
            {neighbours
              .slice(row * POSITIONS.length, (row + 1) * POSITIONS.length)
              .map((device, index) => (
                <div
                  key={device.id}
                  className={`${sharedStyles.nodeWrapper} ${sharedStyles[POSITIONS[index].nodeClass]}`}
                >
                  <div className={sharedStyles[circleClass]} title={`${device.name} (${device.ip})`}>
                    <span className={sharedStyles.nodeLabelSmall}>{device.ip}</span>
                  </div>
                </div>
              ))}
          </div>
        ))}

        {neighbours.length > MAX_NEIGHBOURS && (
          <div className={sharedStyles.topologyBottom}>
            <span className={sharedStyles.infoLabel}>
              {neighbours.length - MAX_NEIGHBOURS} more connected devices, see Topology Map
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={sharedStyles.centerPanel}>
      <div className={sharedStyles.topologyCard}>{renderContent()}</div>
    </div>
  );
};
