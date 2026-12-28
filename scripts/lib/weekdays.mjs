const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;

const isWeekend = (day) => day.getUTCDay() === 0 || day.getUTCDay() === 6;

/**
 * The last weekdays before today in India, newest last, each as midnight UTC of that date.
 * A job that runs just after midnight is still on the day before in UTC.
 *
 * @param {number} count
 * @param {number} [now]
 * @returns {Date[]}
 */
export function recentWeekdays(count, now = Date.now()) {
  const today = Math.floor((now + IST_MS) / DAY_MS) * DAY_MS;
  const days = [];
  for (let t = today - DAY_MS; days.length < count; t -= DAY_MS) if (!isWeekend(new Date(t))) days.unshift(new Date(t));
  return days;
}
