import assert from 'node:assert/strict';
import test from 'node:test';
import { TOOLS } from '../public/js/tools/index.js';

const run = (id, text) => { const result = TOOLS.get(id).run(text); return result.text ?? result; };
const minified = (id, text) => run('json-minify', run(id, text));

// Keys are joined from pieces so that no scanner mistakes this file for a real leak.
const key = (...pieces) => pieces.join('');

test('hide-secrets catches each kind', () => {
  for (const [secret, label] of [
    [key('sk-', 'ant-api03-', 'a1B2c3D4e5F6g7H8i9J0'), 'API_KEY'],
    [key('sk-', 'proj-', 'a1B2c3D4e5F6g7H8i9J0'), 'API_KEY'],
    [key('gh', 'p_', 'a1B2c3D4e5F6g7H8i9J0a1B2c3D4e5F6g7H8'), 'API_KEY'],
    [key('AK', 'IA', 'IOSFODNN7EXAMPLE'), 'API_KEY'],
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl', 'TOKEN'],
    ['sara.k+news@mail.example.co.uk', 'EMAIL'],
    ['4111 1111 1111 1111', 'CARD'],
    ['۴۱۱۱۱۱۱۱۱۱۱۱۱۱۱۱', 'CARD'],
    ['IR82 0540 1026 8002 0817 9090 02', 'IBAN'],
    ['GB82WEST12345698765432', 'IBAN'],
    ['+374 91 123456', 'PHONE'],
    ['+1 (415) 555-0132', 'PHONE'],
    ['09121234567', 'PHONE'],
    ['۰۹۱۲۱۲۳۴۵۶۷', 'PHONE'],
    ['415-555-0132', 'PHONE'],
    ['0499370899', 'NATIONAL_ID'],
    ['192.168.1.20', 'IP'],
  ]) {
    assert.equal(run('hide-secrets', `before ${secret}, after`), `before [${label}_1], after`);
    assert.equal(run('hide-secrets', secret), `[${label}_1]`);
  }
  assert.equal(run('hide-secrets', key('-----BEGIN RSA ', 'PRIVATE KEY-----\nabc\n-----END RSA ', 'PRIVATE KEY-----\nok')), '[PRIVATE_KEY_1]\nok');
});

test('hide-secrets hides only the value of a setting', () => {
  assert.equal(run('hide-secrets', 'postgres://admin:hunter2@db.local/app'), 'postgres://admin:[PASSWORD_1]@db.local/app');
  assert.equal(run('hide-secrets', 'Authorization: Bearer abcdef123456'), 'Authorization: Bearer [TOKEN_1]');
  assert.equal(run('hide-secrets', '{"password": "a b\'c", "api_key":"zzzz9"}'), '{"password": "[SECRET_1]", "api_key":"[SECRET_2]"}');
  assert.equal(run('hide-secrets', 'DB_PASSWORD=hunter2\nuser=sara'), 'DB_PASSWORD=[SECRET_1]\nuser=sara');
  assert.equal(run('hide-secrets', key('api_key=sk-', 'a1B2c3D4e5F6g7H8i9J0')), 'api_key=[API_KEY_1]');
});

test('hide-secrets gives the same value the same label', () => {
  assert.equal(run('hide-secrets', 'a@x.com b@x.com a@x.com'), '[EMAIL_1] [EMAIL_2] [EMAIL_1]');
});

test('hide-secrets leaves ordinary text alone', () => {
  for (const text of [
    'Version 1.2.3, released 2026-12-27 at 10:30.', 'Order 1234567890123456 shipped.', 'It costs 1,250,000 or 12.50.',
    'const total = items.length * 3;', 'max_tokens: 4096', 'commit 3f2a9c1b7e', 'https://example.com/a?b=1', 'از ۱۲ تا ۱۵ نفر', '1766836800',
  ]) assert.equal(run('hide-secrets', text), text);
});

