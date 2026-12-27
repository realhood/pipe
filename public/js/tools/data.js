import { parseJson } from './json.js';

function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  const endCell = () => { rows.at(-1).push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') endCell();
    else if (c === '\n') { endCell(); rows.push([]); }
    else if (c !== '\r' || text[i + 1] !== '\n') cell += c;
  }
  if (quoted) throw new Error('A quoted cell is never closed.');
  endCell();
  return rows.filter(row => row.length > 1 || row[0] !== '');
}

function csvToJson(text) {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!header) return '[]';
  if (new Set(header).size < header.length) throw new Error('Two columns have the same name.');
  return JSON.stringify(rows.map((row, i) => {
    if (row.length > header.length) throw new Error(`Data row ${i + 1} has more cells than the header.`);
    return Object.fromEntries(header.map((name, n) => [name, row[n] ?? '']));
  }), null, 2);
}

function jsonToCsv(text) {
  const rows = parseJson(text);
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row) || JSON.isRawJSON?.(row)))
    throw new Error('This needs a JSON list of objects, like [{"name": "Sara"}].');
  const header = [...new Set(rows.flatMap(Object.keys))];
  const cell = value => {
    const string = value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    return /[",\r\n]/.test(string) ? `"${string.replaceAll('"', '""')}"` : string;
  };
  return [header, ...rows.map(row => header.map(name => row[name]))].map(row => row.map(cell).join(',')).join('\n');
}

export default [
  { id: 'json-format', about: 'Indent JSON so it is easy to read', run: text => JSON.stringify(parseJson(text), null, 2), looks: /^\s*[[{][^]*[\]}]\s*$/ },
  { id: 'json-minify', about: 'Remove the spaces from JSON', run: text => JSON.stringify(parseJson(text)) },
  { id: 'csv-to-json', about: 'Table with a header row to a JSON list', run: csvToJson },
  { id: 'json-to-csv', about: 'JSON list of objects to a table', run: jsonToCsv },
];
