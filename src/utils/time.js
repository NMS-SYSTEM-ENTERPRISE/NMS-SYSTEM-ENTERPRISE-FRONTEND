// Dates and times for every screen, written the way the user chose in My Account.
// Always the time zone of the NMS, also in a browser somewhere else.
const TIME_ZONE = 'Asia/Kolkata';
const ZONE_OFFSET = '+05:30';

let storedUser = null;
let userSettings = {};

/** The date and time format of the signed-in user */
const getUserFormat = () => {
  const user = typeof window === 'undefined' ? null : localStorage.getItem('userData');
  if (user !== storedUser) {
    storedUser = user;
    try {
      userSettings = JSON.parse(user) || {};
    } catch {
      userSettings = {};
    }
  }
  return { date: userSettings.date_format || 'MM/DD/YYYY', is12Hour: userSettings.time_format === '12-hour' };
};

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** The moment of a time in any form the API sends; null without a valid time */
const toDate = (time) => {
  if (time == null || time === '') return null;
  // A text without a time zone is in the time zone of the NMS, not of the browser
  const [, dayText, clockText = '00:00:00'] =
    (typeof time === 'string' && time.match(/^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?))?$/)) || [];
  const date = new Date(dayText ? `${dayText}T${clockText}${ZONE_OFFSET}` : time);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** { year, month, day, hour, minute, second } as text; null without a valid time */
const getTimeParts = (time) => {
  const date = toDate(time);
  return date && Object.fromEntries(partsFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
};

const NO_TIME = '–';

const formatDateParts = ({ year, month, day }, format) =>
  format.replace('YYYY', year).replace('MM', month).replace('DD', day);

const formatClock = ({ hour, minute, second }, seconds) => {
  const { is12Hour } = getUserFormat();
  const rest = `:${minute}${seconds ? `:${second}` : ''}`;
  return is12Hour ? `${hour % 12 || 12}${rest} ${hour < 12 ? 'AM' : 'PM'}` : `${hour}${rest}`;
};

/** How the user writes a date, such as 'DD/MM/YYYY' */
export const getDayFormat = () => getUserFormat().date;

/** '24/12/2026' of a time or of a day like '2026-12-24' */
export const formatDay = (time) => {
  const parts = getTimeParts(time);
  return parts ? formatDateParts(parts, getDayFormat()) : NO_TIME;
};

/** The day of a time as '2026-12-24', for date boxes */
export const dayKey = (time) => {
  const parts = getTimeParts(time);
  return parts ? formatDateParts(parts, 'YYYY-MM-DD') : '';
};

/** The first and the last moment of a day like '2026-12-24', or its moment at '14:30', to send to the API */
export const dayStart = (key, time = '00:00') => new Date(`${key}T${time}:00${ZONE_OFFSET}`).toISOString();
export const dayEnd = (key, time = '23:59') =>
  new Date(`${key}T${time}:${time === '23:59' ? '59.999' : '00'}${ZONE_OFFSET}`).toISOString();

/** '24/12', for charts */
export const formatShortDay = (time) => {
  const parts = getTimeParts(time);
  return parts ? formatDateParts(parts, getDayFormat().replace(/^YYYY-|\/YYYY$/, '')) : NO_TIME;
};

/** '17:05' or '5:05 PM' */
export const formatTime = (time, { seconds = false } = {}) => {
  const parts = getTimeParts(time);
  return parts ? formatClock(parts, seconds) : NO_TIME;
};

/** '24/12/2026, 17:05' */
export const formatDayTime = (time, options) =>
  getTimeParts(time) ? `${formatDay(time)}, ${formatTime(time, options)}` : NO_TIME;

/** '24/12, 17:05', for charts */
export const formatShortDayTime = (time, options) =>
  getTimeParts(time) ? `${formatShortDay(time)}, ${formatTime(time, options)}` : NO_TIME;

/** A time of the day that comes every day: '14:30' stays or becomes '2:30 PM' */
export const formatTimeOfDay = (text) => {
  const [hour, minute] = (text || '').split(':');
  return minute === undefined ? text || '' : formatClock({ hour: hour.padStart(2, '0'), minute });
};

/** A sentence of the server: its '2026-12-24 17:05:00 IST' and '2026-12-24' become the format of the user */
export const formatTimesInText = (text) =>
  text?.replace(/\b(\d{4}-\d\d-\d\d)(?: (\d\d:\d\d:\d\d) IST)?\b/g, (match, date, time) => {
    if (!getTimeParts(date)) return match; // a number that only looks like a date
    return time ? formatDayTime(`${date}T${time}${ZONE_OFFSET}`, { seconds: true }) : formatDay(date);
  });

/** An hour of the day, for lists: '14' stays or becomes '2 PM' */
export const formatHour = (hour) => (getUserFormat().is12Hour ? `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}` : hour);

const formatCount = (count, unit) => `${count} ${unit}${count === 1 ? '' : 's'}`;
const formatRemainder = (count, unit) => (count ? ` ${formatCount(count, unit)}` : '');

/** How long ago, in its two largest units: '3 days 4 hours', '3 days' */
export const formatAge = (time) => {
  const date = toDate(time);
  if (!date) return NO_TIME;
  const minutes = Math.max(0, Math.floor((Date.now() - date) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return formatCount(days, 'day') + formatRemainder(hours, 'hour');
  if (hours) return formatCount(hours, 'hour') + formatRemainder(minutes % 60, 'minute');
  return formatCount(minutes, 'minute');
};
