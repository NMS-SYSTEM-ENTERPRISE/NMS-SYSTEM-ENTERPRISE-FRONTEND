// Dates and times for every screen, written the way the user chose in My Account.
// Always the time zone of the NMS, also in a browser somewhere else.
const TIME_ZONE = 'Asia/Kolkata';
const ZONE_OFFSET = '+05:30';

let lastUser = null;
let choice = {};

/** The date and time format of the signed-in user */
const userChoice = () => {
  const user = typeof window === 'undefined' ? null : localStorage.getItem('userData');
  if (user !== lastUser) {
    lastUser = user;
    try {
      choice = JSON.parse(user) || {};
    } catch {
      choice = {};
    }
  }
  return { date: choice.date_format || 'MM/DD/YYYY', is12Hour: choice.time_format === '12-hour' };
};

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** { year, month, day, hour, minute, second } as text; null without a valid time */
const read = (time) => {
  if (time == null || time === '') return null;
  const isDay = typeof time === 'string' && /^\d{4}-\d\d-\d\d$/.test(time);
  const date = new Date(isDay ? `${time}T00:00:00${ZONE_OFFSET}` : time);
  if (Number.isNaN(date.getTime())) return null;
  return Object.fromEntries(parts.formatToParts(date).map(({ type, value }) => [type, value]));
};

const NO_TIME = '–';

const day = (p, format) => format.replace('YYYY', p.year).replace('MM', p.month).replace('DD', p.day);

const clock = ({ hour, minute, second }, seconds) => {
  const { is12Hour } = userChoice();
  const rest = `:${minute}${seconds ? `:${second}` : ''}`;
  return is12Hour ? `${hour % 12 || 12}${rest} ${hour < 12 ? 'AM' : 'PM'}` : `${hour}${rest}`;
};

/** How the user writes a date, such as 'DD/MM/YYYY' */
export const dayFormat = () => userChoice().date;

/** '24/12/2026' of a time or of a day like '2026-12-24' */
export const formatDay = (time) => {
  const p = read(time);
  return p ? day(p, dayFormat()) : NO_TIME;
};

/** '24/12', for charts */
export const formatShortDay = (time) => {
  const p = read(time);
  return p ? day(p, dayFormat().replace(/^YYYY-|\/YYYY$/, '')) : NO_TIME;
};

/** '17:05' or '5:05 PM' */
export const formatTime = (time, { seconds = false } = {}) => {
  const p = read(time);
  return p ? clock(p, seconds) : NO_TIME;
};

/** '24/12/2026, 17:05' */
export const formatDayTime = (time, options) =>
  read(time) ? `${formatDay(time)}, ${formatTime(time, options)}` : NO_TIME;

/** '24/12, 17:05', for charts */
export const formatShortDayTime = (time, options) =>
  read(time) ? `${formatShortDay(time)}, ${formatTime(time, options)}` : NO_TIME;

/** A time of the day that comes every day: '14:30' stays or becomes '2:30 PM' */
export const formatTimeOfDay = (text) => {
  const [hour, minute] = (text || '').split(':');
  return minute === undefined ? text || '' : clock({ hour: hour.padStart(2, '0'), minute });
};

/** An hour of the day, for lists: '14' stays or becomes '2 PM' */
export const formatHour = (hour) => (userChoice().is12Hour ? `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}` : hour);

const plural = (count, unit) => `${count} ${unit}${count === 1 ? '' : 's'}`;
const andRest = (count, unit) => (count ? ` ${plural(count, unit)}` : '');

/** How long ago, in its two largest units: '3 days 4 hours', '3 days' */
export const formatAge = (time) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(time)) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return plural(days, 'day') + andRest(hours, 'hour');
  if (hours) return plural(hours, 'hour') + andRest(minutes % 60, 'minute');
  return plural(minutes, 'minute');
};
