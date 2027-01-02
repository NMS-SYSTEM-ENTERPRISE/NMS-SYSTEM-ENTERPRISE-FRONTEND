import styles from '@/screens/network-monitoring/detail/styles.module.css';
import * as echarts from '@/lib/echarts';
import { useEffect, useRef, useState } from 'react';
import {
  FiAlertCircle,
  FiCheckCircle,
  FiSearch,
  FiServer,
  FiTrash2,
  FiXCircle,
} from 'react-icons/fi';
import { Tooltip } from 'react-tooltip';
import 'react-tooltip/dist/react-tooltip.css';
import { addPortCounts, formatPortLoad, formatPortSpeed, getPortStatus, getPortTypeName, PORT_STATUS_COLORS } from '@/utils/network-monitoring/port-format';

// The names come from the device: they must not be read as HTML
const { encodeHTML } = echarts.format;

const PORT_LED_CLASSES = { Up: styles.ledGreen, Down: styles.ledRed };

const NetworkInterface = ({ data }) => {
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [tooltipContent, setTooltipContent] = useState(null);
  const tooltipRef = useRef(null);

  // Initialize and update tooltips when component updates
  useEffect(() => {
    if (typeof window !== 'undefined') {
      // Ensure tooltips are properly initialized and updated
      const timer = setTimeout(() => {
        const tooltipElements = document.querySelectorAll(
          '[data-tooltip-id="port-info-tooltip"]'
        );
        if (tooltipElements.length > 0) {
          // Trigger tooltip update
          tooltipElements.forEach((el) => {
            el.dispatchEvent(new Event('mouseenter'));
          });
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [data, searchQuery, statusFilter]);

  const handleSearch = () => setSearchQuery(searchInput);
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch();
  };
  const clearSearch = () => {
    setSearchInput('');
    setSearchQuery('');
  };

  // Handle port hover to show rich tooltip
  const handlePortHover = (portData, port) => {
    const content = `
      <div style="min-width: 200px; font-size: 12px; line-height: 1.6;">
        <div style="font-weight: bold; margin-bottom: 8px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,0.15); padding-bottom: 6px; color: #fff;">
          Port Information
        </div>
        <div style="margin: 6px 0;">
          <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Port:</span>
          <span style="color: #fff; font-weight: 500;">${encodeHTML(portData.description || `Port ${port.id}`)}</span>
        </div>
        <div style="margin: 6px 0;">
          <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Status:</span>
          <span style="color: ${PORT_STATUS_COLORS[port.status]}; font-weight: 600;">${port.status.toUpperCase()}</span>
        </div>
        ${portData.ip_address
        ? `<div style="margin: 6px 0;">
          <span style="color: #9ca3af; min-width: 50px; display: inline-block;">IP:</span>
          <span style="color: #3b82f6;">${encodeHTML(portData.ip_address)}</span>
        </div>`
        : ''
      }
        ${portData.mac_address
        ? `<div style="margin: 6px 0;">
          <span style="color: #9ca3af; min-width: 50px; display: inline-block;">MAC:</span>
          <span style="color: #fff; font-size: 11px; font-family: monospace;">${encodeHTML(portData.mac_address)}</span>
        </div>`
        : ''
      }
        ${portData.port_type
        ? `<div style="margin: 6px 0;">
          <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Type:</span>
          <span style="color: #fff;">${encodeHTML(getPortTypeName(portData.port_type))}</span>
        </div>`
        : ''
      }
        ${formatPortSpeed(portData)
        ? `<div style="margin: 6px 0;">
          <span style="color: #9ca3af; min-width: 50px; display: inline-block;">Speed:</span>
          <span style="color: #fff;">${formatPortSpeed(portData)}</span>
        </div>`
        : ''
      }
        <div style="margin: 6px 0; border-top: 1px solid rgba(255,255,255,0.15); padding-top: 6px;">
          <div style="margin: 4px 0;">
            <span style="color: #9ca3af; min-width: 50px; display: inline-block;">IN:</span>
            <span style="color: #3b82f6; font-weight: 500;">${formatPortLoad(portData.in_rate, portData.in_percent)}</span>
          </div>
          <div style="margin: 4px 0;">
            <span style="color: #9ca3af; min-width: 50px; display: inline-block;">OUT:</span>
            <span style="color: #22c55e; font-weight: 500;">${formatPortLoad(portData.out_rate, portData.out_percent)}</span>
          </div>
        </div>
      </div>
    `;
    setTooltipContent(content);
  };

  const handlePortLeave = () => {
    setTooltipContent(null);
  };

  const interfaces = data?.frontend_data?.interfaces || [];

  const filteredData = interfaces.filter((item) => {
    const matchesSearch =
      (item.description || '')
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      (item.ip_address || '').includes(searchQuery);
    const matchesStatus = statusFilter === 'All' || statusFilter === getPortStatus(item.oper_status);
    return matchesSearch && matchesStatus;
  });

  // Generate visual rack ports for ALL available interfaces
  const visualPorts = interfaces.map((iface, i) => {
    const status = getPortStatus(iface.oper_status);
    const matchesSearch =
      (iface.description || '')
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      (iface.ip_address || '').includes(searchQuery);
    const matchesStatus = statusFilter === 'All' || statusFilter === status;
    return {
      id: iface.index || i,
      status,
      isVisible: matchesSearch && matchesStatus,
      data: iface, // Include full interface data for tooltip
    };
  });

  const chunkedPorts = [];
  for (let i = 0; i < visualPorts.length; i += 24) {
    chunkedPorts.push(visualPorts.slice(i, i + 24));
  }

  const renderEmptyBadge = (label = 'Unassigned') => (
    <span
      style={{
        background: 'rgba(255, 255, 255, 0.04)',
        color: '#6b7280',
        padding: '4px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontWeight: '500',
        letterSpacing: '0.5px',
      }}
    >
      {label}
    </span>
  );

  return (
    <div className={styles.interfaceContainer}>
      <div
        id="rack-view-export"
        className={styles.rackViewContainer}
        style={{ alignItems: 'stretch' }}
      >
        <div
          className={styles.rackEars}
          style={{ height: 'auto', minHeight: '100px' }}
        >
          <div
            className={styles.rackEarHole}
            style={{ marginTop: '8px' }}
          ></div>
          <div
            className={styles.rackEarHole}
            style={{ marginBottom: '8px' }}
          ></div>
        </div>
        <div
          className={styles.rackPanel}
          style={{
            flexDirection: 'column',
            height: 'auto',
            padding: '24px',
            gap: '16px',
          }}
        >
          {chunkedPorts.map((rowPorts, rowIdx) => (
            <div
              key={rowIdx}
              className={styles.portsRow}
              style={{ width: '100%', justifyContent: 'space-between' }}
            >
              {rowPorts.map((port) => {
                const portData = port.data || {};

                return (
                  <div
                    key={port.id}
                    className={styles.portWrapper}
                    style={{
                      opacity: port.isVisible ? 1 : 0.15,
                      transition: 'opacity 0.3s ease',
                      cursor: 'pointer',
                      position: 'relative',
                    }}
                    data-tooltip-id="port-info-tooltip"
                    data-tooltip-place="top"
                    onMouseEnter={() => handlePortHover(portData, port)}
                    onMouseLeave={handlePortLeave}
                    title={`${portData.description || `Port ${port.id}`} - ${port.status.toUpperCase()}`}
                  >
                    <div
                      className={`${styles.portLed} ${PORT_LED_CLASSES[port.status] || ''}`}
                      style={port.status === 'Unknown' ? { backgroundColor: PORT_STATUS_COLORS.Unknown } : undefined}
                    ></div>
                    <div className={styles.portIcon}>
                      <div className={styles.portSocket}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          <div
            className={styles.deviceLabelBox}
            style={{ alignSelf: 'flex-end', marginTop: '8px' }}
          >
            {data?.device_ip || 'Device IP'}
          </div>
        </div>
        <div
          className={styles.rackEars}
          style={{ height: 'auto', minHeight: '100px' }}
        >
          <div
            className={styles.rackEarHole}
            style={{ marginTop: '8px' }}
          ></div>
          <div
            className={styles.rackEarHole}
            style={{ marginBottom: '8px' }}
          ></div>
        </div>
      </div>

      {/* Interface Table Section */}
      <div className={styles.tableSection}>
        <div
          className={styles.tableControls}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            borderBottom: '1px solid var(--color-border-light)',
            paddingBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', gap: '24px' }}>
            <button
              className={`${styles.tabButton} ${statusFilter === 'All' ? styles.tabButtonActive : ''}`}
              onClick={() => setStatusFilter('All')}
            >
              All
            </button>
            <button
              className={`${styles.tabButton} ${statusFilter === 'Up' ? styles.tabButtonActive : ''}`}
              onClick={() => setStatusFilter('Up')}
            >
              Up
            </button>
            <button
              className={`${styles.tabButton} ${statusFilter === 'Down' ? styles.tabButtonActive : ''}`}
              onClick={() => setStatusFilter('Down')}
            >
              Down
            </button>
            {(statusFilter === 'Unknown' || visualPorts.some((port) => port.status === 'Unknown')) && (
              <button
                className={`${styles.tabButton} ${statusFilter === 'Unknown' ? styles.tabButtonActive : ''}`}
                onClick={() => setStatusFilter('Unknown')}
              >
                Unknown
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {searchQuery && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(34, 197, 94, 0.1)',
                  color: '#22c55e',
                  padding: '4px 12px',
                  borderRadius: '16px',
                  fontSize: '12px',
                }}
              >
                Search: {searchQuery}
                <FiXCircle
                  onClick={clearSearch}
                  style={{ cursor: 'pointer' }}
                />
              </div>
            )}

            <div className={styles.searchWrapper}>
              <input
                type="text"
                placeholder="Search..."
                className={styles.searchInput}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              {searchInput && (
                <FiXCircle
                  onClick={() => setSearchInput('')}
                  style={{
                    cursor: 'pointer',
                    color: '#9ca3af',
                    marginRight: '8px',
                  }}
                />
              )}
              <div
                onClick={handleSearch}
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  borderLeft: '1px solid #374151',
                  paddingLeft: '8px',
                }}
              >
                <FiSearch className={styles.searchIcon} style={{ margin: 0 }} />
              </div>
            </div>
          </div>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.interfaceTable}>
            <thead>
              <tr>
                <th>Interface</th>
                <th>Status</th>
                {filteredData.some((r) => r.in_octets) && <th>Traffic In</th>}
                {filteredData.some((r) => r.out_octets) && <th>Traffic Out</th>}
                {filteredData.some((r) => r.port_type) && <th>Port Type</th>}
                {filteredData.some((r) => formatPortSpeed(r)) && <th>Speed</th>}
                {filteredData.some((r) => addPortCounts(r.in_errors, r.out_errors) != null) && <th>Errors</th>}
                {filteredData.some((r) => addPortCounts(r.in_discards, r.out_discards) != null) && <th>Discarded</th>}
                {filteredData.some((r) => r.mac_address) && <th>MAC Address</th>}
                {filteredData.some((r) => r.ip_address) && <th>IP Address</th>}
                {filteredData.some((r) => r.assigned_vlan) && <th>VLAN</th>}
              </tr>
            </thead>
            <tbody>
              {filteredData.map((row, idx) => {
                const status = getPortStatus(row.oper_status);
                const errors = addPortCounts(row.in_errors, row.out_errors);
                const discards = addPortCounts(row.in_discards, row.out_discards);
                return (
                  <tr key={row.index || idx}>
                    <td className={styles.textBlue}>
                      {row.description || `Port ${row.index || idx + 1}`}
                    </td>
                    <td>
                      <div className={styles.statusCell}>
                        {status === 'Up' && <FiCheckCircle className={styles.iconGreen} />}
                        {status === 'Down' && <FiXCircle className={styles.iconRed} />}
                        {status === 'Unknown' && <FiAlertCircle color={PORT_STATUS_COLORS.Unknown} />}
                        <span style={{ color: PORT_STATUS_COLORS[status] }}>{status}</span>
                      </div>
                    </td>
                    {filteredData.some((r) => r.in_octets) && (
                      <td className={styles.textWhite} style={{ fontSize: '12px' }}>
                        {row.in_octets || '—'}
                      </td>
                    )}
                    {filteredData.some((r) => r.out_octets) && (
                      <td className={styles.textWhite} style={{ fontSize: '12px' }}>
                        {row.out_octets || '—'}
                      </td>
                    )}
                    {filteredData.some((r) => r.port_type) && (
                      <td className={styles.textWhite}>
                        {getPortTypeName(row.port_type) || '—'}
                      </td>
                    )}
                    {filteredData.some((r) => formatPortSpeed(r)) && (
                      <td className={styles.textWhite}>{formatPortSpeed(row) || '—'}</td>
                    )}
                    {filteredData.some((r) => addPortCounts(r.in_errors, r.out_errors) != null) && (
                      <td className={styles.textWhite}>{errors ?? '—'}</td>
                    )}
                    {filteredData.some((r) => addPortCounts(r.in_discards, r.out_discards) != null) && (
                      <td className={styles.textWhite}>{discards ?? '—'}</td>
                    )}
                    {filteredData.some((r) => r.mac_address) && (
                      <td className={styles.textWhite} style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                        {row.mac_address || '—'}
                      </td>
                    )}
                    {filteredData.some((r) => r.ip_address) && (
                      <td className={styles.textBlue}>{row.ip_address || '—'}</td>
                    )}
                    {filteredData.some((r) => r.assigned_vlan) && (
                      <td className={styles.textWhite}>{row.assigned_vlan || '—'}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <Tooltip
        id="port-info-tooltip"
        ref={tooltipRef}
        className={styles.tooltip}
        variant="dark"
        place="top"
        clickable={false}
        positionStrategy="fixed"
        opacity={1}
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.95)',
          borderRadius: '8px',
          padding: '12px 16px',
          fontSize: '12px',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          boxShadow: '0 10px 32px rgba(0, 0, 0, 0.5)',
          zIndex: 10000,
          maxWidth: '320px',
          whiteSpace: 'normal',
          wordWrap: 'break-word',
          lineHeight: '1.6',
          fontFamily: 'inherit',
        }}
        offset={8}
        noArrow={false}
        delayShow={0}
        render={({ content, activeAnchor }) => {
          if (tooltipContent && activeAnchor) {
            return <div dangerouslySetInnerHTML={{ __html: tooltipContent }} />;
          }
          return null;
        }}
      />
    </div>
  );
};

export default NetworkInterface;
