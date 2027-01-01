// Calendar days are plain 'YYYY-MM-DD' strings everywhere. Arithmetic runs in
// UTC so a clock change can never skip or repeat a day; only todayISO() looks
// at the local clock.
const MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const toUTC = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (t) => new Date(t).toISOString().slice(0, 10);

export const isISO = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && fromUTC(toUTC(s)) === s;
export const todayISO = (now = new Date()) =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const addDays = (iso, n) => fromUTC(toUTC(iso) + n * MS);
export const diffDays = (a, b) => Math.round((toUTC(b) - toUTC(a)) / MS);
/** 1 = Monday … 7 = Sunday */
export const weekday = (iso) => ((new Date(toUTC(iso)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (iso) => addDays(iso, 1 - weekday(iso));
export const weekDates = (iso) => {
  const m = mondayOf(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(m, i));
};
export const range = (from, to) => {
  const n = diffDays(from, to);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addDays(from, i));
};
export const monthOf = (iso) => iso.slice(0, 7);
export const fmt = (iso, opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(toUTC(iso));
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = DAY_NAMES.map((d) => d.slice(0, 3));
