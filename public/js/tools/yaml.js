// YAML by the "yaml" library. It loads only when a step needs it.

import { parseJson } from './json.js';
import { quote } from './text.js';

const load = () => import('../vendor/yaml.js');

const MISTAKES = {
  TAB_AS_INDENT: 'YAML does not allow tabs at the start of a line. Use spaces.',
  DUPLICATE_KEY: 'This name appears twice in the same group.',
  MULTILINE_IMPLICIT_KEY: 'This line is not “name: value”. A colon may be missing, or the line may need more spaces before it.',
  BLOCK_AS_IMPLICIT_KEY: 'There are two “name: value” pairs on one line. Put quotes around a value that has a colon in it.',
  BAD_INDENT: 'The spaces at the start of this line do not match the lines around it.',
};

// The library uses one code for many mistakes, so these go by its words.
const WORDS = [
  [/call stack|recursion/, 'This is nested too deeply.'],
  [/^Implicit (?:map )?keys need/, MISTAKES.MULTILINE_IMPLICIT_KEY],
  [/^Missing closing ["']/, 'This quote is never closed.'],
  [/^Unexpected .* at node end/, 'This does not belong here. A space may be missing after a dash or a colon.'],
  [/must end with a ([\]}])/, 'This list or group is never closed.'],
];

async function readDocuments(text) {
  const { parseAllDocuments } = await load();
  const documents = parseAllDocuments(text, { intAsBigInt: true, merge: true, prettyErrors: true, logLevel: 'silent' });
  for (const { errors: [error] } of documents) {
    if (!error) continue;
    const [place] = error.linePos ?? [];
    const message = MISTAKES[error.code] ?? WORDS.find(([pattern]) => pattern.test(error.message))?.[1] ?? `${error.message.split('\n')[0].replace(/ at line \d+, column \d+:?$/, '')}.`;
    throw new Error(place ? `Line ${place.line}, column ${place.col}: ${message}` : message);
  }
  return Array.from(documents);
}

const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

// Goes through all plain values once: keeps numbers as they are written, and collects what deserves a notice.
async function inspect(documents) {
  const { isCollection, visit } = await load();
  const notes = new Set();
  for (const document of documents) {
    for (const warning of document.warnings) {
      const [tag] = warning.message.match(/![^\s:]*/) ?? [];
      if (tag) notes.add(`The tag ${tag} was left out, because JSON has nothing like it.`);
    }
    visit(document, {
      Pair(_, { key }) {
        if (isCollection(key)) notes.add('A name that is itself a list or group was turned into text.');
      },
      Scalar(place, node) {
        const { source, type, value } = node;
        if (type === 'PLAIN' && /^(?:yes|no|on|off)$/i.test(source) && place !== 'key')
          notes.add(`${quote(source)} was read as text. Programs with older YAML rules read it as true or false, so quotes make it safe.`);
        if (typeof value !== 'number' && typeof value !== 'bigint') return;
        if (type === 'PLAIN' && /^[-+]?0\d+$/.test(source)) notes.add(`${source} was read as the number ${value}. To keep the zero at the start, put quotes around it.`);
        if (typeof value === 'number' && !Number.isFinite(value)) {
          notes.add(`${source} became null, because JSON has no such number.`);
          node.value = null;
        } else if (JSON.rawJSON && place !== 'key') node.value = JSON.rawJSON(JSON_NUMBER.test(source) ? source : String(value));
        else node.value = place === 'key' ? source : Number(value);
      },
    });
  }
  return [...notes];
}

