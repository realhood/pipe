import { isObject, parseJson } from './json.js';
import { quote } from './text.js';
import { decode, isName, readXml } from './xml-reader.js';

const openTag = ({ name, attributes }, end) => `<${name}${attributes.map(attribute => ` ${attribute.name}=${attribute.raw}`).join('')}${end}`;

const isBlank = node => node.type === 'text' && !node.raw.trim();
const hasWords = node => node.children.some(child => (child.type === 'text' && child.raw.trim()) || child.type === 'cdata');
const keepsSpaces = node => node.attributes.some(({ name, raw }) => name === 'xml:space' && raw.slice(1, -1) === 'preserve');

// Writes a node exactly as it was. Used where spaces are part of the text.
function writeAsIs(node) {
  if (node.type !== 'element') return node.raw;
  if (!node.children.length) return openTag(node, '/>');
  return `${openTag(node, '>')}${node.children.map(writeAsIs).join('')}</${node.name}>`;
}

function writeTidy(node, indent) {
  // Between words, a line break would add a space to the text, so such parts stay as they are.
  if (node.type !== 'element' || hasWords(node) || keepsSpaces(node)) return indent + writeAsIs(node);
  const children = node.children.filter(child => !isBlank(child));
  if (!children.length) return indent + openTag(node, '/>');
  return [indent + openTag(node, '>'), ...children.map(child => writeTidy(child, `${indent}  `)), `${indent}</${node.name}>`].join('\n');
}

function writeSmall(node) {
  if (node.type !== 'element' || hasWords(node) || keepsSpaces(node)) return writeAsIs(node);
  const children = node.children.filter(child => !isBlank(child));
  if (!children.length) return openTag(node, '/>');
  return `${openTag(node, '>')}${children.map(writeSmall).join('')}</${node.name}>`;
}

const formatXml = text => readXml(text).nodes.map(node => writeTidy(node, '')).join('\n');
const minifyXml = text => readXml(text).nodes.map(writeSmall).join('');

