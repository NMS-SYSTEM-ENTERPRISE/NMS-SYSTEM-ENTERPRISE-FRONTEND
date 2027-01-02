import styles from './styles.module.css';

const CIRCUMFERENCE = 2 * Math.PI * 45;

/** alerts: [{ label, count, color }]. The ring is the share of all of them. */
const AlertCountWidget = ({ alerts }) => {
  const total = alerts.reduce((sum, { count }) => sum + count, 0);

  return (
    <div className={styles.alertCountWidget}>
      <h3 className={styles.title}>Alert Count</h3>
      <div className={styles.gaugesContainer}>
        {alerts.map((alert) => (
          <div key={alert.label} className={styles.gaugeItem}>
            <svg className={styles.gauge} viewBox="0 0 120 120">
              {/* Background circle */}
              <circle
                cx="60"
                cy="60"
                r="45"
                fill="none"
                stroke="#3a3a3a"
                strokeWidth="12"
              />
              {/* Progress arc */}
              {alert.count > 0 && (
                <circle
                  cx="60"
                  cy="60"
                  r="45"
                  fill="none"
                  stroke={alert.color}
                  strokeWidth="12"
                  strokeDasharray={`${(alert.count / total) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
                  transform="rotate(-90 60 60)"
                  className={styles.progressArc}
                />
              )}
              {/* Count text */}
              <text
                x="60"
                y="68"
                textAnchor="middle"
                fill={alert.color}
                fontSize={alert.count > 999 ? 22 : 32}
                fontWeight="bold"
              >
                {alert.count}
              </text>
            </svg>
            <span className={styles.label}>{alert.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AlertCountWidget;