async function yamlToJson(text) {
  const { isScalar } = await load();
  const documents = await readDocuments(text);
  if (!documents.length || (documents.length === 1 && !documents[0].contents)) throw new Error('There is no YAML here.');
  const notes = await inspect(documents);
  let values;
  try {
    values = documents.map(document => document.toJS());
  } catch (error) {
    if (/^Merge/.test(error.message)) throw new Error('<< merges another group into this one, but what follows it is not a group. Put quotes around << if it is only a name.');
    if (/^Excessive alias/.test(error.message)) throw new Error('This YAML repeats itself through * references too many times, so it was stopped.');
    throw error;
  }
  if (values.length === 1 && isScalar(documents[0].contents)) notes.unshift('This was read as one single value. YAML usually has lines like name: value.');
  if (values.length > 1) notes.unshift(`${values.length} documents found. They are joined in one list.`);
  return { text: JSON.stringify(values.length > 1 ? values : values[0], null, 2), tell: notes.join(' ') || undefined };
}

// Some values travel through the library as marks and are put back at the end, so they stay as written.
function useMarks(text) {
  let mark = 'pipe';
  while (text.includes(mark)) mark += 'x';
  const hidden = [];
  return {
    hide: written => `${mark}-${hidden.push(written) - 1}-`,
    show: yaml => yaml.replace(new RegExp(`${mark}-(\\d+)-`, 'g'), (_, i) => hidden[i]),
  };
}

// Text that some YAML programs refuse or misread without double quotes.
const NEEDS_QUOTES = /[\t\u007f-\u009f\u2028\u2029\ufeff]|^=$|^\s[^]*\n/;
const escapeRare = yaml => yaml.replace(/[\u007f-\u009f\u2028\u2029\ufeff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// The last line break is part of the text when the YAML ends in a | or > block.
const trimEnd = yaml => /[|>][\d+-]*(?:\n|$)/.test(yaml) ? yaml : yaml.trimEnd();

async function jsonToYaml(text) {
  const { Document, visit } = await load();
  const { hide, show } = useMarks(text);
  const swap = item => {
    if (item === '<<') return hide('"<<"'); // without quotes this means: merge another group in here
    if (JSON.isRawJSON?.(item)) return hide(item.rawJSON);
    if (Array.isArray(item)) return item.map(swap);
    return item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).map(([key, inner]) => [key === '<<' ? swap(key) : key, swap(inner)])) : item;
  };
  // Quotes also protect words such as "no", which older YAML programs read as false.
  const document = new Document(swap(parseJson(text)), { aliasDuplicateObjects: false, compat: 'yaml-1.1' });
  visit(document, {
    Scalar(place, node) {
      const isAlone = place === null && /\n/.test(node.value);
      if (isAlone || NEEDS_QUOTES.test(node.value)) node.type = 'QUOTE_DOUBLE';
    },
  });
  return trimEnd(show(escapeRare(document.toString({ lineWidth: 0 }))));
}

async function formatYaml(text) {
  const { visit } = await load();
  const documents = await readDocuments(text);
  if (!documents.length) throw new Error('There is no YAML here.');
  const { hide, show } = useMarks(text);
  for (const document of documents) visit(document, {
    Scalar(_, node) {
      if (node.type === 'PLAIN' && (typeof node.value === 'number' || typeof node.value === 'bigint')) node.value = hide(node.source);
      else if (node.value === '<<' && node.type !== 'PLAIN') Object.assign(node, { value: hide('"<<"'), type: 'PLAIN' });
    },
  });
  return trimEnd(show(documents.map(document => document.toString({ lineWidth: 0 })).join('')));
}

const looksLikeYaml = /^(?:---[ \t]*\r?\n)?(?:[ \t]*(?:#[^\n]*)?\r?\n)*[\w.-]+:(?:[ \t][^\n]*)?\r?\n[ \t]*(?:- |[\w.-]+:(?:\s|$))/;

export default [
  { id: 'yaml-to-json', about: 'YAML to JSON', run: yamlToJson, looks: looksLikeYaml },
  { id: 'json-to-yaml', about: 'JSON to YAML', run: jsonToYaml },
  { id: 'yaml-format', about: 'Tidy YAML and find mistakes. Comments stay', run: formatYaml },
];