function xmlToJson(text) {
  const { nodes, hasDoctype } = readXml(text);
  const notes = new Set(['All values are text, because XML does not say which ones are numbers.']);
  const read = raw => {
    if (hasDoctype && /&(?!(?:amp|lt|gt|quot|apos|#\w+);)/.test(raw)) throw new Error(`${raw.match(/&(?!(?:amp|lt|gt|quot|apos|#\w+);)[^;]+;/)[0]} is defined in the document type, which is not read here for safety. Replace it first.`);
    return decode(raw);
  };

  function toValue({ attributes, children }) {
    if (children.some(child => child.type === 'comment' || child.type === 'instruction')) notes.add('Comments were left out.');
    const elements = children.filter(child => child.type === 'element');
    const words = children.flatMap(child => child.type === 'text' ? [read(child.raw)] : child.type === 'cdata' ? [child.raw.slice(9, -3)] : []).join('');
    if (!attributes.length && !elements.length) return words;
    const groups = new Map(attributes.map(({ name, raw }) => [`@${name}`, read(raw.slice(1, -1)).replace(/[\t\n\r]/g, ' ')]));
    for (const element of elements) {
      const value = toValue(element);
      if (groups.has(element.name)) groups.get(element.name).push(value);
      else groups.set(element.name, [value]);
    }
    const entries = Array.from(groups, ([name, value]) => [name, Array.isArray(value) && value.length === 1 ? value[0] : value]);
    if (words.trim()) {
      entries.push(['#text', elements.length ? words.trim() : words]);
      if (elements.length) notes.add('Text between tags was joined under "#text", so its place is lost.');
    }
    return Object.fromEntries(entries);
  }

  if (nodes.some(node => node.type === 'comment')) notes.add('Comments were left out.');
  const root = nodes.find(node => node.type === 'element');
  return { text: JSON.stringify({ [root.name]: toValue(root) }, null, 2), tell: [...notes].join(' ') };
}

const escapeText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
const escapeAttribute = text => escapeText(text).replace(/"/g, '&quot;').replace(/\t/g, '&#9;').replace(/\n/g, '&#10;');
const FORBIDDEN = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

function jsonToXml(text) {
  const data = parseJson(text);
  const notes = new Set();
  const plain = value => {
    const string = value === null ? '' : JSON.isRawJSON?.(value) ? value.rawJSON : String(value);
    if (FORBIDDEN.test(string)) notes.add('Control characters were removed, because XML does not allow them.');
    return string.replace(FORBIDDEN, '');
  };
  const nameFor = key => {
    if (isName(key) && !/^xml/i.test(key)) return key;
    const name = key.replace(/[^\p{L}\p{N}_.:-]/gu, '_').replace(/^(?=[^\p{L}_]|xml|$)/iu, '_');
    if (/^xml:/.test(key) && isName(key)) return key;
    notes.add(`XML does not allow the name ${quote(key)}, so it became ${isName(name) ? name : '_'}.`);
    return isName(name) ? name : '_';
  };

  function write(key, value, indent) {
    const name = nameFor(key);
    if (Array.isArray(value)) {
      if (!value.length) notes.add(`Empty lists were left out, because XML cannot show them.`);
      // A list inside a list has no name of its own.
      return value.flatMap(item => Array.isArray(item) ? write(key, { item }, indent) : write(key, item, indent));
    }
    if (!isObject(value)) {
      const string = plain(value);
      return [`${indent}<${name}${string ? `>${escapeText(string)}</${name}` : '/'}>`];
    }
    const entries = Object.entries(value);
    const isAttribute = ([inner, item]) => /^@./.test(inner) && !isObject(item);
    const attributes = entries.filter(isAttribute).map(([inner, item]) => ` ${nameFor(inner.slice(1))}="${escapeAttribute(plain(item))}"`).join('');
    const words = '#text' in value && !isObject(value['#text']) ? plain(value['#text']) : '';
    const children = entries.filter(entry => !isAttribute(entry) && !(entry[0] === '#text' && !isObject(entry[1])));
    if (words) {
      // On one line, because line breaks would become part of the text.
      const inside = children.flatMap(([inner, item]) => write(inner, item, '')).join('');
      return [`${indent}<${name}${attributes}>${escapeText(words)}${inside}</${name}>`];
    }
    const lines = children.flatMap(([inner, item]) => write(inner, item, `${indent}  `));
    return lines.length ? [`${indent}<${name}${attributes}>`, ...lines, `${indent}</${name}>`] : [`${indent}<${name}${attributes}/>`];
  }

  const entries = isObject(data) && !Array.isArray(data) ? Object.entries(data) : [];
  const [only] = entries;
  const hasRoot = entries.length === 1 && !Array.isArray(only[1]) && !/^[@#]/.test(only[0]);
  if (!hasRoot) notes.add('XML needs one outermost tag, so everything was put inside <root>.');
  const lines = hasRoot ? write(only[0], only[1], '') : write('root', Array.isArray(data) ? { item: data } : data, '');
  return { text: `<?xml version="1.0" encoding="UTF-8"?>\n${lines.join('\n')}`, tell: [...notes].join(' ') || undefined };
}

export default [
  { id: 'xml-format', about: 'Indent XML and find mistakes. Comments stay', run: formatXml, looks: /^\s*<(?:\?xml\s|([A-Za-z_][\w.:-]*)[^>]*>[^]*<\/\1\s*>\s*$)/ },
  { id: 'xml-minify', about: 'Remove the spaces between XML tags', run: minifyXml },
  { id: 'xml-to-json', about: 'XML to JSON. Attributes get an @ before their name', run: xmlToJson, looks: /^\s*<\?xml\s/ },
  { id: 'json-to-xml', about: 'JSON to XML. Names with @ become attributes', run: jsonToXml },
];
