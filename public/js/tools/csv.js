// Reads and writes comma or tab separated tables as rows of cells.

export function parseCsv(text, delimiter = ',') {
  text = text.replace(/^\uFEFF/, '');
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
    else if (c === delimiter) endCell();
    else if (c === '\n') { endCell(); rows.push([]); }
    else if (c !== '\r' || text[i + 1] !== '\n') cell += c;
  }
  if (quoted) throw new Error('A quoted cell is never closed.');
  endCell();
  return rows.filter(row => row.length > 1 || row[0] !== '');
}

export function formatCsv(rows, delimiter = ',') {
  const cell = text => text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  return rows.map(row => row.map(cell).join(delimiter)).join('\n');
}
