import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { offlineFiles, TARGET } from '../scripts/offline-files.mjs';

const PUBLIC = new URL('../public/', import.meta.url);
const read = file => readFileSync(new URL(file, PUBLIC), 'utf8');

test('the list of offline files is up to date', () => {
  assert.equal(readFileSync(TARGET, 'utf8'), offlineFiles(), 'Run: npm run offline-files');
});

test('every icon in the manifest exists', () => {
  for (const { src } of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(existsSync(new URL(src, PUBLIC)), src);
});

test('the page and the headers have the same security rules', () => {
  const [, page] = read('index.html').match(/Content-Security-Policy" content="([^"]+)"/);
  const [, header] = read('_headers').match(/\/\*\n {2}Content-Security-Policy: (.+)/);
  assert.equal(header, `${page}; frame-ancestors 'none'`); // a page cannot set frame-ancestors itself
});
