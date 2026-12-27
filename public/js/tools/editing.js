import { count, lines, quote, readEscapes, wholeLines } from './text.js';

const MATCH_CASE = { name: 'matchCase', label: 'Match capitals', type: 'check', value: false };
const escapeRegex = text => text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

function findReplace(text, { find, replacement, matchCase, escapes }) {
  if (!find) return { text, tell: 'Type what to find above.' };
  const [from, to] = [find, replacement].map(value => escapes ? readEscapes(value) : value);
  let replaced = 0;
  // A function, so that $ in the replacement stays a plain $.
  const result = text.replace(new RegExp(escapeRegex(from), matchCase ? 'g' : 'gi'), () => { replaced++; return to; });
  return { text: result, tell: replaced ? `${replaced} replaced.` : `${quote(find)} is not in the text.` };
}

function splitText(text, { by, trim }) {
  if (!by) return { text, tell: 'Type what to split at above, like a comma. \\n is a line break and \\t is a tab.' };
  const pieces = text.split(readEscapes(by));
  if (pieces.length === 1) return { text, tell: `${quote(by)} is not in the text, so there was nothing to split.` };
  return { text: (trim ? pieces.map(piece => piece.trim()) : pieces).join('\n'), tell: `${count(pieces.length, 'piece')}.` };
}

function joinLines(text, { by, skipEmpty }) {
  const all = lines(text.replace(/\r?\n$/, ''));
  const kept = skipEmpty ? all.filter(line => line.trim()) : all;
  const skipped = all.length - kept.length;
  return { text: kept.join(readEscapes(by)), tell: `${count(kept.length, 'line')} joined.${skipped ? ` ${count(skipped, 'empty line')} left out.` : ''}` };
}

function filterLines(text, { action, find, matchCase }) {
  if (!find) return { text, tell: 'Type the text to look for above.' };
  const fold = value => matchCase ? value : value.toLowerCase();
  let kept = 0, total = 0;
  const result = wholeLines(whole => {
    const all = lines(whole);
    const chosen = all.filter(line => fold(line).includes(fold(find)) === (action === 'keep'));
    [kept, total] = [chosen.length, all.length];
    return chosen.join('\n');
  })(text);
  return { text: kept ? result : '', tell: `${kept} of ${count(total, 'line')} kept.` };
}

export default [
  { id: 'find-replace', about: 'Find text and replace it', run: findReplace, settings: [
    { name: 'find', label: 'Find', type: 'text', value: '' },
    { name: 'replacement', label: 'Replace with', type: 'text', value: '' },
    MATCH_CASE,
    { name: 'escapes', label: '\\n and \\t are line break and tab', type: 'check', value: false },
  ] },
  { id: 'split-text', about: 'Split text into lines, at a comma or anything else', run: splitText, settings: [
    { name: 'by', label: 'Split at', type: 'text', value: ',' },
    { name: 'trim', label: 'Remove spaces around pieces', type: 'check', value: true },
  ] },
  { id: 'join-lines', about: 'Join lines into one, with a comma or anything else', run: joinLines, settings: [
    { name: 'by', label: 'Put between', type: 'text', value: ', ' },
    { name: 'skipEmpty', label: 'Leave out empty lines', type: 'check', value: true },
  ] },
  { id: 'filter-lines', about: 'Keep or remove the lines that contain some text', run: filterLines, settings: [
    { name: 'action', label: 'Lines to', type: 'choice', value: 'keep', options: ['keep', 'remove'] },
    { name: 'find', label: 'Containing', type: 'text', value: '' },
    MATCH_CASE,
  ] },
];
