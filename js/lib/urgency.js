// The countdown clock. It runs to the end of the day set in js/config.js
// (December 11, the date by which Congress must pass a funding bill), which is
// midnight Eastern time. Pure functions only, so they can be unit tested.

export const DEADLINE_ZONE = 'America/New_York';

const toUtc = (day) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** "2026-12-11" as "December 11". */
export function dayName(day) {
  return new Date(toUtc(day)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** What the day is called on the page: "the {date} funding deadline" becomes "the December 11 funding deadline". */
export function deadlineName(day, name = '{date}') {
  return name.replace('{date}', dayName(day));
}

// How far a time zone's clock is ahead of UTC at a moment, in milliseconds.
function zoneOffset(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(ms));
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return local - Math.floor(ms / 1000) * 1000;
}

/** The moment a "YYYY-MM-DD" day ends in a time zone (midnight that night), in milliseconds. */
export function endOfDay(day, timeZone = DEADLINE_ZONE) {
  const midnightUtc = toUtc(day) + 86400000;
  return midnightUtc - zoneOffset(midnightUtc, timeZone);
}

/** Days, hours, minutes and seconds from now until the end, or null once it has passed. */
export function timeLeft(nowMs, endMs) {
  const total = Math.floor((endMs - nowMs) / 1000);
  if (!(total > 0)) return null;
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export const pad = (n) => String(n).padStart(2, '0');

/** The clock as short text for the alert bar: "4d 07h 12m 30s", or "07h 12m 30s" on the last day. */
export function clockText(t) {
  return `${t.days ? `${t.days}d ` : ''}${pad(t.hours)}h ${pad(t.minutes)}m ${pad(t.seconds)}s`;
}

/** The time left in words, to the minute, for screen readers: "4 days, 7 hours, and 12 minutes". */
export function spokenTime(t) {
  const parts = [[t.days, 'day'], [t.hours, 'hour'], [t.minutes, 'minute']]
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}${n === 1 ? '' : 's'}`);
  if (!parts.length) return 'less than a minute';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts.join(' and ');
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}