test('hide-secrets and extract-emails stay fast on a long line', () => {
  const start = performance.now();
  for (const text of ['a'.repeat(300_000), '1 '.repeat(150_000), 'a.'.repeat(150_000)]) {
    run('hide-secrets', text);
    assert.throws(() => run('extract-emails', text));
  }
  assert.ok(performance.now() - start < 3000);
});

test('extract-json', () => {
  assert.equal(minified('extract-json', 'Sure! See [1]:\n```json\n{"a": "x, }", "b": [1,2,],}\n```\nHope {this} helps.'), '{"a":"x, }","b":[1,2]}');
  assert.equal(minified('extract-json', 'As in [1], it is {"id": 12345678901234567890} ok'), '{"id":12345678901234567890}');
  assert.equal(minified('extract-json', 'first {"a":1} then {"b":{"c":"}"}}'), '[{"a":1},{"b":{"c":"}"}}]');
  assert.equal(minified('extract-json', 'list: [1, 2]'), '[1,2]');
  assert.throws(() => run('extract-json', 'no {json here'), /No complete JSON/);
  assert.throws(() => run('extract-json', '{'.repeat(100_000)));
});

test('extract-code', () => {
  assert.equal(run('extract-code', 'Text\n```js\nlet a;\n\nlet b;\n```\nmore `x`\n  ~~~\n  y\n  ~~~\n'), 'let a;\n\nlet b;\n\ny');
  assert.equal(run('extract-code', '````md\n```js\n1\n```\n````'), '```js\n1\n```');
  assert.equal(run('extract-code', '```\nnever closed'), 'never closed');
  assert.throws(() => run('extract-code', 'just `inline`'));
});

test('markdown-to-text', () => {
  assert.equal(run('markdown-to-text', [
    '# Title #', '', 'Some **bold**, *it*, ***both***, __b__ and ~~old~~ text with `a * b`.', '',
    '* one', '  + [x] two', '1. three', '', '> quote', '', '---', '',
    '[site](https://a.com "t") ![logo](l.png) <https://b.com>', '',
    '| a | b |', '| --- | :-: |', '| 1 | **2** |', '', '```py', '# not a title', 'x = 2 ** 3', '```',
  ].join('\n')), [
    'Title', '', 'Some bold, it, both, b and old text with a * b.', '',
    '- one', '  - two', '1. three', '', 'quote', '',
    'site (https://a.com) logo https://b.com', '',
    'a\tb', '1\t2', '', '# not a title', 'x = 2 ** 3',
  ].join('\n'));
  for (const text of ['2 * 3 * 4', 'snake_case_name', 'a < b > c', '#hashtag', 'سلام دنیا']) assert.equal(run('markdown-to-text', text), text);
  assert.equal(run('markdown-to-text', '\\*not bold\\*'), '*not bold*');
});

test('json-to-schema', () => {
  assert.deepEqual(JSON.parse(run('json-to-schema', '{"id":1,"tags":[],"rows":[{"a":1,"b":null},{"a":1.5}]}')), {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      id: { type: 'integer' },
      tags: { type: 'array', items: {} },
      rows: { type: 'array', items: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'null' } }, required: ['a'] } },
    },
    required: ['id', 'tags', 'rows'],
  });
});

test('json-to-typescript', () => {
  assert.equal(run('json-to-typescript', '{"id":1,"first-name":"x","rows":[{"a":1,"b":null},{"a":"s"}],"mixed":[1,"a"],"none":[],"empty":{}}'),
`export interface Root {
  id: number;
  "first-name": string;
  rows: RowsItem[];
  mixed: (number | string)[];
  none: unknown[];
  empty: Record<string, unknown>;
}

export interface RowsItem {
  a: number | string;
  b?: null;
}`);
  assert.equal(run('json-to-typescript', '[1,null]'), 'export type Root = (number | null)[];');
  assert.match(run('json-to-typescript', '{"a":{"x":{"y":1}},"b":{"x":{"z":1}}}'), /interface X2 /);
});
