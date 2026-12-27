import { toBytes } from './text.js';

const hash = async (name, text) =>
  Array.from(new Uint8Array(await crypto.subtle.digest(name, toBytes(text))), b => b.toString(16).padStart(2, '0')).join('');
const SHA = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];

const hashAll = async text =>
  (await Promise.all(SHA.map(async name => `${name}: ${await hash(name, text)}`))).join('\n');

export default [
  ...SHA.map(name => ({ id: name.toLowerCase(), about: `${name} hash of the text`, run: text => hash(name, text) })),
  { id: 'sha-all', about: 'All four SHA hashes at once', run: hashAll },
];
