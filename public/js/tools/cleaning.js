import { subtitlesToText } from './subtitles.js';
import { eachLine } from './text.js';

const HIDDEN = /[\u00a0\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
const showHidden = text => text.replace(HIDDEN, c =>
  `[U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}]`);

// Keeps the joiners that Persian words and emoji need, and turns no-break spaces into normal ones.
const removeHidden = text => text.replace(HIDDEN, c =>
  c === '\u00a0' ? ' ' : c === '\u200c' || c === '\u200d' ? c : '');

// Letters that Unicode does not treat as a base letter plus an accent.
const LETTERS = { ß: 'ss', ẞ: 'SS', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', þ: 'th', Þ: 'Th', ı: 'i' };
// Only Latin letters, because marks change the letter itself in scripts such as Persian and Cyrillic.
const removeAccents = text => text.replace(/\p{Script=Latin}\p{M}*/gu, letter => {
  const plain = letter.normalize('NFD').replace(/\p{M}/gu, '');
  return LETTERS[plain] ?? plain;
});

const straightQuotes = text => text.replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"');

const slugify = eachLine(line =>
  (removeAccents(straightQuotes(line)).replaceAll("'", '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join('-'));

export default [
  { id: 'show-hidden', about: 'Reveal invisible characters', run: showHidden },
  { id: 'remove-hidden', about: 'Remove invisible characters, but keep the Persian half-space', run: removeHidden, looks: /[\u00ad\u200b\u2060\ufeff]/ },
  { id: 'straight-quotes', about: 'Curly quotes to plain ones', run: straightQuotes },
  { id: 'remove-accents', about: 'Café to Cafe', run: removeAccents },
  { id: 'slugify', about: 'Turn a title into the end of a link, like my-first-post', run: slugify },
  { id: 'subtitles-to-text', about: 'SRT or VTT subtitles to plain text', run: subtitlesToText, looks: /^[ \t]*(\d+:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->/m },
];
