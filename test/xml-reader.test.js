import assert from 'node:assert/strict';
import test from 'node:test';
import { TOOLS } from '../public/js/tools/index.js';
import { readXml } from '../public/js/tools/xml-reader.js';

const run = async (id, text) => { const result = await TOOLS.get(id).run(text); return result.text ?? result; };

test('formatting and minifying XML do not change its data', async () => {
  const text = '<?xml version="1.0"?>\n<!DOCTYPE a [<!ELEMENT a ANY>]>\n<a x="1" y=\'"\'>\n <b> one </b><b><i>two</i> words</b>\n\n<c z="&lt;"/><!-- note --><d><![CDATA[ ]]></d><?p q?></a>';
  const data = await run('xml-to-json', text);
  const tidy = await run('xml-format', text);
  assert.equal(await run('xml-to-json', tidy), data);
  assert.equal(await run('xml-to-json', await run('xml-minify', text)), data);
  assert.equal(await run('xml-format', tidy), tidy);
  assert.equal(await run('xml-minify', tidy), await run('xml-minify', text));
});

test('JSON survives a trip through XML, apart from types', async () => {
  const data = { shop: { '@id': '7', item: [{ name: 'a < b', price: '1' }, { name: '"q" & \'s\'', price: '2' }], note: 'سلام', empty: '' } };
  assert.deepEqual(JSON.parse(await run('xml-to-json', await run('json-to-xml', JSON.stringify(data)))), data);
});

test('XML names in any language are allowed, and large files are fast', () => {
  assert.equal(readXml('<سند شماره="۱"/>').nodes[0].name, 'سند');
  const start = performance.now();
  readXml(`<a>${'<b c="d">e</b>\n'.repeat(100_000)}</a>`);
  assert.ok(performance.now() - start < 3000, `${performance.now() - start}ms`);
  assert.throws(() => readXml('<a>'.repeat(5000)), /nested too deeply/);
});

test('YAML that repeats itself without end is stopped', async () => {
  const bomb = ['a: &a [x,x,x,x,x,x,x,x,x]', ...'bcdefgh'.split('').map((name, i) => `${name}: &${name} [${Array(9).fill(`*${'abcdefgh'[i]}`)}]`)].join('\n');
  await assert.rejects(run('yaml-to-json', bomb), /too many times/);
});
