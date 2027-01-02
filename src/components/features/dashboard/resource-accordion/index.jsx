import { Activity, ChevronDown, HardDrive, Layers, Server } from 'lucide-react';
import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer } from 'recharts';
import styles from './styles.module.css';

// Helper for Severity Colors (Consistent with Dashboard)
const getSeverityColor = (value, inverse = false) => {
  const val = parseFloat(value);
  if (isNaN(val)) return '#94a3b8';
  
  if (inverse) {
     if (val <= 10) return '#ef4444'; // Red (Low space)
     if (val <= 20) return '#f97316'; // Orange
     return '#3b82f6'; // Blue (Good)
  }

  // Standard: High usage/errors = Bad
  if (val >= 80) return '#ef4444'; 
  if (val >= 60) return '#f97316';
  if (val >= 40) return '#eab308';
  return '#3b82f6'; 
};

// Accordion Item Component
const AccordionItem = ({ title, icon: Icon, color, isOpen, onToggle, children, badge, badgeColor, layout = 'split' }) => {
  return (
    <div className={styles.accordionItem} data-open={isOpen}>
      <div className={styles.accordionHeader} onClick={onToggle}>
        <div className={styles.headerLeft}>
          <div className={styles.iconWrapper} style={{ color: isOpen ? color : '#94a3b8' }}>
            <Icon size={20} />
          </div>
          <span className={styles.headerTitle}>{title}</span>
        </div>
        <div className={styles.headerRight}>
          {badge && (
            <span 
              className={styles.statBadge}
              style={{ 
                backgroundColor: isOpen ? (badgeColor || color) : 'var(--color-bg-tertiary)',
                color: isOpen ? '#fff' : 'var(--color-text-secondary)',
                border: isOpen ? 'none' : '1px solid var(--color-border)'
              }} 
            >
              {badge}
            </span>
          )}
          <ChevronDown size={18} className={styles.chevron} />
        </div>
      </div>
      {isOpen && (
        <div className={styles.accordionContent} data-layout={layout}>
          {children}
        </div>
      )}
    </div>
  );
};

// Unique List Component
const AVAILABILITY_COLORS = {
  'Up Devices': '#10b981',
  'Down Devices': '#ef4444',
  'Warning Devices': '#f59e0b',
  'Unknown Devices': '#64748b',
};

