import assert from 'node:assert/strict';
import test from 'node:test';
import { isSaved, removePipeline, savedPipelines, savePipeline } from '../public/js/saved.js';

const useStorage = storage => Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
const memory = (value = null) => ({ value, getItem() { return this.value; }, setItem(_, text) { this.value = text; } });

test('pipelines are saved, replaced in place and removed', () => {
  useStorage(memory());
  assert.deepEqual(savedPipelines(), []);
  assert.ok(savePipeline('one', '#rot13'));
  savePipeline('دو', '#split-text:by=%3B');
  savePipeline('one', '#uppercase');
  assert.deepEqual(savedPipelines(), [{ name: 'one', steps: '#uppercase' }, { name: 'دو', steps: '#split-text:by=%3B' }]);
  assert.ok(isSaved('one'));
  removePipeline('one');
  assert.deepEqual(savedPipelines().map(item => item.name), ['دو']);
});

test('damaged or blocked storage does not break the page', () => {
  for (const text of ['{', '5', 'null', '[1, null, {"name": 2}]']) {
    useStorage(memory(text));
    assert.deepEqual(savedPipelines(), []);
  }
  useStorage({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  assert.deepEqual(savedPipelines(), []);
  assert.equal(savePipeline('a', '#rot13'), false);
});
