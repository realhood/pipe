import { formatCsv, parseCsv, tellTable } from './csv.js';
import { quote } from './text.js';

function csvToJson(text) {
  const [header, ...rows] = parseCsv(text);
  if (!header) return '[]';
  const repeated = header.find((name, i) => header.indexOf(name) !== i);
  if (repeated !== undefined) throw new Error(repeated ? `Two columns are named ${quote(repeated)}. Rename one of them.` : 'Two columns have no name. Name them first.');
  return JSON.stringify(rows.map((row, i) => {
    if (row.length > header.length) throw new Error(`Row ${i + 2} has ${row.length} cells, but the header has ${header.length}. A cell with a comma in it needs quotes.`);
    return Object.fromEntries(header.map((name, n) => [name, row[n] ?? '']));
  }), null, 2);
}

function csvToMarkdown(text) {
  const rows = parseCsv(text);
  if (!rows.length) return '';
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const cell = value => value.replaceAll('|', '\\|').replace(/\r?\n/g, '<br>');
  const line = cells => `| ${cells.join(' | ')} |`;
  const [header, ...body] = rows.map(row => line(Array.from({ length: width }, (_, i) => cell(row[i] ?? ''))));
  return [header, line(Array(width).fill('---')), ...body].join('\n');
}

function markdownToCsv(text) {
  const rows = text.trim().split(/\r?\n/).map(line => line.trim()
    .replace(/^\|/, '').replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map(cell => cell.trim().replaceAll('\\|', '|').replace(/<br\s*\/?>/gi, '\n')));
  const [header, divider, ...body] = rows;
  if (!divider || divider.length !== header.length || !divider.every(cell => /^:?-+:?$/.test(cell)))
    throw new Error('This needs a Markdown table, with a line like | --- | --- | under the header.');
  return formatCsv([header, ...body.map((row, i) => {
    if (row.length > header.length) throw new Error(`Row ${i + 2} has ${row.length} cells, but the header has ${header.length}. Write a | inside a cell as \\|.`);
    return header.map((_, n) => row[n] ?? '');
  })]);
}

export default [
  { id: 'csv-to-json', about: 'Table with a header row to a JSON list', run: csvToJson, tell: text => tellTable(text) },
  { id: 'csv-to-markdown', about: 'Table to a Markdown table', run: csvToMarkdown, tell: text => tellTable(text) },
  { id: 'markdown-to-csv', about: 'Markdown table to CSV', run: markdownToCsv, looks: /^\s*\|.*\|\s*\n\s*\|[\s:|-]+\|/ },
  { id: 'csv-to-tsv', about: 'Commas to tabs, ready to paste into a spreadsheet', run: text => formatCsv(parseCsv(text), '\t'), tell: text => tellTable(text) },
  { id: 'tsv-to-csv', about: 'Cells copied from a spreadsheet to CSV', run: text => formatCsv(parseCsv(text, '\t')), tell: text => text.includes('\t') ? '' : 'There are no tabs in this text, so each line became one cell.' },
];