// asShare: values are counts; the progress bar and label show each count's share of the total
const ResourceMonitorList = ({ data, title, type = 'bar', unit = '', colorOverride, spread = false, asShare = false }) => {
  const gradientId = `grad-${title.replace(/\W+/g, '-')}`; // several lists are on one page
  const shareTotal = asShare ? data.reduce((sum, item) => sum + (parseFloat(item.value) || 0), 0) : 0;
  return (
    <div className={styles.column}>
      <div className={styles.columnHeader}>
        {type === 'pie' ? <PieChart size={12} /> : <Activity size={12} />} {title}
      </div>
      <div className={styles.monitorList} data-spread={spread}>
        {data.length === 0 && <div className={styles.emptyList}>No data in this period</div>}
        {data.map((item, idx) => {
           // Parse Value
           const rawValue = item.value || item.packets || '0';
           const numValue = parseFloat(String(rawValue).replace(/[^0-9.]/g, '')) || 0;
           const percent = asShare ? (shareTotal ? (numValue / shareTotal) * 100 : 0) : numValue;
           
           // Clamp for display to 100 max
           const chartValue = Math.min(Math.max(numValue, 0), 100);

           // Determine Color
           // Use Override if provided (e.g. solid Blue theme), otherwise severity
           let itemColor = colorOverride || (asShare ? AVAILABILITY_COLORS[item.monitor] : null) || getSeverityColor(numValue);
           
           // Special Logic for specific types
           if (title.includes("Error") && numValue > 0) itemColor = '#ef4444';
           if (title.includes("Free Disk")) itemColor = getSeverityColor(numValue, true); // Inverse logic

           // Data for Charts
           const sparklineData = (item.sparkline || []).map((v, i) => ({ i, value: v }));
           
           // Donut Data
           const pieData = [
             { name: 'Used', value: chartValue, color: itemColor },
             { name: 'Free', value: 100 - chartValue, color: 'rgba(255,255,255,0.08)' }
           ];

           return (
            <div key={idx} className={styles.monitorRow}>
              <div className={styles.monitorName} title={item.monitor || item.name}>
                <span className={styles.monitorNameText}>{item.monitor || item.name}</span>
                {item.interface && <span className={styles.monitorSubText}>{item.interface}</span>}
              </div>
              
              <div className={styles.vizContainer}>
                {type === 'pie' && (
                  /* Neat Ring Chart with Percentage */
                  <div className={styles.pieContainer}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            innerRadius={16}
                            outerRadius={22}
                            dataKey="value"
                            stroke="none"
                            startAngle={90}
                            endAngle={-270}
                            cornerRadius={3}
                          >
                             {pieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                             ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11px',
                          fontWeight: '700',
                          color: itemColor
                      }}>
                          {Math.round(numValue)}%
                      </div>
                  </div>
                )}

                {type === 'progress' && (
                  /* Sleek Progress Pill with Label */
                  <div style={{display: 'flex', alignItems: 'center', gap: '12px', width: '100%'}}>
                    <div className={styles.progressContainer}>
                      <div 
                        className={styles.progressBar} 
                        style={{ width: `${Math.min(percent, 100)}%`, backgroundColor: itemColor }}
                      />
                    </div>
                    <span style={{fontSize: '11px', fontWeight: '600', color: itemColor, minWidth: '35px'}}>
                      {Math.round(percent)}%
                    </span>
                  </div>
                )}

                {type === 'bar' && (
                   /* Clean Vertical 'Audio' Bars */
                   <div className={styles.chartSparkline}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={sparklineData} barGap={4} margin={{top:5, bottom:5}}>
                           <Bar dataKey="value" fill={itemColor} barSize={2} radius={[1, 1, 0, 0]}>
                              {sparklineData.map((e, i) => (
                                <Cell key={i} fill={itemColor} fillOpacity={e.value > 0 ? 0.9 : 0.2} />
                              ))}
                           </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                   </div>
                )}
                
                {type === 'area' && (
                   /* Smooth Line Wave (Neat) */
                   <div className={styles.chartSparkline}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={sparklineData} margin={{top:5, bottom:5}}>
                           <defs>
                              <linearGradient id={`${gradientId}-${idx}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={itemColor} stopOpacity={0.3}/>
                                <stop offset="95%" stopColor={itemColor} stopOpacity={0}/>
                              </linearGradient>
                           </defs>
                           <Area 
                              type="monotone" 
                              dataKey="value" 
                              stroke={itemColor} 
                              fill={`url(#${gradientId}-${idx})`} 
                              strokeWidth={2} 
                              dot={false}
                              activeDot={false}
                           />
                        </AreaChart>
                      </ResponsiveContainer>
                   </div>
                )}
                
                {type === 'line' && (
                   /* Sharp Activity Line */
                   <div className={styles.chartSparkline}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={sparklineData} margin={{top:5, bottom:5, left: 5, right: 5}}>
                           <Line 
                              type="monotone" 
                              dataKey="value" 
                              stroke={itemColor} 
                              strokeWidth={2} 
                              dot={false}
                              isAnimationActive={true}
                           />
                        </LineChart>
                      </ResponsiveContainer>
                   </div>
                )}
                
                {type === 'none' && (
                    /* Spacer for Text Only formatting */
                    <div style={{width: '100%'}}></div>
                )}
              </div>

              {type !== 'pie' && (
              <div className={styles.monitorValue} style={{ color: itemColor }}>
                {rawValue}{unit}
              </div>
              )}
            </div>
           );
        })}
      </div>
    </div>
  );
};


export const ResourceAccordion = ({ 
  diskUsageData, 
  lowDiskSpaceData,
  errorPacketsData,
  networkPacketsData,
  networkBytesData,
  deviceAvailabilityData,
  deviceDowntimeData,
  badges = {},
}) => {
  
  const [openSections, setOpenSections] = useState({
    storage: true,
    network: true,
    health: true
  });

  const toggle = (sec) => setOpenSections(prev => ({...prev, [sec]: !prev[sec]}));
  
  const storageAlerts = badges.storage_alerts ?? badges.storageAlerts ?? 0;
  const hasStorageData = diskUsageData.length > 0;
  const storageBadge = storageAlerts > 0 ? `${storageAlerts} Alerts` : hasStorageData ? 'Healthy' : 'No data';
  const networkLoad = badges.network_load || badges.networkLoad || '—';
  const healthStatus = badges.health_status || badges.healthStatus || '—';
  const healthBadgeColor =
    healthStatus === 'Critical'
      ? '#ef4444'
      : healthStatus === 'Warning'
        ? '#f59e0b'
        : healthStatus === 'Healthy'
          ? '#10b981'
          : '#64748b';

  return (
    <div className={styles.accordionContainer}>
      {/* 1. Storage Health & Capacity */}
      <AccordionItem
        title="Storage Health & Capacity"
        icon={HardDrive}
        color="#8b5cf6" // Purple Theme
        isOpen={openSections.storage}
        onToggle={() => toggle('storage')}
        badge={storageBadge}
        badgeColor={storageAlerts > 0 ? '#ef4444' : hasStorageData ? '#10b981' : '#64748b'}
        layout="full"
      >
         <ResourceMonitorList 
            title="Disk Used %"
            data={diskUsageData}
            type="pie" // Unique Donut Viz
            unit="" 
         />
         <ResourceMonitorList 
            title="Free Disk Space (Lowest First)"
            data={lowDiskSpaceData}
            type="progress" // Unique Progress Viz
            unit="%"
         />
      </AccordionItem>

      {/* 2. Network Traffic Analysis */}
      <AccordionItem
        title="Network Traffic Analysis"
        icon={Layers}
        color="#06b6d4" // Cyan Theme
        isOpen={openSections.network}
        onToggle={() => toggle('network')}
        badge={networkLoad}
        badgeColor="#3b82f6"
        layout="triple"
      >
         {/* Column 1: Packets */}
         <ResourceMonitorList 
            title="Packets Per Second"
            data={networkPacketsData}
            type="line" // Changed from 'none' to 'line'
            unit=""
            colorOverride="#10b981" 
         />
         
         {/* Column 2: Errors */}
         <ResourceMonitorList 
            title="Interface Errors"
            data={errorPacketsData}
            type="bar" 
            colorOverride="#ef4444"
        />
         
         {/* Column 3: Throughput */}
         <ResourceMonitorList 
              title="Network Throughput (Bytes/s)"
              data={networkBytesData}
              type="area" 
              colorOverride="#3b82f6" 
          />
      </AccordionItem>

      {/* 3. Infrastructure Health */}
      <AccordionItem
        title="Infrastructure Health"
        icon={Server} // Imported from lucide-react (need to check imports)
        color="#f59e0b" // Amber Theme
        isOpen={openSections.health}
        onToggle={() => toggle('health')}
        badge={healthStatus}
        badgeColor={healthBadgeColor}
        layout="full"
      >
        <ResourceMonitorList 
           title="Device Availability Status"
           data={deviceAvailabilityData || []}
           type="progress"
           asShare
           unit="" 
        />
        <ResourceMonitorList 
           title="Device Downtime Duration"
           data={deviceDowntimeData || []}
           type="area" // Area charts for trend
           unit=""
           colorOverride="#ef4444"
        />
      </AccordionItem>
     </div>
  );
};
