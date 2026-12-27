import { convertColor } from './color.js';
import { explainCron } from './cron.js';
import { curlToFetch } from './curl.js';
import { jsonToSchema, jsonToTypescript } from './json-types.js';
import { tellRepeated } from './json-problem.js';
import { count, eachLine, lines } from './text.js';

function linesToSqlList(text) {
  const values = lines(text).map(line => line.trim()).filter(Boolean);
  if (!values.length) throw new Error('This needs one value per line.');
  // Numbers stay bare only when all of them are, and codes like 007 keep their quotes.
  const bare = values.every(value => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(value));
  return `(${values.map(value => bare ? value : `'${value.replaceAll("'", "''")}'`).join(', ')})`;
}

function tellSqlList(text) {
  const values = lines(text).map(line => line.trim()).filter(Boolean);
  if (values.length === 1) return 'There is only one line. This takes one value per line.';
  const repeats = values.length - new Set(values).size;
  return repeats ? `${count(repeats, 'repeat')} in this list. Put unique-lines before this step to remove ${repeats === 1 ? 'it' : 'them'}.` : '';
}

// Terminal color and cursor codes, also when the invisible first character was written out as \x1b or \033.
const TERMINAL_CODES = /(?:\x1b|\\x1b|\\u001b|\\033|\\e)\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\^_]/gi;

export default [
  { id: 'json-to-typescript', about: 'Types from a sample JSON reply', run: jsonToTypescript, tell: tellRepeated },
  { id: 'json-to-schema', about: 'JSON Schema from a sample, for structured AI output', run: jsonToSchema, tell: tellRepeated },
  { id: 'curl-to-fetch', about: 'curl command to JavaScript', run: curlToFetch, looks: /^\s*(\$\s+)?curl\s/ },
  { id: 'lines-to-sql-list', about: "One value per line to ('a', 'b') for SQL", run: linesToSqlList, tell: tellSqlList },
  { id: 'strip-colors', about: 'Remove color codes from a copied terminal log', run: text => text.replace(TERMINAL_CODES, ''), looks: /\x1b\[|\\(x1b|u001b|033)\[/i },
  { id: 'explain-cron', about: 'Say in words when a cron job runs', run: eachLine(explainCron), looks: /^[ \t]{0,20}(?=[^\n]{0,200}\*)(?:[\d*\/,-]{1,60}[ \t]{1,20}){4}[\w*\/,-]{1,60}\s*$/ },
  { id: 'convert-color', about: 'Color to hex, RGB, HSL and OKLCH', run: eachLine(convertColor), looks: /^\s*(#[\da-f]{6}|(rgb|hsl|oklch)a?\([^()]*\))\s*$/i },
];
