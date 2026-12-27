// Everything that takes time: runs the steps, looks for suggestions, counts, and compares.
// The page calls it through runner.js, inside a worker, so that large texts never freeze the page.

import { compareTexts, foldSame, summarize } from './diff.js';
import { runSteps, suggest } from './pipeline.js';

const MAX_ROWS = 3000; // more would make the page slow, and nobody reads them
const MAX_FOLD = 2000; // longer equal parts are counted, but cannot be opened

// Code by code, because lists of all characters or words would not fit in memory for large texts.
export function measure(text) {
  let chars = text.length, words = 0, lines = 1, inWord = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 10) lines++;
    if (code >= 0xdc00 && code <= 0xdfff && i && (text.charCodeAt(i - 1) & 0xfc00) === 0xd800) chars--;
    const isSpace = code <= 32 ? code === 32 || (code >= 9 && code <= 13) : code >= 160 && /\s/.test(text[i]);
    if (!isSpace && !inWord) words++;
    inWord = !isSpace;
  }
  return { chars, words, lines };
}

async function compare(input, result, steps, { other, ignoreCase, ignoreSpaces }) {
  if (result.text === undefined) return { problem: 'Fix the failed step first.' };
  if (!input) return { problem: 'Put the first text in the Text box above.' };
  if (!other && !steps.length) return { problem: 'Paste the second text below.' };
  let names = ['Text', 'Result'], left = input, right = result.text;
  if (other) {
    const second = await runSteps(other, steps);
    if (second.text === undefined) return { problem: `The second text fails at a step. ${second.message}` };
    const after = steps.length ? ', after your steps' : '';
    [names, left, right] = [[`First text${after}`, `Second text${after}`], result.text, second.text];
  }
  const rows = compareTexts(left, right, { ignoreCase, ignoreSpaces });
  const folded = foldSame(rows);
  return {
    names,
    message: summarize(rows, left === right, ignoreCase || ignoreSpaces) + (folded.length > MAX_ROWS ? ` Only the first ${MAX_ROWS} rows are shown.` : ''),
    rows: folded.slice(0, MAX_ROWS).map(row => row.type === 'fold' ? { type: 'fold', count: row.rows.length, rows: row.rows.length > MAX_FOLD ? undefined : row.rows } : row),
  };
}

export async function runJob({ text, steps, comparing }, onStep) {
  const result = text ? await runSteps(text, steps, onStep) : { text: '', stages: [''], notices: [] };
  return {
    ...result,
    size: result.text ? measure(result.text) : undefined,
    ideas: result.text ? (await suggest(result.text)).map(tool => tool.id) : [],
    compared: comparing ? await compare(text, result, steps, comparing) : undefined,
  };
}
