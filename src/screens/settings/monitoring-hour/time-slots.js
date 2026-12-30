import { formatTime } from '@/utils/time';

export const MAX_SLOTS = 20;
const END_OF_DAY = '23:59';

/** 0 = Sunday, as on the server; the week is shown from Monday */
export const DAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

export const NEW_SLOT = { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' };

/** 'Mon – Fri', 'Mon, Wed' or 'Every day' */
const formatDays = (days) => {
  if (days.length === DAYS.length) return 'Every day';
  const places = DAYS.flatMap(({ value }, i) => (days.includes(value) ? i : []));
  const [first, last] = [places[0], places.at(-1)];
  if (places.length > 2 && last - first === places.length - 1)
    return `${DAYS[first].label} – ${DAYS[last].label}`;
  return places.map((place) => DAYS[place].label).join(', ');
};

const formatClock = (clock) => formatTime(`2000-01-01 ${clock}`);

/** 'Mon – Fri, 22:00 – 06:00 (next day)' */
export const formatSlot = ({ days, start, end }) => {
  const isAllDay = start === '00:00' && end === END_OF_DAY;
  const time = isAllDay
    ? 'all day'
    : `${formatClock(start)} – ${formatClock(end)}${end < start ? ' (next day)' : ''}`;
  return `${formatDays(days)}, ${time}`;
};

// The same rules as on the server
export const findSlotError = ({ days, start, end }) =>
  (!days.length && 'Choose at least one day') ||
  (start === end && 'The start and the end must differ');
