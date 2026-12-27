import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import test from 'node:test';
import { crc32 } from 'node:zlib';
import { TOOLS } from '../public/js/tools/index.js';
import { md5 } from '../public/js/tools/md5.js';

const run = (id, text) => { const result = TOOLS.get(id).run(text); return result.text ?? result; };
const fails = (id, text) => assert.throws(() => run(id, text), Error, `${id} should reject ${text}`);

test('MD5 and CRC32 match Node for every length around the block size', () => {
  assert.equal(run('md5', ''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(run('crc32', '123456789'), 'cbf43926');
  for (let length = 0; length < 200; length++) {
    const bytes = randomBytes(length);
    assert.equal(Buffer.from(md5(bytes)).toString('hex'), createHash('md5').update(bytes).digest('hex'));
    const text = bytes.toString('base64');
    assert.equal(run('crc32', text), crc32(text).toString(16).padStart(8, '0'));
  }
});

test('JSON keys and JSON Lines', () => {
  assert.equal(run('json-minify', run('json-sort-keys', '{"b":1.0,"a":[{"d":null,"c":12345678901234567890}]}')),
    '{"a":[{"c":12345678901234567890,"d":null}],"b":1.0}');
  assert.equal(run('json-to-lines', '[{"a":1}, "x", null]'), '{"a":1}\n"x"\nnull');
  assert.equal(run('json-minify', run('lines-to-json', '{"a":1}\r\n\n2\n')), '[{"a":1},2]');
  fails('json-to-lines', '{"a":1}');
  assert.throws(() => run('lines-to-json', '1\n{'), /Line 2/);
});

test('tables', () => {
  const csv = 'name,note\nSara,"a|b, ""c""\nd"\nAli,';
  const markdown = '| name | note |\n| --- | --- |\n| Sara | a\\|b, "c"<br>d |\n| Ali |  |';
  assert.equal(run('csv-to-markdown', csv), markdown);
  assert.equal(run('markdown-to-csv', markdown), csv);
  assert.equal(run('markdown-to-csv', 'a | b\n:-- | --:\n1 | 2'), 'a,b\n1,2');
  assert.equal(run('tsv-to-csv', run('csv-to-tsv', csv)), csv);
  assert.equal(run('csv-to-tsv', 'a,"b\tc"\n"d,e",f'), 'a\t"b\tc"\nd,e\tf');
  fails('markdown-to-csv', 'just text');
  fails('markdown-to-csv', '| a |\n| - |\n| 1 | 2 |');
});

test('links', () => {
  assert.deepEqual(JSON.parse(run('link-to-json', ' https://a.com:8080/x%20y?q=1&t=a&t=b&__proto__=z#top ')), JSON.parse(
    '{"protocol":"https","host":"a.com","port":"8080","path":"/x%20y","query":{"q":"1","t":["a","b"],"__proto__":"z"},"fragment":"top"}'));
  fails('link-to-json', 'a.com');
});

test('cleaning', () => {
  assert.equal(run('remove-hidden', '\ufeffa\u200bb\u00a0می\u200cخواهم 👩\u200d👧'), 'ab می\u200cخواهم 👩\u200d👧');
  assert.equal(run('straight-quotes', '“It’s” «ok»'), '"It\'s" «ok»');
  assert.equal(run('remove-accents', 'Crème Brûlée e\u0301 Łódź straße Ærø'), 'Creme Brulee e Lodz strasse AEro');
  assert.equal(run('remove-accents', 'آب أ й ё'), 'آب أ й ё');
  assert.equal(run('slugify', "Don't Stop: Élan & Co!\nسلام دنیا"), 'dont-stop-elan-co\nسلام-دنیا');
});

test('numbers', () => {
  assert.equal(run('number-to-hex', '255\n\n-16\n12345678901234567890'), 'ff\n\n-10\nab54a98ceb1f0ad2');
  assert.equal(run('hex-to-number', '0xFF\nab54a98ceb1f0ad2'), '255\n12345678901234567890');
  assert.equal(run('binary-to-number', run('number-to-binary', '۵')), '5');
  fails('number-to-hex', '1.5');
  fails('binary-to-number', '102');
});

test('Persian numbers in words', () => {
  for (const [number, words] of [
    ['0', 'صفر'], ['11', 'یازده'], ['20', 'بیست'], ['100', 'صد'], ['۱۲۳', 'صد و بیست و سه'],
    ['1000', 'هزار'], ['1405', 'هزار و چهارصد و پنج'], ['21000', 'بیست و یک هزار'],
    ['-1,000,001', 'منفی یک میلیون و یک'], ['2000000000000', 'دو تریلیون'],
  ]) assert.equal(run('number-to-words', number), words);
  fails('number-to-words', '1.5');
  fails('number-to-words', '1234567890123456');
});

test('text typed with the wrong keyboard', () => {
  assert.equal(run('keyboard-to-persian', 'sghl nkdh'), 'سلام دنیا');
  assert.equal(run('keyboard-to-persian', 'ld;kl'), 'میکنم');
  assert.equal(run('keyboard-to-english', 'اثممخ صخقمی'), 'hello world');
  const keys = 'qwertyuiop[]asdfghjkl;\'zxcvbnm,1234567890 QWERTYUASDFGHJKL"ZXCVBNM?';
  assert.equal(run('keyboard-to-english', run('keyboard-to-persian', keys)), keys);
});

test('checks', () => {
  const ok = (id, number) => assert.match(run(id, number), /: well formed$/);
  const bad = (id, number) => assert.match(run(id, number), /: not valid, /);
  for (const id of ['0499370899', '0790419904', '0084575948', '۰۴۹۹۳۷۰۸۹۹', '049-937089-9']) ok('check-national-id', id);
  for (const id of ['0499370898', '1111111111', '499370899', 'x']) bad('check-national-id', id);
  for (const card of ['4111 1111 1111 1111', '5555555555554444', '378282246310005']) ok('check-bank-card', card);
  for (const card of ['4111111111111112', '0000000000000000', '4111']) bad('check-bank-card', card);
  for (const iban of ['IR820540102680020817909002', 'GB82 WEST 1234 5698 7654 32', 'de89370400440532013000']) ok('check-iban', iban);
  for (const iban of ['IR830540102680020817909002', 'IR82054010268002081790900', '820540102680020817909002']) bad('check-iban', iban);
});
