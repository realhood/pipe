// Finds the first mistake in JSON and says it in plain words. Browsers word their own errors
// differently, and Safari does not say where the mistake is. It also finds repeated names,
// because JSON.parse keeps only the last one without a warning.

import { quote } from './text.js';

const SPACE = /[ \t\r\n]*/y;
// Written so that every letter can match in only one way. A shorter form froze on a long unclosed quote.
const STRING = /"[^"\\\x00-\x1f]*(?:\\(?:["\\/bfnrt]|u[\da-fA-F]{4})[^"\\\x00-\x1f]*)*"/y;
const WORD = /[^\s,:{}[\]"]+/y;
const LITERAL = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/;
const MAX_DEPTH = 500;

class Problem extends Error {
  constructor(message, at) {
    super(message);
    this.at = at;
  }
}

function wordProblem(word) {
  if (/^['‘’`]/.test(word)) return 'JSON needs double quotes ("), not single ones.';
  if (/^[“”„]/.test(word)) return 'These are curly quotes. Put straight-quotes before this step.';
  if (/^(?:\/\/|\/\*|#)/.test(word)) return 'JSON cannot contain comments.';
  if (/^(?:True|False|None)$/.test(word)) return `${word} is Python. JSON writes ${{ True: 'true', False: 'false', None: 'null' }[word]}.`;
  if (/^(?:undefined|NaN|-?Infinity)$/.test(word)) return `JSON has no ${word}. Use null.`;
  if (/^[\u00a0\u200b-\u200f\u2060\ufeff]/.test(word)) return 'There is an invisible character here. Put remove-hidden before this step.';
  if (/^[-+.\d]/.test(word)) return `${quote(word)} is not a number JSON allows.`;
  return `${quote(word)} needs double quotes around it.`;
}

export function inspectJson(text) {
  const repeated = new Set();
  let i = 0;

  const match = pattern => {
    pattern.lastIndex = i;
    const found = pattern.exec(text)?.[0];
    if (found !== undefined) i += found.length;
    return found;
  };
  const fail = (message, at = i) => { throw new Problem(message, at); };

  function string() {
    const start = i;
    const found = match(STRING);
    if (found !== undefined) return found;
    for (i++; i < text.length && text[i] !== '"'; i++) {
      if (text[i] === '\n' || text[i] === '\r') fail('This text in quotes is not closed before the line ends.', start);
      if (text[i] < ' ') fail('There is a tab or control character inside quotes. Write a tab as \\t.');
      if (text[i] === '\\' && !/^\\(?:["\\/bfnrt]|u[\da-f]{4})/i.test(text.slice(i, i + 6))) fail('A backslash here needs to be doubled: \\\\.');
      if (text[i] === '\\') i++;
    }
    return fail('This quote is never closed.', start);
  }

  // Reads the inside of { } or [ ], where `item` reads one entry.
  function group(close, item) {
    const start = i;
    i++;
    match(SPACE);
    if (text[i] === close) { i++; return; }
    for (;;) {
      item();
      match(SPACE);
      if (text[i] === close) { i++; return; }
      if (i >= text.length) fail(`This ${text[start]} is never closed. The JSON may be cut off.`, start);
      if (text[i] !== ',') fail(/[}\]]/.test(text[i]) ? `This should be ${close}, to match the ${text[start]} before it.` : 'A comma is missing before this.');
      const comma = i;
      i++;
      match(SPACE);
      if (text[i] === close) fail(`Remove this comma. Nothing comes after it before the ${close}.`, comma);
    }
  }

  function value(depth) {
    match(SPACE);
    if (depth > MAX_DEPTH) fail('This is nested too deeply to check.');
    if (i >= text.length) fail('The JSON stops here, but a value is missing.');
    if (text[i] === '"') string();
    else if (text[i] === '[') group(']', () => value(depth + 1));
    else if (text[i] === '{') {
      const names = new Set();
      group('}', () => {
        if (i >= text.length) fail('The JSON stops here. It may be cut off.');
        if (text[i] !== '"') {
          const at = i;
          const word = match(WORD);
          fail(word ? wordProblem(word) : `A name in double quotes should come here, not ${text[i]}`, at);
        }
        const name = string();
        if (names.has(name)) repeated.add(name);
        names.add(name);
        match(SPACE);
        if (text[i] !== ':') fail(`A colon (:) is missing after ${quote(name)}.`);
        i++;
        value(depth + 1);
      });
    } else {
      const at = i;
      const word = match(WORD);
      if (!word) fail(`A value should come here, not ${text[i]}`);
      if (!LITERAL.test(word)) fail(wordProblem(word), at);
    }
  }

  try {
    if (!text.trim()) fail('There is no JSON here.', 0);
    value(0);
    match(SPACE);
    if (i < text.length) {
      const at = i;
      const word = match(WORD);
      fail(/^(?:\/\/|\/\*|#)/.test(word) ? wordProblem(word) : 'The JSON ends before this. If every line is its own JSON, use lines-to-json.', at);
    }
    return { repeated: [...repeated] };
  } catch (problem) {
    if (!(problem instanceof Problem)) throw problem;
    const before = text.slice(0, problem.at).split('\n');
    return {
      repeated: [...repeated],
      problem: text.trim() ? `Line ${before.length}, column ${before.at(-1).length + 1}: ${problem.message}` : problem.message,
    };
  }
}

// For tools that read JSON: repeated names lose data, so the page says so.
export function tellRepeated(text) {
  const { repeated } = inspectJson(text);
  return repeated.length ? `${repeated.slice(0, 3).join(', ')} appears more than once in the same object. Only the last one is kept.` : '';
}
