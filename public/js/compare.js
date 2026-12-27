// The compare view: the result next to a second text, or next to the text it came from.

import { createTextBox } from './text-box.js';
import { count } from './tools/text.js';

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

function makeFold({ count: number, rows }) {
  const line = make('tr', '', 'fold');
  const cell = make('td');
  cell.colSpan = 4;
  if (rows) {
    const button = make('button', `Show ${count(number, 'equal line')}`);
    button.type = 'button';
    button.addEventListener('click', () => line.replaceWith(...rows.map(makeRow)));
    cell.append(button);
  } else cell.textContent = `${number.toLocaleString('en')} equal lines`;
  line.append(cell);
  return line;
}

export function createCompare(section, onChange) {
  const $ = name => section.querySelector(`[name="${name}"]`);
  const ignoreCase = $('ignoreCase');
  const ignoreSpaces = $('ignoreSpaces');
  const [message, table] = [section.querySelector('.message'), section.querySelector('table')];
  const other = createTextBox($('other'), section.querySelector('.info'), onChange);
  for (const field of [ignoreCase, ignoreSpaces]) field.addEventListener('input', onChange);

  return {
    other,
    get isOpen() { return !section.hidden; },
    get options() { return { other: other.text, ignoreCase: ignoreCase.checked, ignoreSpaces: ignoreSpaces.checked }; },
    open(isOpen = true) {
      section.hidden = !isOpen;
      onChange();
      if (!isOpen) return;
      section.scrollIntoView({ block: 'nearest' });
      $('other').focus({ preventScroll: true });
    },
    // Shows what job.js found out: { names, message, rows } or { problem }.
    show({ names, message: summary, rows, problem }) {
      table.hidden = Boolean(problem);
      message.textContent = problem ?? summary;
      if (problem) return;
      table.tHead.querySelectorAll('th').forEach((cell, i) => { cell.textContent = names[i]; });
      table.tBodies[0].replaceChildren(...rows.map(row => row.type === 'fold' ? makeFold(row) : makeRow(row)));
    },
  };
}
