import { count, eachLine, lines, wholeLines } from './text.js';

const NUMBER = /^\s*-?\d+(\.\d+)?\s*$/;

function sortLines(text) {
  const all = lines(text);
  if (all.every(line => NUMBER.test(line))) return all.sort((a, b) => a - b).join('\n');
  // A fixed language gives everybody the same order. Persian has its own rules for some letters.
  const { compare } = new Intl.Collator(/[پچژگکی]/.test(text) ? 'fa' : 'en', { numeric: true });
  return all.sort(compare).join('\n');
}

const uniqueLines = text => [...new Set(lines(text))].join('\n');
const isEmpty = line => !line.trim();

function tellUnique(text) {
  const all = lines(text.replace(/\r?\n$/, ''));
  const kept = new Set(all);
  const similar = kept.size - new Set([...kept].map(line => line.trim().toLowerCase())).size;
  const removed = all.length === kept.size ? 'No repeated lines.' : `${count(all.length - kept.size, 'repeated line')} removed.`;
  return similar ? `${removed} ${count(similar, 'more line')} differ${similar === 1 ? 's' : ''} only in capitals or spaces, so ${similar === 1 ? 'it was' : 'they were'} kept.` : removed;
}

export default [
  { id: 'sort-lines', about: 'A to Z, with 2 before 10', run: wholeLines(sortLines) },
  { id: 'reverse-lines', about: 'Last line first', run: wholeLines(text => lines(text).reverse().join('\n')) },
  { id: 'unique-lines', about: 'Keep the first of each line and remove the repeats', run: wholeLines(uniqueLines), tell: tellUnique },
  { id: 'remove-empty-lines', about: 'Remove lines with nothing on them', run: text => lines(text).filter(line => !isEmpty(line)).join('\n'), tell: text => `${count(lines(text).filter(isEmpty).length, 'empty line')} removed.` },
  { id: 'trim-lines', about: 'Remove spaces around each line', run: eachLine(line => line.trim()) },
  { id: 'number-lines', about: 'Put 1. 2. 3. before the lines', run: wholeLines(eachLine((line, i) => `${i + 1}. ${line}`)) },
];
