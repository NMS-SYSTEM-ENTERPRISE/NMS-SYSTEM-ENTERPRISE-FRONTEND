"use client";
import { Icon } from '@iconify/react';
import { getDeviceName } from '@/utils/flow/formatters';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import styles from './top-talkers.module.css';

/** Who sends most: `data` are the largest senders, `total` is all traffic in Mbit/s. */
export const TopTalkersWidget = ({ data, total }) => {
  return (
    <div className={styles.topTalkersWidget}>
      <div className={styles.widgetContent}>
        <div className={styles.chartSection}>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={85}
                outerRadius={120}
                paddingAngle={3}
                dataKey="mbps"
                nameKey="ip"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-bg-tertiary)',
                  borderColor: 'var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '11px',
                }}
                itemStyle={{ color: 'var(--color-text-primary)' }}
                formatter={(value, name, props) => [
                  `${props.payload.percent}% (${value} Mbps)`,
                  getDeviceName(props.payload.ip, props.payload.name) || props.payload.ip,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>

          <div className={styles.centerStats}>
            <div className={styles.totalValue}>{Math.round(total).toLocaleString()}</div>
            <div className={styles.totalLabel}>Mbps Total</div>
          </div>
        </div>

        <div className={styles.detailsSection}>
          <div className={styles.detailsHeader}>
            <span>Share of all traffic</span>
            <Icon icon="mdi:information-outline" width={14} />
          </div>
          
          <div className={styles.talkersList}>
            {data.map((talker, index) => (
                <div key={talker.ip} className={styles.talkerItem}>
                  <div className={styles.talkerInfo}>
                    <div className={styles.talkerRank}>#{index + 1}</div>
                    <div 
                      className={styles.talkerIndicator} 
                      style={{ backgroundColor: talker.color }}
                    />
                    <div className={styles.talkerDetails}>
                      <div className={styles.talkerIP}>{talker.ip}</div>
                      {getDeviceName(talker.ip, talker.name) && <div className={styles.talkerHost} title={talker.name}>{talker.name}</div>}
                    </div>
                  </div>
                  <div className={styles.talkerStats}>
                    <div className={styles.talkerValue}>{talker.mbps} Mbps</div>
                    <div className={styles.talkerPercentage}>{talker.percent}%</div>
                  </div>
                </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
