// A strict XML reader. It keeps comments, CDATA and quotes as they are written, and says in plain
// words what is wrong and where. Browsers have a reader too, but it loses the first and hides the second.

import { quote } from './text.js';

const NAME_START = ':A-Z_a-z\\u{C0}-\\u{D6}\\u{D8}-\\u{F6}\\u{F8}-\\u{2FF}\\u{370}-\\u{37D}\\u{37F}-\\u{1FFF}\\u{200C}\\u{200D}\\u{2070}-\\u{218F}\\u{2C00}-\\u{2FEF}\\u{3001}-\\u{D7FF}\\u{F900}-\\u{FDCF}\\u{FDF0}-\\u{FFFD}\\u{10000}-\\u{EFFFF}';
const NAME = `[${NAME_START}][${NAME_START}\\-.0-9\\u{B7}\\u{300}-\\u{36F}\\u{203F}\\u{2040}]*`;
export const isName = text => new RegExp(`^${NAME}$`, 'u').test(text);
const FORBIDDEN = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const MAX_DEPTH = 1000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const isCharacter = code => code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
const codeOf = body => body[1] === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1));

// Turns &lt; and &#1587; into characters. The reader has already checked them.
export const decode = text => text.replace(/&([^;]+);/g, (whole, body) =>
  body[0] === '#' ? String.fromCodePoint(codeOf(body)) : ENTITIES[body] ?? whole);

