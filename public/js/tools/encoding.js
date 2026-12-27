import { fromBase64, toBase64 } from './base64.js';
import { parseJson } from './json.js';
import { fromBytes, toBytes } from './text.js';

const toRadix = (radix, width) => text => Array.from(toBytes(text), b => b.toString(radix).padStart(width, '0')).join(' ');
const fromRadix = (radix, digits, width, name) => text => {
  const clean = text.replace(/0x|[\s:]/gi, '');
  if (!new RegExp(`^(${digits}{${width}})*$`, 'i').test(clean)) throw new Error(`This is not valid ${name}.`);
  return fromBytes((clean.match(new RegExp(`.{${width}}`, 'g')) ?? []).map(b => parseInt(b, radix)));
};

function decodeJwt(text) {
  const parts = text.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3) throw new Error('A JWT has three parts separated by dots.');
  const [header, payload] = parts.slice(0, 2).map(part => parseJson(fromBase64(part)));
  return JSON.stringify({ header, payload }, null, 2);
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// Only the entity itself reaches the parser, never the visitor's markup. The x keeps leading spaces.
const unescapeHtml = text => text.replace(/&(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi, entity =>
  new DOMParser().parseFromString('x' + entity, 'text/html').body.textContent.slice(1));

const rot13 = text => text.replace(/[a-z]/gi, c =>
  String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() < 'n' ? 13 : -13)));

export default [
  { id: 'base64-encode', about: 'Text to Base64', run: toBase64 },
  { id: 'base64-decode', about: 'Base64 to text, also the URL-safe kind', run: fromBase64, looks: /^\s*(?=[\w+/-]{8})([\w+/-]{4})+([\w+/-]{2}(==)?|[\w+/-]{3}=?)?\s*$/ },
  { id: 'url-encode', about: 'Escape text for use inside a link', run: encodeURIComponent },
  { id: 'url-decode', about: 'Turn %20 and friends back into text', run: decodeURIComponent, looks: /%[\da-f]{2}/i },
  { id: 'html-escape', about: 'Make text safe to show inside HTML', run: text => text.replace(/[&<>"']/g, c => ESCAPES[c]) },
  { id: 'html-unescape', about: 'Turn &amp; and friends back into text', run: unescapeHtml, looks: /&(#\d+|#x[\da-f]+|[a-z]+);/i },
  { id: 'hex-encode', about: 'Text to hexadecimal bytes', run: toRadix(16, 2) },
  { id: 'hex-decode', about: 'Hexadecimal bytes to text', run: fromRadix(16, '[\\da-f]', 2, 'hex'), looks: /^\s*[\da-f]{2}([\s:]?[\da-f]{2}){3,}\s*$/i },
  { id: 'binary-encode', about: 'Text to ones and zeros', run: toRadix(2, 8) },
  { id: 'binary-decode', about: 'Ones and zeros to text', run: fromRadix(2, '[01]', 8, 'binary'), looks: /^\s*[01]{8}(\s?[01]{8})*\s*$/ },
  { id: 'jwt-decode', about: 'Read a login token (JWT). Does not check its signature', run: decodeJwt, looks: /^\s*(Bearer\s+)?eyJ[\w-]+\.[\w-]+\.[\w-]*\s*$/i },
  { id: 'rot13', about: 'Shift letters by 13. Run it twice to undo', run: rot13 },
];
