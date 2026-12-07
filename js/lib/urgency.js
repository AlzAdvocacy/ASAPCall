// The countdown to the end of this Congress. Pure functions only, so they can
// be unit tested. The end date is set in js/config.js.

/** Whole days from one "YYYY-MM-DD" day to another (negative once it has passed). */
export function daysBetween(fromDay, toDay) {
  const toUtc = (day) => {
    const [y, m, d] = String(day).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(toDay) - toUtc(fromDay)) / 86400000);
}

/**
 * What the countdown says, or null when it should not show.
 *   { num: "27", label: "days left in this Congress", line: "27 days left in this Congress." }
 */
export function countdown(todayDay, endDay) {
  if (!endDay) return null;
  const n = daysBetween(todayDay, endDay);
  if (n < 0) return null;
  if (n === 0) return { num: 'Today', label: 'is the last day of this Congress', line: 'Today is the last day of this Congress.' };
  const label = `${n === 1 ? 'day' : 'days'} left in this Congress`;
  return { num: String(n), label, line: `${n} ${label}.` };
}
