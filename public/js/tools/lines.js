import { eachLine, lines } from './text.js';

const { compare } = new Intl.Collator(undefined, { numeric: true });

export default [
  { id: 'sort-lines', about: 'A to Z, with 2 before 10', run: text => lines(text).sort(compare).join('\n') },
  { id: 'reverse-lines', about: 'Last line first', run: text => lines(text).reverse().join('\n') },
  { id: 'unique-lines', about: 'Remove duplicate lines', run: text => [...new Set(lines(text))].join('\n') },
  { id: 'remove-empty-lines', about: 'Remove lines with nothing on them', run: text => lines(text).filter(line => line.trim()).join('\n') },
  { id: 'trim-lines', about: 'Remove spaces around each line', run: eachLine(line => line.trim()) },
  { id: 'number-lines', about: 'Put 1. 2. 3. before the lines', run: eachLine((line, i) => `${i + 1}. ${line}`) },
];
