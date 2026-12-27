// TOML by the "smol-toml" library. It loads only when a step needs it.

import { isObject, parseJson } from './json.js';
import { quote } from './text.js';

const load = () => import('../vendor/toml.js');

async function tomlToJson(text) {
  const { parse, TomlDate } = await load();
  let value;
  try {
    value = parse(text.replace(/^\ufeff/, ''), { integersAsBigInt: true });
  } catch (error) {
    if (!error.line) throw error;
    const [message] = error.message.replace(/^Invalid TOML document: /, '').split('\n');
    throw new Error(`Line ${error.line}, column ${error.column}: ${message.replace(/^./, c => c.toUpperCase()).replace(/\.?$/, '.')}`);
  }
  const notes = new Set();
  const convert = item => {
    if (typeof item === 'bigint') return JSON.rawJSON ? JSON.rawJSON(String(item)) : Number(item);
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) { notes.add('inf and nan became null, because JSON has no such numbers.'); return null; }
      return JSON.rawJSON && Number.isInteger(item) && Math.abs(item) < 1e21 ? JSON.rawJSON(`${Object.is(item, -0) ? '-0' : item}.0`) : item;
    }
    if (item instanceof TomlDate) { notes.add('Dates became text, because JSON has no dates.'); return item.toISOString(); }
    if (Array.isArray(item)) return item.map(convert);
    return item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, convert(inner)])) : item;
  };
  return { text: JSON.stringify(convert(value), null, 2), tell: [...notes].join(' ') || undefined };
}

async function jsonToToml(text) {
  const { stringify } = await load();
  const value = parseJson(text);
  if (!isObject(value) || Array.isArray(value)) throw new Error('TOML needs names at the top, so the JSON must start with { and not be a list or a single value.');
  const leftOut = [];
  const convert = (item, path) => {
    if (JSON.isRawJSON?.(item)) {
      const number = item.rawJSON;
      if (!/^-?\d+$/.test(number)) return Number(number);
      if (BigInt.asIntN(64, BigInt(number)) !== BigInt(number)) throw new Error(`${quote(number)} is too long for a TOML number. Put quotes around it.`);
      return BigInt(number);
    }
    if (Array.isArray(item)) return item.map((inner, i) => {
      if (inner === null) throw new Error(`TOML has no null, but the list ${quote(path)} has one.`);
      return convert(inner, `${path}[${i}]`);
    });
    if (!isObject(item)) return item;
    return Object.fromEntries(Object.entries(item).flatMap(([key, inner]) => {
      const place = path ? `${path}.${key}` : key;
      if (inner === null) { leftOut.push(place); return []; }
      return [[key, convert(inner, place)]];
    }));
  };
  const toml = stringify(convert(value, ''), { numbersAsFloat: true }).trimEnd();
  return { text: toml, tell: leftOut.length ? `TOML has no null, so ${leftOut.slice(0, 3).join(', ')}${leftOut.length > 3 ? ` and ${leftOut.length - 3} more` : ''} ${leftOut.length === 1 ? 'was' : 'were'} left out.` : undefined };
}

export default [
  { id: 'toml-to-json', about: 'TOML to JSON', run: tomlToJson, looks: /^(?=[^]*^[ \t]*[\w"-]+[ \t]*=[ \t]*\S)\s*(?:#[^\n]*\n\s*)*(?:\[\[?[\w."' -]+\]\]?|[\w-]+[ \t]*=)/m },
  { id: 'json-to-toml', about: 'JSON to TOML', run: jsonToToml },
];
