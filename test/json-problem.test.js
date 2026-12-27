import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectJson, respaceJson } from '../public/js/tools/json-problem.js';

test('the JSON checker agrees with JSON.parse on thousands of damaged texts', () => {
  const good = '{"a": [1, -2.5e3, "x\\n\\u00e9", true, null], "b": {"c": {}}, "d": []}';
  const pieces = ['', ',', '"', '{', '}', '[', ']', ':', '\\', '0', '1', '-', '.', 'e', 'n', ' ', '\n', "'"];
  for (let i = 0; i < good.length; i++) for (const piece of pieces) for (const skip of [0, 1, 2]) {
    const text = good.slice(0, i) + piece + good.slice(i + skip);
    let valid = true;
    try { JSON.parse(text); } catch { valid = false; }
    assert.equal(inspectJson(text).problem === undefined, valid, text);
  }
});

test('respacing gives the same as JSON.parse and JSON.stringify', () => {
  let seed = 3;
  const random = limit => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % limit; };
  const make = depth => {
    const kind = random(depth > 4 ? 4 : 6);
    if (kind === 0) return random(1000) - 500;
    if (kind === 1) return ['', 'a"b', 'x\\y', 'سلام\n', '{,:}', '👩‍👧'][random(6)];
    if (kind === 2) return [true, false, null][random(3)];
    if (kind === 3) return random(100) / 8;
    if (kind === 4) return Array.from({ length: random(4) }, () => make(depth + 1));
    return Object.fromEntries(Array.from({ length: random(4) }, (_, i) => [`k${i}`, make(depth + 1)]));
  };
  for (let round = 0; round < 3000; round++) {
    const value = make(0);
    const messy = JSON.stringify(value, null, ['', ' ', '\t'][random(3)]);
    assert.equal(respaceJson(messy, '  ').text, JSON.stringify(value, null, 2));
    assert.equal(respaceJson(messy, '').text, JSON.stringify(value));
  }
});
