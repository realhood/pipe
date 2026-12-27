// Writes public/offline-files.js: which files the page needs without internet, and a version that
// changes with their contents, so browsers know when to save them again. `npm test` checks it.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = new URL('../public/', import.meta.url);
export const TARGET = new URL('offline-files.js', PUBLIC);
const NOT_NEEDED = ['_headers', 'sw.js', 'offline-files.js'];

export function offlineFiles() {
  const files = readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.'))
    .map(entry => relative(fileURLToPath(PUBLIC), join(entry.parentPath, entry.name)).replaceAll(sep, '/'))
    .filter(file => !NOT_NEEDED.includes(file))
    .sort();
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update(readFileSync(new URL(file, PUBLIC)));
  const names = files.map(file => file === 'index.html' ? './' : file);
  return `// Made by \`npm run offline-files\`. Do not edit.\nself.OFFLINE = ${JSON.stringify({ version: hash.digest('hex').slice(0, 12), files: names }, null, 2)};\n`;
}

if (process.argv[1] === import.meta.filename) writeFileSync(TARGET, offlineFiles());
