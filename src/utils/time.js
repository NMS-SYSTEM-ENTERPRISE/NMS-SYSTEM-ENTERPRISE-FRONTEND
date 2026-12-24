/** '24 Dec 2026' */
export const formatDay = (time) =>
  new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** '24 Dec 2026, 17:05' */
export const formatDayTime = (time) =>
  `${formatDay(time)}, ${new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

const plural = (count, unit) => `${count} ${unit}${count === 1 ? '' : 's'}`;

/** How long ago, in its two largest units: '3 days 4 hours' */
export const formatAge = (time) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(time)) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return `${plural(days, 'day')} ${plural(hours, 'hour')}`;
  if (hours) return `${plural(hours, 'hour')} ${plural(minutes % 60, 'minute')}`;
  return plural(minutes, 'minute');
};
