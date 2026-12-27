// Reads and writes tables as rows of cells.

import { count } from './text.js';

// Some countries separate cells with ; and spreadsheets copy with tabs. The first row decides.
export function findDelimiter(text) {
  const [header] = text.replace(/"[^"]*"/g, '').trimStart().split(/\r?\n/);
  return [',', ';', '\t'].find(delimiter => header.includes(delimiter)) ?? ',';
}

export function parseCsv(text, delimiter = findDelimiter(text)) {
  text = text.replace(/^\ufeff/, '');
  const rows = [[]];
  let cell = '', quoted = false, closed = false, openedAt = 0;
  const endCell = () => { rows.at(-1).push(cell); cell = ''; closed = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; }
      else { quoted = false; closed = true; }
    } else if (c === delimiter) endCell();
    else if (c === '\n') { endCell(); rows.push([]); }
    else if (c === '\r' && (text[i + 1] === '\n' || i + 1 === text.length)) continue;
    else if (closed) throw new Error(`Row ${rows.length}: there is text after a closing quote. Write a quote inside a cell as "".`);
    else if (c === '"' && cell === '') { quoted = true; openedAt = rows.length; }
    else cell += c;
  }
  if (quoted) throw new Error(`Row ${openedAt}: a cell starts with a quote that is never closed.`);
  endCell();
  return rows.filter(row => row.length > 1 || row[0] !== '');
}

export function formatCsv(rows, delimiter = ',') {
  const cell = text => text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  return rows.map(row => row.map(cell).join(delimiter)).join('\n');
}

// Says what was assumed about a table, and what looks wrong in it.
export function tellTable(text, delimiter = findDelimiter(text)) {
  const rows = parseCsv(text, delimiter);
  if (!rows.length) return 'There is no table here.';
  const [header, ...body] = rows;
  const short = body.filter(row => row.length < header.length).length;
  const unnamed = header.filter(name => !name.trim()).length;
  return [
    delimiter === ';' && 'The cells were separated by ; here.',
    delimiter === '\t' && 'The cells were separated by tabs here.',
    header.length === 1 && 'Only one column found. Check the separator.',
    !body.length && 'There is only a header row.',
    unnamed && `${count(unnamed, 'column')} without a name.`,
    short && `${count(short, 'row')} with missing cells at the end, left empty.`,
  ].filter(Boolean).join(' ');
}
