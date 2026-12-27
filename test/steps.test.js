import assert from 'node:assert/strict';
import test from 'node:test';
import { createStep, stepsFromHash, stepsToHash } from '../public/js/steps.js';
import { TOOLS } from '../public/js/tools/index.js';

test('links from before settings still work', () => {
  assert.deepEqual(stepsFromHash('#rot13,rot13').map(step => step.id), ['rot13', 'rot13']);
  assert.equal(stepsToHash(stepsFromHash('#rot13,sort-lines')), '#rot13,sort-lines');
  assert.deepEqual(stepsFromHash(''), []);
});

test('links keep every setting exactly', () => {
  for (const text of ['', ' ', ',', ';', ':', '=', '#', '%', '&', '\\n', 'a,b;c:d=e', '100%25', 'سلام 👩‍👧', '"<b>\'', '__proto__']) {
    const steps = [createStep('find-replace', { find: text, replacement: text, matchCase: true }), createStep('filter-lines', { action: 'remove', find: text }), createStep('split-text', { by: text, trim: false }), createStep('rot13')];
    assert.deepEqual(stepsFromHash(stepsToHash(steps)), steps, text);
    assert.deepEqual(stepsFromHash(new URL(stepsToHash(steps), 'https://pipe.aleyas.in/').hash), steps, text);
  }
});

test('a link writes only what differs from the start', () => {
  assert.equal(stepsToHash([createStep('split-text')]), '#split-text');
  assert.equal(stepsToHash([createStep('split-text', { by: ';' })]), '#split-text:by=%3B');
  assert.equal(stepsToHash([createStep('split-text', { by: '(*)' })]), '#split-text:by=%28%2A%29');
});

test('broken or hostile links are cleaned', () => {
  assert.deepEqual(stepsFromHash('#nope,rot13,__proto__,constructor:a=b').map(step => step.id), ['rot13']);
  assert.deepEqual(stepsFromHash('#filter-lines:action=explode;find=%zz;matchCase=maybe;__proto__=x;extra=1'), [createStep('filter-lines')]);
  assert.deepEqual(stepsFromHash('#rot13:x=1'), [createStep('rot13')]);
});

test('every setting has what the page needs', () => {
  for (const { id, settings = [] } of TOOLS.values()) for (const setting of settings) {
    assert.match(setting.name, /^[a-zA-Z]+$/, id);
    assert.ok(setting.label, id);
    assert.equal(typeof setting.value, setting.type === 'check' ? 'boolean' : 'string', id);
    if (setting.type === 'choice') assert.ok(setting.options.includes(setting.value), id);
  }
});
