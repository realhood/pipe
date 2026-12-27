import { isObject, parseJson } from './json.js';
import { codeBlocks } from './markdown.js';

// Chatbots often leave a comma before a closing bracket. Text inside quotes stays untouched.
const dropExtraCommas = text => text.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, match => match === ',' ? '' : match);

function tryParse(text) {
  for (const candidate of [text, dropExtraCommas(text)]) {
    try { return { value: parseJson(candidate) }; } catch { /* try the next one */ }
  }
}

// Where the bracket that opens at `start` closes, or -1.
function closingAt(text, start) {
  let depth = 0, quoted = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if ((c === '}' || c === ']') && !--depth) return i;
  }
  return -1;
}

// shortcut: gives up after 200 brackets that never close, raise it if real texts hit that
function scan(text) {
  const found = [];
  let unclosed = 0;
  for (let i = 0; i < text.length && unclosed < 200; i++) {
    if (text[i] !== '{' && text[i] !== '[') continue;
    const end = closingAt(text, i);
    if (end < 0) { unclosed++; continue; }
    const parsed = tryParse(text.slice(i, end + 1));
    if (!parsed) continue;
    found.push(parsed.value);
    i = end;
  }
  return found;
}

export function extractJson(text) {
  const fenced = codeBlocks(text).flatMap(block => tryParse(block.text) ?? []).map(parsed => parsed.value);
  const found = fenced.length ? fenced : scan(text);
  // Source marks like [1] are valid JSON too, so they only count when nothing better is there.
  const hasObject = value => isObject(value) && (!Array.isArray(value) || value.some(hasObject));
  const objects = found.filter(hasObject);
  const values = objects.length ? objects : found;
  if (!values.length) throw new Error('No complete JSON found in this text.');
  return JSON.stringify(values.length === 1 ? values[0] : values, null, 2);
}
