import assert from 'node:assert/strict';
import test from 'node:test';
import { runSteps, search, stepsFromHash, stepsToHash, suggest } from '../public/js/pipeline.js';
import { GROUPS, TOOLS } from '../public/js/tools/index.js';

const run = (id, text) => TOOLS.get(id).run(text);
const fails = (id, text) => assert.throws(() => run(id, text), Error, `${id} should reject ${text}`);
const suggested = async text => (await suggest(text)).map(tool => tool.id);
const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2ln';

test('encodings survive a round trip', async () => {
  for (const text of ['', 'hello', 'سلام دنیا، می‌خواهم', '👩‍👩‍👧 café\n\ttab', '\uFEFFbom'])
    for (const kind of ['base64', 'url', 'hex', 'binary'])
      assert.equal(run(`${kind}-decode`, run(`${kind}-encode`, text)), text, `${kind} ${text}`);
  assert.equal(run('rot13', run('rot13', 'Hello, Zoë')), 'Hello, Zoë');
  assert.equal(run('base64-decode', '2LPZhNin2YU'), 'سلام');
  fails('base64-decode', '/////w==');
  fails('base64-decode', 'a*b');
  fails('hex-decode', 'abc');
  assert.equal(run('html-escape', `<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});

test('hashes match known values', async () => {
  assert.equal(await run('sha-1', 'abc'), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(await run('sha-256', ''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(await run('sha-256', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal((await run('sha-all', 'abc')).split('\n').length, 4);
});

test('JSON and CSV', async () => {
  assert.equal(run('json-minify', '{ "id": 12345678901234567890, "n": 1.0 }'), '{"id":12345678901234567890,"n":1.0}');
  fails('json-format', '{a}');
  const csv = 'name,note\nSara,"a, ""b""\nc"\nAli,';
  assert.deepEqual(JSON.parse(run('csv-to-json', csv)), [{ name: 'Sara', note: 'a, "b"\nc' }, { name: 'Ali', note: '' }]);
  assert.equal(run('json-to-csv', run('csv-to-json', csv)), csv);
  assert.equal(run('json-to-csv', '[{"id":12345678901234567890,"x":null},{"y":{"z":1}}]'), 'id,x,y\n12345678901234567890,,\n,,"{""z"":1}"');
  fails('json-to-csv', '[1]');
  fails('csv-to-json', 'a,a\n1,2');
  fails('csv-to-json', 'a\n1,2');
  fails('csv-to-json', 'a\n"1');
});

test('JWT', async () => {
  assert.deepEqual(JSON.parse(run('jwt-decode', jwt)), { header: { alg: 'HS256' }, payload: { sub: '123' } });
  fails('jwt-decode', 'a.b');
});

test('letter case and sorting', async () => {
  assert.equal(run('snake-case', 'parseHTMLText now\nuser-id 2'), 'parse_html_text_now\nuser_id_2');
  assert.equal(run('camel-case', 'Hello big world'), 'helloBigWorld');
  assert.equal(run('pascal-case', 'hello_world'), 'HelloWorld');
  assert.equal(run('title-case', "DON'T stop élan"), "Don't Stop Élan");
  assert.equal(run('sort-lines', 'a10\na2\r\na1'), 'a1\na2\na10');
});

test('links and hidden characters', async () => {
  assert.equal(run('extract-links', 'See https://a.com/x?y=1. And (https://b.org).'), 'https://a.com/x?y=1\nhttps://b.org');
  fails('extract-emails', 'none');
  assert.equal(run('clean-links', 'https://a.com/?q=a%20b&utm_source=x#top and https://b.com/?q=a%20b'), 'https://a.com/?q=a%20b#top and https://b.com/?q=a%20b');
  assert.equal(run('show-hidden', 'a\u200bb'), 'a[U+200B]b');
});

test('dates', async () => {
  assert.equal(run('unix-to-date', '0\n1766836800\n1766836800000'), '1970-01-01T00:00:00.000Z\n2025-12-27T12:00:00.000Z\n2025-12-27T12:00:00.000Z');
  assert.equal(run('date-to-unix', '2025-12-27T12:00:00Z'), '1766836800');
  fails('unix-to-date', 'soon');
  assert.equal(run('gregorian-to-persian', 'Today: 2026/12/27.'), 'Today: 1405-10-06.');
  assert.equal(run('persian-to-gregorian', '۱۴۰۴/۱/۱ 1403-12-30'), '2025-03-21 2025-03-20');
  fails('gregorian-to-persian', '2026-02-30');
  fails('persian-to-gregorian', '1404-12-30');
  for (let time = Date.UTC(1950, 0, 1); time < Date.UTC(2060, 0, 1); time += 86400000) {
    const date = new Date(time).toISOString().slice(0, 10);
    assert.equal(run('persian-to-gregorian', run('gregorian-to-persian', date)), date);
  }
  assert.equal(run('fix-persian-letters', 'كتابي'), 'کتابی');
  assert.equal(run('digits-to-persian', '1٢۳'), '۱۲۳');
  assert.equal(run('digits-to-latin', '۱٢3'), '123');
});

test('suggestions', async () => {
  assert.deepEqual(await suggested(jwt), ['jwt-decode']);
  assert.deepEqual(await suggested('aGVsbG8gd29ybGQ='), ['base64-decode']);
  assert.deepEqual(await suggested('{"a":1}'), ['json-format']);
  assert.deepEqual(await suggested('Just a normal sentence.'), []);
  assert.deepEqual(await suggested('password'), []);
  assert.deepEqual(await suggested('1405-10-06'), ['persian-to-gregorian']);
});

test('steps run in order and stop at the first failure', async () => {
  assert.deepEqual(await runSteps('YiBh', ['base64-decode', 'uppercase']), { text: 'B A', stages: ['YiBh', 'b a', 'B A'], notices: [] });
  const result = await runSteps('hello', ['uppercase', 'json-format', 'sha-1']);
  assert.equal(result.failed, 1);
  assert.deepEqual(result.stages, ['hello', 'HELLO']);
  assert.match(result.message, /^json-format: /);
});

test('links keep the steps and drop unknown ones', () => {
  assert.deepEqual(stepsFromHash(stepsToHash(['rot13', 'rot13'])), ['rot13', 'rot13']);
  assert.deepEqual(stepsFromHash('#nope,rot13,__proto__'), ['rot13']);
  assert.deepEqual(stepsFromHash(''), []);
});

test('search finds tools by name and description', () => {
  const ids = query => search(query).map(tool => tool.id);
  assert.equal(ids('base64 dec')[0], 'base64-decode');
  assert.equal(ids('decode')[0], 'base64-decode');
  assert.deepEqual(ids('tracking'), ['clean-links']);
  assert.equal(ids('').length, [...TOOLS.values()].filter(tool => !tool.hidden).length);
  assert.deepEqual(ids('zzz'), []);
});

test('every tool has its own id', () => {
  assert.equal(TOOLS.size, Object.values(GROUPS).flat().length);
});
