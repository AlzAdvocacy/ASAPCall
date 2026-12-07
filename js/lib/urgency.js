// The countdown to the date set in js/config.js (December 11, the date by which
// Congress must pass a funding bill). Pure functions only, so they can be unit
// tested.

const toUtc = (day) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Whole days from one "YYYY-MM-DD" day to another (negative once it has passed). */
export function daysBetween(fromDay, toDay) {
  return Math.round((toUtc(toDay) - toUtc(fromDay)) / 86400000);
}

/** "2026-12-11" as "December 11". */
export function dayName(day) {
  return new Date(toUtc(day)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/**
 * What the countdown says, or null when it should not show.
 *   name  what the day is, with {date} for the date: "the {date} funding deadline"
 *   { num: "4", label: "days until the December 11 funding deadline",
 *     line: "4 days until the December 11 funding deadline." }
 */
export function countdown(todayDay, endDay, name = '{date}') {
  if (!endDay) return null;
  const n = daysBetween(todayDay, endDay);
  if (n < 0) return null;
  const what = name.replace('{date}', dayName(endDay));
  if (n === 0) return { num: 'Today', label: `is ${what}`, line: `Today is ${what}.` };
  const label = `${n === 1 ? 'day' : 'days'} until ${what}`;
  return { num: String(n), label, line: `${n} ${label}.` };
}
