import { quote } from './text.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NICKNAMES = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS, first: 1 },
  { name: 'weekday', min: 0, max: 7, names: DAYS, first: 0 },
];

// Returns every value the field allows, in order.
function readField(text, { name, min, max, names, first }) {
  const fail = () => { throw new Error(/[LW#?]/i.test(text) && !/[a-z]{3}/i.test(text)
    ? `${quote(text)} works only in some programs, such as Quartz. Standard cron has no L, W, # or ?.`
    : `${quote(text)} is not a valid ${name}. It goes from ${min} to ${max}.`); };
  const number = part => {
    const index = names?.findIndex(full => full.slice(0, 3).toLowerCase() === part.toLowerCase()) ?? -1;
    const value = index >= 0 ? index + first : /^\d+$/.test(part) ? Number(part) : NaN;
    return value >= min && value <= max ? value : fail();
  };
  const values = text.split(',').flatMap(part => {
    const [, range, step] = part.match(/^([^/]+)(?:\/([1-9]\d*))?$/) ?? fail();
    let [from, to] = range === '*' ? [min, name === 'weekday' ? 6 : max] : range.split('-').map(number);
    if (range !== '*' && range.split('-').length > 2) fail();
    to ??= step ? max : from;
    if (from > to) fail();
    const result = [];
    for (let value = from; value <= to; value += Number(step ?? 1)) result.push(name === 'weekday' ? value % 7 : value);
    return result;
  });
  return [...new Set(values)].sort((a, b) => a - b);
}

const list = items => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
const two = number => String(number).padStart(2, '0');

// 1, 2, 3, 7 becomes "1 to 3 and 7".
function ranges(values, label = String) {
  const runs = [];
  for (const value of values) {
    if (runs.at(-1)?.at(-1) === value - 1) runs.at(-1).push(value);
    else runs.push([value]);
  }
  return list(runs.flatMap(run => run.length > 2 ? `${label(run[0])} to ${label(run.at(-1))}` : run.map(label)));
}

// The step, when the values go evenly around the whole clock, such as 0, 15, 30, 45.
const evenStep = (values, size) => {
  const step = size / values.length;
  return values.length > 1 && Number.isInteger(step) && values.every((value, i) => value === i * step) ? step : undefined;
};

function describeTime(minutes, hours) {
  const everyHour = hours.length === 24;
  if (!everyHour && minutes.length * hours.length <= 6)
    return `At ${list(hours.flatMap(hour => minutes.map(minute => `${two(hour)}:${two(minute)}`)))}`;
  const minuteStep = evenStep(minutes, 60);
  const start = minutes.length === 60 ? 'Every minute'
    : minuteStep ? `Every ${minuteStep} minutes`
    : `At minute ${ranges(minutes)}`;
  if (everyHour) return minutes.length === 60 || minuteStep ? start : `${start} of every hour`;
  const hourStep = evenStep(hours, 24);
  return hourStep ? `${start} of every ${hourStep}${hourStep === 2 ? 'nd' : hourStep === 3 ? 'rd' : 'th'} hour, from 00:00`
    : `${start} of the hours ${ranges(hours, two)}`;
}

export function explainCron(line) {
  if (!line.trim() || line.trim().startsWith('#')) return line;
  const text = NICKNAMES[line.trim().toLowerCase()] ?? line.trim();
  const [, time, command] = text.match(/^((?:\S+\s+){4}\S+)(?:\s+([/~.a-z].*))?$/i) ?? [];
  const parts = text.split(/\s+/).length;
  if (!time) throw new Error(parts < 5
    ? `A cron time has 5 parts (minute, hour, day, month, weekday), but this has ${parts}.`
    : `This has ${parts} parts and standard cron has 5. If the first part is seconds, remove it.`);
  const fields = time.split(/\s+/);
  const [minutes, hours, days, months, weekdays] = fields.map((field, i) => readField(field, FIELDS[i]));

  const onDays = days.length < 31 && `day ${ranges(days)} of the month`;
  const onWeekdays = weekdays.length < 7 && ranges(weekdays, day => DAYS[day]);
  // Cron's odd rule: with both kinds of day set, either one is enough, unless one starts with a star.
  const either = !fields[2].startsWith('*') && !fields[4].startsWith('*');
  const when = onDays && onWeekdays ? `on ${onDays}${either ? ', and also on ' : ', but only on '}${onWeekdays}`
    : onDays || onWeekdays ? `on ${onDays || onWeekdays}`
    : 'every day';
  const inMonths = months.length < 12 ? `, in ${ranges(months, month => MONTHS[month - 1])}` : '';
  // Only a day of the month can miss every chosen month, such as February 30.
  const never = onDays && !(onWeekdays && either) && months.every(month => days[0] > new Date(Date.UTC(2024, month, 0)).getUTCDate());
  return `${describeTime(minutes, hours)}, ${when}${inMonths}${command ? `: ${command}` : ''}${never ? '. This date does not exist, so it never runs' : ''}`;
}
