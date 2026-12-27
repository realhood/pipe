import { formatCsv, parseCsv } from './csv.js';

function csvToJson(text) {
  const [header, ...rows] = parseCsv(text);
  if (!header) return '[]';
  if (new Set(header).size < header.length) throw new Error('Two columns have the same name.');
  return JSON.stringify(rows.map((row, i) => {
    if (row.length > header.length) throw new Error(`Data row ${i + 1} has more cells than the header.`);
    return Object.fromEntries(header.map((name, n) => [name, row[n] ?? '']));
  }), null, 2);
}

function csvToMarkdown(text) {
  const rows = parseCsv(text);
  if (!rows.length) return '';
  const width = Math.max(...rows.map(row => row.length));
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
    if (row.length > header.length) throw new Error(`Data row ${i + 1} has more cells than the header.`);
    return header.map((_, n) => row[n] ?? '');
  })]);
}

export default [
  { id: 'csv-to-json', about: 'Table with a header row to a JSON list', run: csvToJson },
  { id: 'csv-to-markdown', about: 'Table to a Markdown table', run: csvToMarkdown },
  { id: 'markdown-to-csv', about: 'Markdown table to CSV', run: markdownToCsv, looks: /^\s*\|.*\|\s*\n\s*\|[\s:|-]+\|/ },
  { id: 'csv-to-tsv', about: 'Commas to tabs, ready to paste into a spreadsheet', run: text => formatCsv(parseCsv(text), '\t') },
  { id: 'tsv-to-csv', about: 'Cells copied from a spreadsheet to CSV', run: text => formatCsv(parseCsv(text, '\t')) },
];
