import { fromBase64, toBase64 } from './base64.js';
import { parseJson } from './json.js';
import { fromBytes, quote, toBytes } from './text.js';

// Works in blocks, because a list with every byte of a large file does not fit in memory.
const BLOCK = 0x8000;

function toRadix(radix, width) {
  const written = Array.from({ length: 256 }, (_, byte) => byte.toString(radix).padStart(width, '0'));
  return text => {
    const bytes = toBytes(text), blocks = [];
    for (let i = 0; i < bytes.length; i += BLOCK) blocks.push(Array.from(bytes.subarray(i, i + BLOCK), byte => written[byte]).join(' '));
    return blocks.join(' ');
  };
}

const fromRadix = (radix, wrong, width, digits, separators) => text => {
  const clean = text.replace(separators, '');
  const [found] = clean.match(wrong) ?? [];
  if (found) throw new Error(`${quote(found)} does not belong here. This takes only ${digits}.`);
  if (clean.length % width) throw new Error(`Each byte needs ${width} digits, but there are ${clean.length} digits in total. Something is missing.`);
  const bytes = new Uint8Array(clean.length / width);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.substr(i * width, width), radix);
  return fromBytes(bytes);
};

function decodeJwt(text) {
  const parts = text.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length === 5) throw new Error('This token is encrypted (JWE), so it cannot be read without its key.');
  if (parts.length !== 3) throw new Error(`A JWT has 3 parts with dots between them, but this has ${parts.length}.`);
  const [header, payload] = ['header', 'payload'].map((name, i) => {
    try {
      return parseJson(fromBase64(parts[i]));
    } catch {
      throw new Error(`The ${name} (part ${i + 1}) is damaged or not from a JWT.`);
    }
  });
  return JSON.stringify({ header, payload }, null, 2);
}

function tellJwt(_, output) {
  const seconds = JSON.parse(output).payload?.exp;
  const expiry = Number.isFinite(seconds) && Math.abs(seconds) < 1e11 ? ` It expires at ${new Date(seconds * 1000).toISOString()}.` : '';
  return `The signature was not checked, so do not trust the contents yet.${expiry}`;
}

function urlEncode(text) {
  if (!text.isWellFormed()) throw new Error('This text has half of a broken emoji in it, which cannot be encoded.');
  return encodeURIComponent(text);
}

function urlDecode(text) {
  const [broken] = text.match(/%(?![\da-f]{2}).{0,2}/i) ?? [];
  if (broken) throw new Error(`${quote(broken)} is not a code. After % come two digits or letters a to f, and a real % is written %25.`);
  try {
    return decodeURIComponent(text);
  } catch {
    throw new Error('Some of these % codes do not form a letter. The text may be cut off, or not in UTF-8.');
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
async function unescapeHtml(text) {
  const { NAMED, REPLACED } = await import('../vendor/entities.js'); // 30 KB, so only when needed
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z][a-z\d]*));/gi, (whole, decimal, hex, name) => {
    if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : whole;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    if (Object.hasOwn(REPLACED, code)) return REPLACED[code];
    return code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code);
  });
}

const rot13 = text => text.replace(/[a-z]/gi, c =>
  String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() < 'n' ? 13 : -13)));

export default [
  { id: 'base64-encode', about: 'Text to Base64', run: toBase64 },
  { id: 'base64-decode', about: 'Base64 to text, also the URL-safe kind', run: fromBase64, looks: /^\s*(?=[\w+/-]{8})([\w+/-]{4})+([\w+/-]{2}(==)?|[\w+/-]{3}=?)?\s*$/ },
  { id: 'url-encode', about: 'Escape text for use inside a link', run: urlEncode },
  { id: 'url-decode', about: 'Turn %20 and friends back into text', run: urlDecode, tell: text => text.includes('+') ? 'Every + stayed a +. In data from a web form, + means a space.' : '', looks: /%[\da-f]{2}/i },
  { id: 'html-escape', about: 'Make text safe to show inside HTML', run: text => text.replace(/[&<>"']/g, c => ESCAPES[c]) },
  { id: 'html-unescape', about: 'Turn &amp; and friends back into text', run: unescapeHtml, looks: /&(#\d+|#x[\da-f]+|[a-z]+);/i },
  { id: 'hex-encode', about: 'Text to hexadecimal bytes', run: toRadix(16, 2) },
  { id: 'hex-decode', about: 'Hexadecimal bytes to text', run: fromRadix(16, /[^\da-f]/iu, 2, 'the digits 0 to 9 and a to f', /0x|\\x|[\s:,]/gi), looks: /^\s*[\da-f]{2}([\s:]?[\da-f]{2}){3,}\s*$/i },
  { id: 'binary-encode', about: 'Text to ones and zeros', run: toRadix(2, 8) },
  { id: 'binary-decode', about: 'Ones and zeros to text', run: fromRadix(2, /[^01]/u, 8, '0 and 1', /0b|[\s,]/gi), looks: /^\s*[01]{8}(\s?[01]{8})*\s*$/ },
  { id: 'jwt-decode', about: 'Read a login token (JWT)', run: decodeJwt, tell: tellJwt, looks: /^\s*(Bearer\s+)?eyJ[\w-]+\.[\w-]+\.[\w-]*\s*$/i },
  { id: 'rot13', about: 'Shift letters by 13. Run it twice to undo', run: rot13 },
];
