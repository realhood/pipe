import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import { promisify } from 'node:util';
import { search } from '../public/js/pipeline.js';
import { TOOLS } from '../public/js/tools/index.js';

const run = (id, text) => { const result = TOOLS.get(id).run(text); return result.text ?? result; };
const fails = (id, text) => assert.throws(() => run(id, text), Error, `${id} should reject ${text}`);

test('curl-to-fetch sends what curl sends', async () => {
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const { method, url, headers } = request;
    const { host, connection, 'accept-encoding': _, 'content-length': __, ...rest } = headers;
    response.end(JSON.stringify({ method, url, headers: rest, body }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const site = `http://127.0.0.1:${server.address().port}`;
  const execute = promisify(execFile);
  try {
    await Promise.all([
      `curl ${site}/plain`,
      `curl -sSL '${site}/a?b=1&c=2' -H 'X-One: 1' -H "X-Quote: it's \\"ok\\""`,
      `curl -X PUT ${site} --data-raw '{"a":"it'\\''s"}' -H 'content-type: application/json'`,
      `curl ${site} \\\n  -d a=1 \\\n  -d 'b=x y'`,
      `curl -XDELETE ${site}/item/1 -u sara:pass`,
      `curl -G ${site}/find -d q=1 --data-urlencode 'name=سارا & co!'`,
      `curl ${site} --json '{"a":1}'`,
      `curl ${site} --data-raw $'{"a":"\\x21\\n\\'"}'`,
      `curl ${site} -b 'a=1; b=2' -A tester -e https://ref.example/ --compressed`,
      `curl ${site} -H 'X-Empty;' -d ''`,
      `curl ${site}/piped | cat`,
    ].map(async command => {
      const script = run('curl-to-fetch', command);
      const fromFetch = JSON.parse(await new Function(`return (async () => { ${script}\nreturn text; })()`)());
      const fromCurl = JSON.parse((await execute('bash', ['-c', command])).stdout);
      // Each program adds its own defaults for these, unless the command sets them.
      for (const name of ['accept', 'user-agent', 'accept-language', 'sec-fetch-mode'])
        if (!script.toLowerCase().includes(`"${name}"`)) { delete fromFetch.headers[name]; delete fromCurl.headers[name]; }
      // Some versions of curl write %d8 where others write %D8. Both mean the same.
      for (const sent of [fromFetch, fromCurl]) sent.url = sent.url.replace(/%[\da-f]{2}/gi, code => code.toUpperCase());
      assert.deepEqual(fromFetch, fromCurl, command);
    }));
  } finally {
    server.close();
  }
  // Chrome writes ! like this. The bash 3.2 that macOS ships cannot read it, so it is not compared above.
  assert.match(run('curl-to-fetch', "curl x -d $'a\\u0021'"), /body: "a!"/);
  for (const command of ['wget x', 'curl', "curl 'x", 'curl x -F a=b', 'curl x -d @file', 'curl x -k', 'curl x -X GET -d a=1', 'curl x y']) fails('curl-to-fetch', command);
});

test('lines-to-sql-list', () => {
  assert.equal(run('lines-to-sql-list', "a\n\n O'Brien \n"), "('a', 'O''Brien')");
  assert.equal(run('lines-to-sql-list', '1\n-2.5'), '(1, -2.5)');
  assert.equal(run('lines-to-sql-list', '1\n007'), "('1', '007')");
});

test('strip-colors', () => {
  assert.equal(run('strip-colors', '\x1b[1;31mError\x1b[0m \\x1b[32mok\\033[0m \x1b]8;;http://a\x07link\x1b]8;;\x07 rate[5m]'), 'Error ok link rate[5m]');
});

test('explain-cron', () => {
  for (const [cron, words] of [
    ['* * * * *', 'Every minute, every day'],
    ['*/15 * * * *', 'Every 15 minutes, every day'],
    ['5 * * * *', 'At minute 5 of every hour, every day'],
    ['30 9 * * 1-5', 'At 09:30, on Monday to Friday'],
    ['0 9,17 * * *', 'At 09:00 and 17:00, every day'],
    ['0 */2 * * *', 'At minute 0 of every 2nd hour, from 00:00, every day'],
    ['*/10 9-17 * * *', 'Every 10 minutes of the hours 09 to 17, every day'],
    ['0 0 1 jan,jul *', 'At 00:00, on day 1 of the month, in January and July'],
    ['0 0 13 * 5', 'At 00:00, on day 13 of the month, and also on Friday'],
    ['0 0 */2 * fri', 'At 00:00, on day 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29 and 31 of the month, but only on Friday'],
    ['0 0 * * 7', 'At 00:00, on Sunday'],
    ['0 0 * * 5-7', 'At 00:00, on Sunday, Friday and Saturday'],
    ['@weekly', 'At 00:00, on Sunday'],
    ['# note', '# note'],
  ]) assert.equal(run('explain-cron', cron), words);
  for (const cron of ['60 * * * *', '* * * *', '* * * * * *', '*/0 * * * *', '5-1 * * * *', 'a * * * *', '1-2-3 * * * *', '* * 0 * *']) fails('explain-cron', cron);
});

test('convert-color', () => {
  assert.equal(run('convert-color', '#F00'), '#ff0000\nrgb(255 0 0)\nhsl(0 100% 50%)\noklch(0.62796 0.25768 29.23)');
  assert.equal(run('convert-color', '#fff'), '#ffffff\nrgb(255 255 255)\nhsl(0 0% 100%)\noklch(1 0 0)');
  assert.match(run('convert-color', 'rgba(255, 136, 0, 50%)'), /^#ff880080\nrgb\(255 136 0 \/ 0\.5\)/);
  // Every format must lead back to the same hex.
  for (let value = 0; value <= 0xffffff; value += 4093) {
    const hex = `#${value.toString(16).padStart(6, '0')}`;
    for (const form of run('convert-color', hex).split('\n')) assert.equal(run('convert-color', form).split('\n')[0], hex, form);
  }
  for (const color of ['red', '#12', '#12345', 'rgb(1 2)', 'rgb(a b c)', 'oklch(0.7 0.4 150)']) fails('convert-color', color);
});

test('subtitles-to-text', () => {
  assert.equal(run('subtitles-to-text', '1\r\n00:00:01,000 --> 00:00:02,000\r\n<i>Hello</i>\r\nthere\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n{\\an8}there\r\n1999\r\n'), 'Hello\nthere\n1999');
  assert.equal(run('subtitles-to-text', 'WEBVTT\nKind: captions\n\nNOTE hidden\n\n00:01.000 --> 00:02.000 align:start\n<c.red>Tom &amp; Ann</c>'), 'Tom & Ann');
  fails('subtitles-to-text', 'hello');
});

test('the page and README name the right number of tools', () => {
  for (const file of ['../public/index.html', '../README.md'])
    for (const [, count] of readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/(\d+) (?:small|text) tools/g))
      assert.equal(Number(count), search('').length, file);
});
