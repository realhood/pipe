import { latinDigits } from './digits.js';
import { eachLine } from './text.js';

function fromUnix(line) {
  if (!line.trim()) return line;
  const digits = line.trim();
  if (!/^-?\d{1,16}$/.test(digits)) throw new Error('Write one Unix time per line, like 1766836800.');
  // 12 digits or more is milliseconds: in seconds that would be after the year 5000.
  const date = new Date(digits.replace('-', '').length > 11 ? +digits : digits * 1000);
  if (isNaN(date)) throw new Error(`${digits} is too far away to be a date.`);
  return date.toISOString();
}

function toUnix(line) {
  if (!line.trim()) return line;
  const ms = Date.parse(line);
  if (isNaN(ms)) throw new Error(`“${line.trim()}” is not a date I can read. Try 2026-12-27T10:00:00Z.`);
  return String(Math.floor(ms / 1000));
}

const isoDate = (y, m, d) => [String(y).padStart(4, '0'), String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
const persianCalendar = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
function persianDate(time) {
  const part = Object.fromEntries(persianCalendar.formatToParts(time).map(p => [p.type, p.value]));
  return isoDate(part.year, part.month, part.day);
}

const DAY = 86400000;
const eachDate = convert => text => {
  let found = false;
  const result = text.replace(/(?<![\d۰-۹])([\d۰-۹]{4})([-/])([\d۰-۹]{1,2})\2([\d۰-۹]{1,2})(?![\d۰-۹])/g, (whole, y, _, m, d) => {
    found = true;
    const date = convert(...[y, m, d].map(n => +latinDigits(n)));
    if (!date) throw new Error(`${whole} is not a real date in this calendar.`);
    return date;
  });
  if (!found) throw new Error('No date found. Write dates as year-month-day.');
  return result;
};
const gregorianToPersian = eachDate((y, m, d) => {
  const time = Date.UTC(y, m - 1, d);
  return new Date(time).toISOString().startsWith(isoDate(y, m, d)) && persianDate(time);
});

const persianToGregorian = eachDate((y, m, d) => {
  // Persian months have at most 31 days, so the day is within two weeks of this estimate.
  const near = Date.UTC(y + 621, 2, 21) + ((m - 1) * 30.5 + d - 1) * DAY;
  for (let time = near - 14 * DAY; time <= near + 14 * DAY; time += DAY)
    if (persianDate(time) === isoDate(y, m, d)) return new Date(time).toISOString().slice(0, 10);
});

export default [
  { id: 'unix-to-date', about: 'Seconds or milliseconds since 1970 to a date', run: eachLine(fromUnix), looks: /^\s*\d{10}(\d{3})?\s*$/ },
  { id: 'date-to-unix', about: 'Date to seconds since 1970', run: eachLine(toUnix) },
  { id: 'gregorian-to-persian', about: 'Dates like 2026-12-27 to 1405-10-06, anywhere in the text', run: gregorianToPersian, looks: /^\s*(19|20)\d\d([-/])\d{1,2}\2\d{1,2}\s*$/ },
  { id: 'persian-to-gregorian', about: 'Dates like 1405-10-06 to 2026-12-27, anywhere in the text', run: persianToGregorian, looks: /^\s*(1[34]\d\d|۱[۳۴][۰-۹]{2})([-/])[\d۰-۹]{1,2}\2[\d۰-۹]{1,2}\s*$/ },
];
