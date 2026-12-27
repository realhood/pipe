import { md5 } from './md5.js';
import { toBytes } from './text.js';

const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

const hash = async (name, text) => toHex(new Uint8Array(await crypto.subtle.digest(name, toBytes(text))));
const SHA = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];

const hashAll = async text =>
  (await Promise.all(SHA.map(async name => `${name}: ${await hash(name, text)}`))).join('\n');

function crc32(text) {
  let crc = -1;
  for (const byte of toBytes(text)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (~crc >>> 0).toString(16).padStart(8, '0');
}

// Copied text often ends with a line break, and then the hash matches nobody else's.
const tell = text => /\n$/.test(text) ? 'Your text ends with a line break, and it is part of this hash.' : '';

export default [
  ...SHA.map(name => ({ id: name.toLowerCase(), about: `${name} hash of the text`, run: text => hash(name, text), tell })),
  { id: 'sha-all', about: 'All four SHA hashes at once', run: hashAll, tell },
  { id: 'md5', about: 'MD5 hash, for older systems. Not safe for security', run: text => toHex(md5(toBytes(text))), tell },
  { id: 'crc32', about: 'CRC32 checksum, for spotting damaged text', run: crc32, tell },
];