// Returns { nodes, hasDoctype }, where a node is
// { type: 'element', name, attributes: [{ name, raw }], children } or { type, raw } for all the rest.
export function readXml(text) {
  let i = text.startsWith('\ufeff') ? 1 : 0;
  const fail = (message, at = i) => {
    const before = text.slice(0, at).split('\n');
    throw new Error(`Line ${before.length}, column ${before.at(-1).length + 1}: ${message}`);
  };
  const lineAt = at => text.slice(0, at).split('\n').length;
  const patterns = new Map();
  const match = source => {
    if (!patterns.has(source)) patterns.set(source, new RegExp(source, 'uy'));
    const pattern = patterns.get(source);
    pattern.lastIndex = i;
    const found = pattern.exec(text);
    if (found) i += found[0].length;
    return found;
  };

  if (!text.trim()) throw new Error('There is no XML here.');
  const forbidden = text.match(FORBIDDEN);
  if (forbidden) fail('There is a character here that XML does not allow.', forbidden.index);

  const root = { type: 'root', children: [] };
  const open = [root];
  let hasDoctype = false;
  const add = node => open.at(-1).children.push(node);
  const isTop = () => open.length === 1;
  const hasRoot = () => root.children.some(node => node.type === 'element');

  // Every & must start a known entity. A document type may define more, so then they stay as they are.
  function checkEntities(raw, at) {
    for (const { 0: whole, 1: body, index } of raw.matchAll(/&([^;&<\s]*;)?/g)) {
      const name = body?.slice(0, -1);
      if (!name) fail('Write a plain & as &amp;', at + index);
      if (name[0] === '#') {
        if (!/^#(?:\d+|x[\da-fA-F]+)$/.test(name) || !isCharacter(codeOf(name))) fail(`${whole} is not a character XML allows.`, at + index);
      } else if (!isName(name)) fail('Write a plain & as &amp;', at + index);
      else if (!Object.hasOwn(ENTITIES, name) && !hasDoctype) fail(`XML does not know ${whole}. It knows only &amp; &lt; &gt; &quot; &apos; and numbers such as &#160;.`, at + index);
    }
  }

  function readAttributes(tag) {
    const attributes = [];
    for (;;) {
      const [space] = match('\\s*');
      const at = i;
      const end = match('\\/?>');
      if (end) return { attributes, isEmpty: end[0] === '/>' };
      if (i >= text.length) fail(`The tag <${tag}> is never finished with >.`);
      const name = match(NAME)?.[0];
      if (!name) fail(`This does not belong inside the tag <${tag}>.`);
      if (!space) fail('A space is missing before this attribute.', at);
      if (!match('\\s*=\\s*')) fail(`The attribute ${name} needs a value, like ${name}="…".`, at);
      const start = i;
      const raw = match('"[^"<]*"|\'[^\'<]*\'')?.[0];
      if (!raw) fail(/["']/.test(text[i] ?? '') ? 'This value is never closed, or it has a < in it. Write < as &lt;' : `Put quotes around the value of ${name}.`);
      checkEntities(raw, start);
      if (attributes.some(other => other.name === name)) fail(`The attribute ${name} appears twice in one tag.`, at);
      attributes.push({ name, raw });
    }
  }

  function readDoctype(start) {
    if (hasDoctype || hasRoot() || !isTop()) fail('A document type may appear only once, before the first tag.', start);
    if (!match(`\\s+${NAME}(?:\\s+(?:SYSTEM|PUBLIC\\s+(?:"[^"]*"|'[^']*'))\\s+(?:"[^"]*"|'[^']*'))?\\s*(?:\\[(?:"[^"]*"|'[^']*'|<!--[^]*?-->|[^\\]"'])*\\]\\s*)?>`)) fail('This document type is not finished or has a mistake.', start);
    hasDoctype = true;
    add({ type: 'doctype', raw: text.slice(start, i) });
  }

  while (i < text.length) {
    const start = i;
    if (match('<!--')) {
      if (!match('(?:(?!--)[^])*-->')) fail('This comment is never closed with -->, or it has -- in it.', start);
      add({ type: 'comment', raw: text.slice(start, i) });
    } else if (match('<!\\[CDATA\\[')) {
      if (isTop()) fail('A CDATA part must be inside a tag.', start);
      if (!match('[^]*?\\]\\]>')) fail('This CDATA part is never closed with ]]>', start);
      add({ type: 'cdata', raw: text.slice(start, i) });
    } else if (match('<!DOCTYPE')) readDoctype(start);
    else if (match('<\\?')) {
      const target = match(NAME)?.[0];
      if (!target) fail('A name is missing after <?', start);
      if (!match('(?:\\s[^]*?)?\\?>')) fail(`This <?${target} is never closed with ?>`, start);
      const raw = text.slice(start, i);
      if (target.toLowerCase() === 'xml') {
        if (text.slice(0, start).replace('\ufeff', '')) fail('<?xml … ?> must be the very first thing, with nothing before it, not even a space.', start);
        if (!/^<\?xml\s+version\s*=\s*(["'])1\.\d+\1(?:\s+encoding\s*=\s*(["'])[A-Za-z][\w.-]*\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\3)?\s*\?>$/.test(raw)) fail('This first line should look like <?xml version="1.0" encoding="UTF-8"?>', start);
      }
      add({ type: 'instruction', raw });
    } else if (match('<\\/')) {
      const name = match(NAME)?.[0];
      if (!name || !match('\\s*>')) fail('This closing tag is not finished.', start);
      if (isTop()) fail(`</${name}> closes a tag that was never opened.`, start);
      const { name: opened, start: openedAt } = open.at(-1);
      if (opened !== name) fail(`</${name}> does not match <${opened}> from line ${lineAt(openedAt)}.${/^(?:br|hr|img|input|link|meta)$/i.test(opened) ? ` This looks like HTML. In XML, write <${opened}/>.` : ''}`, start);
      open.pop();
    } else if (match('<')) {
      const name = match(NAME)?.[0];
      if (!name) fail('Write a plain < as &lt;', start);
      if (isTop() && hasRoot()) fail(`XML can have only one outermost tag, but <${name}> is a second one.`, start);
      const { attributes, isEmpty } = readAttributes(name);
      const element = { type: 'element', name, attributes, children: [], start };
      add(element);
      if (!isEmpty) open.push(element);
      if (open.length > MAX_DEPTH) fail('The tags are nested too deeply.', start);
    } else {
      const [raw] = match('[^<]+');
      const wrong = raw.indexOf(']]>');
      if (wrong >= 0) fail('Write ]]> as ]]&gt;', start + wrong);
      if (isTop() && raw.trim()) fail(hasRoot() ? 'There is text after the last tag.' : 'XML starts with a tag, not with text.', start + raw.search(/\S/));
      checkEntities(raw, start);
      if (!isTop()) add({ type: 'text', raw });
    }
  }
  if (!isTop()) {
    const { name, start } = open.at(-1);
    throw new Error(`<${name}> from line ${lineAt(start)} is never closed with </${name}>.`);
  }
  if (!hasRoot()) throw new Error('There is no tag in this XML.');
  return { nodes: root.children, hasDoctype };
}
