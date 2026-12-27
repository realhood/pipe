import { latinDigits } from './digits.js';
import { eachLine, quote } from './text.js';

// How many units make a millisecond, by the number of digits. In seconds, 12 digits is after the year 5000.
const UNITS = [
  { digits: 11, name: 'seconds', perMs: 1 / 1000 },
  { digits: 14, name: 'milliseconds', perMs: 1 },
  { digits: 17, name: 'microseconds', perMs: 1000 },
  { digits: 20, name: 'nanoseconds', perMs: 1e6 },
];
const unitOf = whole => UNITS.find(unit => whole.replace('-', '').length <= unit.digits);
const readUnix = line => latinDigits(line).trim().match(/^(-?\d+)(\.\d+)?$/) ?? [];

function fromUnix(line) {
  if (!line.trim()) return line;
  const [text, whole] = readUnix(line);
  const unit = whole && unitOf(whole);
  if (!unit) throw new Error(`${quote(line.trim())} is not a Unix time. It is a number like 1766836800.`);
  return new Date(Math.floor(text / unit.perMs)).toISOString();
}

function tellUnit(text) {
  const units = new Set(text.split('\n').filter(line => line.trim()).map(line => unitOf(readUnix(line)[1]).name));
  units.delete('seconds');
  return units.size ? `Read as ${[...units].join(' and ')}, because the number is so long.` : '';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATE = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?)?$/i;
const YEAR_LAST = /(?<!\d)\d{1,2}([-/.])\d{1,2}\1\d{4}(?!\d)/;
const YEAR_FIRST = 'Put the year first, like 2026-12-27. A date such as 03/04/2026 can mean two different days.';

// Email and web headers write dates as "Sun, 27 Dec 2026 10:00:00 GMT".
const fromHeaderDate = text => text.replace(/^(?:[a-z]{3},? )?(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})/i, (whole, day, month, year) => {
  const index = MONTHS.indexOf(month.toLowerCase());
  return index < 0 ? whole : `${year}-${index + 1}-${day}`;
});

// Date.parse is not used, because it accepts February 31 and reads some texts differently in each browser.
function toUnix(line) {
  if (!line.trim()) return line;
  const text = latinDigits(line).trim();
  const [found, y, , m, d, hour = 0, minute = 0, second = 0, zone = 'Z'] = fromHeaderDate(text).match(DATE) ?? [];
  if (!found) {
    if (YEAR_LAST.test(text)) throw new Error(YEAR_FIRST);
    if (/^-?\d{9,}$/.test(text)) throw new Error('This is already a Unix time. Use unix-to-date to read it.');
    throw new Error(`${quote(text)} is not a date this can read. Write it like 2026-12-27 or 2026-12-27T10:00:00Z.`);
  }
  if (isPersianYear(y)) throw new Error(`${y} looks like a Persian year. Put persian-to-gregorian before this step.`);
  const day = Date.UTC(y, m - 1, d);
  if (!new Date(day).toISOString().startsWith(isoDate(y, m, d))) throw new Error(`${quote(text)} does not exist in the calendar.`);
  if (hour > 23 || minute > 59 || second > 59) throw new Error(`${quote(text)} has an impossible time.`);
  const [, sign, zoneHours, zoneMinutes] = zone.match(/([+-])(\d{2}):?(\d{2})/) ?? [, '+', 0, 0];
  const offset = (zoneHours * 60 + Number(zoneMinutes)) * (sign === '-' ? -60 : 60);
  return String(day / 1000 + hour * 3600 + minute * 60 + Number(second) - offset);
}

function tellZone(text) {
  const missing = text.split('\n').some(line => line.trim() && !/(?:Z|UTC|GMT|:\S*[+-]\d{2}:?\d{2})$/i.test(line.trim()));
  return missing ? 'Dates without a time zone were read as UTC.' : '';
}

const isPersianYear = year => year >= 1200 && year < 1500;
const isoDate = (y, m, d) => [String(y).padStart(4, '0'), String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
const persianCalendar = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
// Remembered, because the calendar is slow and large files repeat the same days.
const persianDates = new Map();

function persianDate(time) {
  if (!persianDates.has(time)) {
    const part = Object.fromEntries(persianCalendar.formatToParts(time).map(p => [p.type, p.value]));
    persianDates.set(time, isoDate(part.year, part.month, part.day));
  }
  return persianDates.get(time);
}

const DAY = 86400000;
const eachDate = (convert, wrongYear, advice) => text => {
  let found = false;
  const converted = new Map(); // large files repeat the same dates
  const result = text.replace(/(?<![\d۰-۹])([\d۰-۹]{4})([-/])([\d۰-۹]{1,2})\2([\d۰-۹]{1,2})(?![\d۰-۹])/g, (whole, y, _, m, d) => {
    found = true;
    const known = converted.get(whole);
    if (known) return known;
    if (wrongYear(Number(latinDigits(y)))) throw new Error(`${whole} ${advice}`);
    const date = convert(...[y, m, d].map(n => +latinDigits(n)));
    if (!date) throw new Error(`${whole} does not exist in this calendar.`);
    converted.set(whole, date);
    return date;
  });
  if (!found) throw new Error(YEAR_LAST.test(latinDigits(text)) ? YEAR_FIRST : 'There is no date in this text. Write dates as year-month-day.');
  return result;
};
const gregorianToPersian = eachDate((y, m, d) => {
  const time = Date.UTC(y, m - 1, d);
  return new Date(time).toISOString().startsWith(isoDate(y, m, d)) && persianDate(time);
}, isPersianYear, 'looks like a Persian date already. Use persian-to-gregorian.');

// Looking a month up is slow, and large files repeat the same months.
const monthStarts = new Map();

function startOfPersianMonth(y, m) {
  const month = isoDate(y, m, 1);
  if (!monthStarts.has(month)) {
    // Months have 29 to 31 days, so the first day is within two weeks of this estimate.
    const near = Date.UTC(y + 621, 2, 21) + Math.round((m - 1) * 30.5) * DAY;
    let found;
    for (let time = near - 14 * DAY; time <= near + 14 * DAY && found === undefined; time += DAY) if (persianDate(time) === month) found = time;
    monthStarts.set(month, found);
  }
  return monthStarts.get(month);
}

const persianToGregorian = eachDate((y, m, d) => {
  const first = startOfPersianMonth(y, m);
  const time = first + (d - 1) * DAY;
  if (first !== undefined && d >= 1 && persianDate(time) === isoDate(y, m, d)) return new Date(time).toISOString().slice(0, 10);
}, year => year >= 1700, 'looks like a Gregorian date already. Use gregorian-to-persian.');

export default [
  { id: 'unix-to-date', about: 'Seconds or milliseconds since 1970 to a date', run: eachLine(fromUnix), tell: tellUnit, looks: /^\s*\d{10}(\d{3})?\s*$/ },
  { id: 'date-to-unix', about: 'Date to seconds since 1970', run: eachLine(toUnix), tell: tellZone },
  { id: 'gregorian-to-persian', about: 'Dates like 2026-12-27 to 1405-10-06, anywhere in the text', run: gregorianToPersian, looks: /^\s*(19|20)\d\d([-/])\d{1,2}\2\d{1,2}\s*$/ },
  { id: 'persian-to-gregorian', about: 'Dates like 1405-10-06 to 2026-12-27, anywhere in the text', run: persianToGregorian, looks: /^\s*(1[34]\d\d|۱[۳۴][۰-۹]{2})([-/])[\d۰-۹]{1,2}\2[\d۰-۹]{1,2}\s*$/ },
];
