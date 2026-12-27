// Some patterns, such as (a+)+$, can take longer than a lifetime on a short text. So the browser runs
// them in a worker, apart from the page, and stops the worker when it takes too long.

import { runRegexNow } from './regex-engine.js';
import { count, readEscapes } from './text.js';

// Milliseconds before a pattern is stopped. Honest patterns need more time on a large text.
const limitFor = text => 1500 + text.length / 1000;

let worker, ready, cancel;

function startWorker() {
  worker = new Worker(new URL('../regex-worker.js', import.meta.url), { type: 'module' });
  ready = new Promise((resolve, reject) => {
    worker.addEventListener('message', resolve, { once: true });
    worker.addEventListener('error', () => reject(new Error('The regex part of this page could not load. Reload the page.')), { once: true });
  });
}

function stopWorker() {
  worker?.terminate();
  worker = undefined;
}

async function runRegex(request) {
  if (typeof Worker === 'undefined') return runRegexNow(request); // the tests run without a browser
  cancel?.(); // the visitor typed on, so nobody waits for the previous answer
  if (!worker) startWorker();
  const current = worker;
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (settle, value) => {
      clearTimeout(timer);
      cancel = undefined;
      settle(value);
    };
    cancel = () => { stopWorker(); finish(reject, new Error('Stopped.')); };
    ready.then(() => {
      if (current !== worker) return;
      current.addEventListener('message', ({ data }) => data.error ? finish(reject, new Error(data.error)) : finish(resolve, data.result), { once: true });
      timer = setTimeout(() => {
        stopWorker();
        finish(reject, new Error('This pattern takes too long on this text, so it was stopped. Nested repeats such as (a+)+ are the usual cause.'));
      }, limitFor(request.text));
      current.postMessage(request);
    }, error => { stopWorker(); finish(reject, error); });
  });
}

const PATTERN = { name: 'pattern', label: 'Pattern', type: 'text', value: '' };
const IGNORE_CASE = { name: 'ignoreCase', label: 'Ignore capitals', type: 'check', value: false };
const ASK = 'Type a pattern above, like \\d+ for numbers.';

async function regexReplace(text, { pattern, replacement, ignoreCase }) {
  if (!pattern) return { text, tell: ASK };
  const result = await runRegex({ action: 'replace', text, pattern, ignoreCase, replacement: readEscapes(replacement) });
  return { text: result.text, tell: result.count ? `${count(result.count, 'match', 'matches')} replaced.` : 'Nothing in the text matches this pattern.' };
}

async function regexExtract(text, { pattern, ignoreCase }) {
  if (!pattern) return { text, tell: ASK };
  const result = await runRegex({ action: 'extract', text, pattern, ignoreCase });
  if (!result.count) throw new Error('Nothing in the text matches this pattern.');
  return { text: result.text, tell: `${count(result.count, 'match', 'matches')} found, repeats included.` };
}

export default [
  { id: 'regex-replace', about: 'Replace what matches a regular expression. $1 is the first ( ) group', run: regexReplace, settings: [PATTERN, { name: 'replacement', label: 'Replace with', type: 'text', value: '' }, IGNORE_CASE] },
  { id: 'regex-extract', about: 'List what matches a regular expression, or only its ( ) groups', run: regexExtract, settings: [PATTERN, IGNORE_CASE] },
];
