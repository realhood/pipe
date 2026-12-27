import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectJson } from '../public/js/tools/json-problem.js';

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
