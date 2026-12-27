import { formatCsv } from './csv.js';
import { parseJson } from './json.js';

const isObject = value => value !== null && typeof value === 'object' && !JSON.isRawJSON?.(value);

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]));
}

function jsonToLines(text) {
  const items = parseJson(text);
  if (!Array.isArray(items)) throw new Error('This needs a JSON list, like [1, 2].');
  return items.map(item => JSON.stringify(item)).join('\n');
}

function linesToJson(text) {
  const items = text.split(/\r?\n/).flatMap((line, i) => {
    if (!line.trim()) return [];
    try {
      return [parseJson(line)];
    } catch {
      throw new Error(`Line ${i + 1} is not valid JSON.`);
    }
  });
  return JSON.stringify(items, null, 2);
}

function jsonToCsv(text) {
  const rows = parseJson(text);
  if (!Array.isArray(rows) || rows.some(row => !isObject(row) || Array.isArray(row)))
    throw new Error('This needs a JSON list of objects, like [{"name": "Sara"}].');
  const header = [...new Set(rows.flatMap(Object.keys))];
  const cell = value => value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
  return formatCsv([header, ...rows.map(row => header.map(name => cell(row[name])))]);
}

export default [
  { id: 'json-format', about: 'Indent JSON so it is easy to read', run: text => JSON.stringify(parseJson(text), null, 2), looks: /^\s*[[{][^]*[\]}]\s*$/ },
  { id: 'json-minify', about: 'Remove the spaces from JSON', run: text => JSON.stringify(parseJson(text)) },
  { id: 'json-sort-keys', about: 'Sort the keys of JSON, so two files are easy to compare', run: text => JSON.stringify(sortKeys(parseJson(text)), null, 2) },
  { id: 'json-to-lines', about: 'JSON list to JSON Lines, one item per line', run: jsonToLines },
  { id: 'lines-to-json', about: 'JSON Lines to a JSON list', run: linesToJson },
  { id: 'json-to-csv', about: 'JSON list of objects to a table', run: jsonToCsv },
];
