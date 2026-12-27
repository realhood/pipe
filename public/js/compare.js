// The compare view: the result next to a second text, or next to the text it came from.

import { compareTexts, foldSame } from './diff.js';
import { count } from './tools/text.js';

const MAX_ROWS = 3000; // more would make the page slow, and nobody reads them

function make(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function makeSide(side, name, mark) {
  const cell = make('td', '', side ? name : `${name} none`);
  if (!side) return [make('th'), cell];
  cell.dir = 'auto';
  // <del> and <ins> tell screen readers what the colors tell everybody else.
  cell.append(...side.parts.map(({ text, changed }) => changed ? make(mark, text) : text));
  const number = make('th', side.number);
  number.scope = 'row';
  return [number, cell];
}

function makeRow(row) {
  const line = make('tr', '', row.type);
  line.append(...makeSide(row.left, 'left', 'del'), ...makeSide(row.right, 'right', 'ins'));
  return line;
}

function makeFold({ rows }) {
  const line = make('tr', '', 'fold');
  const cell = make('td');
  cell.colSpan = 4;
  const button = make('button', `Show ${count(rows.length, 'equal line')}`);
  button.type = 'button';
  button.addEventListener('click', () => line.replaceWith(...rows.map(makeRow)));
  cell.append(button);
  line.append(cell);
  return line;
}

function summary(rows, left, right, ignoring) {
  if (left === right) return 'The two texts are exactly the same.';
  const changed = rows.filter(row => row.type === 'changed');
  if (!changed.length) return ignoring ? 'No differences, apart from what you chose to ignore.' : 'The words are the same. Only the kind of line breaks differs (Windows or Unix).';
  const edited = changed.filter(row => row.left && row.right).length;
  const gone = changed.filter(row => !row.right).length;
  const added = changed.filter(row => !row.left).length;
  return [edited && `${count(edited, 'line')} changed`, gone && `${count(gone, 'line')} removed`, added && `${count(added, 'line')} added`].filter(Boolean).join(', ') + '.';
}

export function createCompare(section, onChange) {
  const $ = name => section.querySelector(`[name="${name}"]`);
  const other = $('other');
  const ignoreCase = $('ignoreCase');
  const ignoreSpaces = $('ignoreSpaces');
  const [message, table] = [section.querySelector('.message'), section.querySelector('table')];
  for (const field of [other, ignoreCase, ignoreSpaces]) field.addEventListener('input', onChange);

  return {
    get isOpen() { return !section.hidden; },
    get other() { return other.value; },
    open(isOpen = true) {
      section.hidden = !isOpen;
      onChange();
      if (!isOpen) return;
      section.scrollIntoView({ block: 'nearest' });
      other.focus({ preventScroll: true });
    },
    // `left` and `right` are { name, text }. With a `problem` there is nothing to compare.
    show({ left, right, problem }) {
      table.hidden = Boolean(problem);
      if (problem) { message.textContent = problem; return; }
      const options = { ignoreCase: ignoreCase.checked, ignoreSpaces: ignoreSpaces.checked };
      const rows = compareTexts(left.text, right.text, options);
      const folded = foldSame(rows);
      const hidden = folded.length - MAX_ROWS;
      message.textContent = summary(rows, left.text, right.text, options.ignoreCase || options.ignoreSpaces)
        + (hidden > 0 ? ` Only the first ${MAX_ROWS} rows are shown.` : '');
      const [leftName, rightName] = table.tHead.querySelectorAll('th');
      leftName.textContent = left.name;
      rightName.textContent = right.name;
      table.tBodies[0].replaceChildren(...folded.slice(0, MAX_ROWS).map(row => row.type === 'fold' ? makeFold(row) : makeRow(row)));
    },
  };
}
