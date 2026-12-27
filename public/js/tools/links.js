import { count } from './text.js';

const LINK = /(?:https?:\/\/|(?<![\w@./-])www\.)[^\s<>"'“”«»]+/gi;
const EMAIL = /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// Drops punctuation that belongs to the sentence, but keeps brackets that the link itself opened.
function trimLink(link) {
  for (;;) {
    const last = link.at(-1);
    const open = { ')': '(', ']': '[', '}': '{' }[last];
    const unmatched = open && link.split(last).length > link.split(open).length;
    if (!unmatched && !/[.,;:!?*`،؛؟…]/.test(last)) return link;
    link = link.slice(0, -1);
  }
}

const findLinks = text => Array.from(text.matchAll(LINK), ([link]) => trimLink(link)).filter(link => /[^/]\.?[\p{L}\p{N}[]/u.test(link.replace(/^https?:\/\//i, '').replace(/^www\./i, '')));
const findEmails = text => text.match(EMAIL) ?? [];

// Keeps the first of each. `sameAs` says which spellings count as the same.
function unique(items, sameAs) {
  const seen = new Map();
  for (const item of items) if (!seen.has(sameAs(item))) seen.set(sameAs(item), item);
  return [...seen.values()];
}

// Makes a pair of tools: one that keeps the first of each, and a hidden one that keeps repeats.
// The page offers the other one next to the count, so nothing disappears without a word.
function extractors(id, name, about, find, sameAs = item => item) {
  const all = text => {
    const found = find(text);
    if (!found.length) throw new Error(`There is no ${name} in this text.`);
    return found;
  };
  const tell = other => text => {
    const found = find(text);
    const repeats = found.length - unique(found, sameAs).length;
    if (found.some(item => item.includes('&amp;'))) return 'This looks like HTML code: some results have &amp; in them. Put html-unescape before this step.';
    if (!repeats) return `${count(found.length, name)} found.`;
    return other.keep
      ? { text: `${count(found.length, name)} found, ${count(repeats, 'repeat')} removed.`, label: 'Keep repeats', swap: `${id}-all` }
      : { text: `${count(found.length, name)} found, and ${repeats} of them ${repeats === 1 ? 'is a repeat' : 'are repeats'}.`, label: 'Remove repeats', swap: id };
  };
  return [
    { id, about, run: text => unique(all(text), sameAs).join('\n'), tell: tell({ keep: true }) },
    { id: `${id}-all`, about: `${about}, repeats too`, hidden: true, run: text => all(text).join('\n'), tell: tell({ keep: false }) },
  ];
}

const TRACKING = /^(?:utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|igshid|mc_eid|mc_cid|_hsenc|_hsmi)(?:=|$)/i;

// Works on the text of the link, so everything else in it stays exactly as it was.
const cleanLink = link => link.replace(/\?([^#]*)/, (whole, query) => {
  const kept = query.split('&').filter(part => !TRACKING.test(part));
  if (kept.length === query.split('&').length) return whole;
  return kept.length ? `?${kept.join('&')}` : '';
});

function cleanLinks(text) {
  return text.replace(LINK, match => {
    const link = trimLink(match);
    return cleanLink(link) + match.slice(link.length);
  });
}

function tellCleaned(text) {
  const links = findLinks(text);
  if (!links.length) return 'There is no link in this text.';
  const cleaned = links.filter(link => cleanLink(link) !== link).length;
  return cleaned ? `Tracking removed from ${cleaned} of ${count(links.length, 'link')}.` : 'No known tracking found in these links.';
}

function linkToJson(text) {
  const link = text.trim();
  const found = findLinks(link);
  if (!link) throw new Error('There is no link here.');
  if (found.length > 1) throw new Error(`This takes one link at a time, but there are ${found.length}.`);
  if (/\s/.test(link)) throw new Error('This needs only the link, without spaces or other text. extract-links can find it for you.');
  if (!/^[a-z][a-z\d+.-]*:/i.test(link) || /^[\w.-]+:\d+(?:\/|$)/.test(link)) throw new Error('The start is missing. Add https:// before the link.');
  if (!URL.canParse(link)) throw new Error('This link is broken. It should look like https://example.com/page?id=1.');
  const { protocol, username, password, hostname, port, pathname, searchParams, hash } = new URL(link);
  const query = Object.fromEntries([...new Set(searchParams.keys())].map(key => {
    const values = searchParams.getAll(key);
    return [key, values.length > 1 ? values : values[0]];
  }));
  return JSON.stringify({
    protocol: protocol.slice(0, -1),
    username: username || undefined,
    password: password || undefined,
    host: hostname || undefined,
    port: port || undefined,
    path: pathname,
    query,
    fragment: hash.slice(1) || undefined,
  }, null, 2);
}

export default [
  ...extractors('extract-links', 'link', 'List every web link in the text', findLinks),
  // Capital letters make no difference in an email address.
  ...extractors('extract-emails', 'email address', 'List every email address in the text', findEmails, email => email.toLowerCase()),
  { id: 'clean-links', about: 'Remove tracking such as utm_source and fbclid from links', run: cleanLinks, tell: tellCleaned, looks: /[?&](utm_|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|igshid|mc_|_hs)/i },
  { id: 'link-to-json', about: 'Split a link into its parts', run: linkToJson, looks: /^\s*https?:\/\/\S+\?\S+\s*$/ },
];
