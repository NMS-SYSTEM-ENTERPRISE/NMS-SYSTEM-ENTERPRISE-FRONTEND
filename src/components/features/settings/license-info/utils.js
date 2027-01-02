import { formatDay, formatDayTime, formatTimesInText } from '@/utils/time';

/** Readable message from an API error (axios interceptor rejects with response.data). */
export const apiError = (err, fallback = 'Something went wrong') => {
  if (!err) return fallback;
  // A server error with a plain-text body (e.g. "Internal Server Error")
  if (typeof err === 'string') return `${fallback}: the server reported an error (see /var/log/nms/nms-api-error.log).`;
  if (err.code === 'ECONNABORTED') return `${fallback}: the server took too long to answer. Wait a minute and try again.`;
  const { detail } = err;
  if (typeof detail === 'string') return formatTimesInText(detail);
  if (Array.isArray(detail) && detail.length) {
    // FastAPI 422: [{ loc: ['body', 'email'], msg: '...' }]
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
        const msg = String(d.msg || '').replace(/^Value error, /, '');
        return field && field !== 'body' ? `${String(field).replace(/_/g, ' ')}: ${msg}` : msg;
      })
      .join('; ');
  }
  return err.message || fallback;
};

export const formatDate = formatDay;
export const formatDateTime = formatDayTime;

/** The last day of a license ends at 23:59 UTC, which is already the next day in India */
export const formatLicenseDay = (value) => formatDay(value?.slice(0, 10));

/** status → tone used by <StatusBadge> */
const STATUS_TONES = {
  APPROVED: 'success',
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'warning',
  REJECTED: 'danger',
  REVOKED: 'danger',
  EXPIRED: 'danger',
  INACTIVE: 'muted',
  DISCONNECTED: 'danger',
  ONLINE: 'success',
  IDLE: 'warning',
  OFFLINE: 'danger',
  NEVER: 'muted',
  TRIAL: 'warning',
  GRACE: 'warning',
  READ_ONLY: 'danger',
  TRIAL_ENDED: 'danger',
};
export const statusTone = (status) => STATUS_TONES[String(status || '').toUpperCase()] || 'muted';

export const titleCase = (s) => (s ? String(s).charAt(0) + String(s).slice(1).toLowerCase() : '');
