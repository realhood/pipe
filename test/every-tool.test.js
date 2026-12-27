// One test per tool: `works` lists input and output, `fails` input and the error the visitor reads,
// and `tells` input and the notice under the boxes. A third item holds the settings. A tool without an entry here fails the last test.
import assert from 'node:assert/strict';
import test from 'node:test';
import { runSteps, search } from '../public/js/pipeline.js';
import { createStep } from '../public/js/steps.js';
import { TOOLS } from '../public/js/tools/index.js';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjE3NjY4MzY4MDB9.x';
const SRT = '1\n00:00:01,000 --> 00:00:02,000\nHello\n';

const CASES = {
  'find-replace': {
    works: [['a.b A.B', 'x x', { find: 'a.b', replacement: 'x' }], ['a.b A.B acb', '$& A.B acb', { find: 'a.b', replacement: '$&', matchCase: true }], ['a\nb', 'a, b', { find: '\\n', replacement: ', ', escapes: true }], ['C:\\new', 'D:\\new', { find: 'C:\\n', replacement: 'D:\\n' }], ['سلام', 'درود', { find: 'سلام', replacement: 'درود' }]],
    tells: [['a', /Type what to find/], ['aaa', /^3 replaced/, { find: 'a', replacement: 'b' }], ['a', /“z” is not in the text/, { find: 'z' }], ['a', /Nothing is left.*1 replaced/, { find: 'a' }]],
  },
  'split-text': {
    works: [['a, b,c', 'a\nb\nc'], ['a\tb', 'a\nb', { by: '\\t' }], ['a, b', 'a\n b', { trim: false }], ['a||b', 'a\nb', { by: '||' }]],
    tells: [['a,b', /^2 pieces/], ['a', /nothing to split/], ['a', /Type what to split at/, { by: '' }]],
  },
  'join-lines': {
    works: [['a\n\nb\n', 'a, b'], ['a\n\nb', 'a--b', { by: '-', skipEmpty: false }], ['a\nb', 'a\tb', { by: '\\t' }], ['a\nb', 'ab', { by: '' }]],
    tells: [['a\n\nb', /^2 lines joined\. 1 empty line left out/]],
  },
  'filter-lines': {
    works: [['an apple\npear\nAPPLE\n', 'an apple\nAPPLE\n', { find: 'apple' }], ['apple\npear', 'pear', { find: 'apple', action: 'remove' }], ['apple\nAPPLE', 'APPLE', { find: 'APPLE', matchCase: true }]],
    tells: [['a\nb', /^1 of 2 lines kept/, { find: 'a' }], ['a', /Type the text/], ['a', /Nothing is left.*0 of 1 line kept/, { find: 'z' }]],
  },
  'regex-replace': {
    works: [['2026-12-27', '27/12/2026', { pattern: '(\\d+)-(\\d+)-(\\d+)', replacement: '$3/$2/$1' }], ['a\nb', '> a\n> b', { pattern: '^', replacement: '> ' }], ['A a', 'x x', { pattern: 'a', replacement: 'x', ignoreCase: true }], ['a b', 'a\nb', { pattern: ' ', replacement: '\\n' }], ['a-b', 'a_b', { pattern: '\\-', replacement: '_' }], ['👩', 'x', { pattern: '.', replacement: 'x' }]],
    fails: [['a', /pattern has a mistake: /, { pattern: '(' }]],
    tells: [['a', /Type a pattern/], ['a1b2', /^2 matches replaced/, { pattern: '\\d', replacement: '#' }], ['a', /Nothing in the text matches/, { pattern: 'z' }]],
  },
  'regex-extract': {
    works: [['a1 b22', '1\n22', { pattern: '\\d+' }], ['k=v; x=y', 'k\tv\nx\ty', { pattern: '(\\w)=(\\w)' }]],
    fails: [['a', /Nothing in the text matches/, { pattern: 'z' }], ['a', /pattern has a mistake: /, { pattern: '[' }]],
    tells: [['1 1', /^2 matches found, repeats included/, { pattern: '1' }]],
  },

  'hide-secrets': {
    works: [['mail a@b.com', 'mail [EMAIL_1]'], ['ip fe80::1ff:fe23:4567:890a at 10:30:45', 'ip [IP_1] at 10:30:45'], ['std::vector', 'std::vector']],
    tells: [['a@b.com c@d.com', /^Hidden: 2 × email\. .*read the result/], ['hello', /^Nothing was recognised/]],
  },
  'extract-json': {
    works: [['It is {"a":1}.', '{\n  "a": 1\n}']],
    fails: [['none', /There is no JSON/], ["{'a':1}", /double quotes/], ['{"a":1', /never closed/]],
    tells: [['{"a":1} {"b":2}', /^2 separate pieces/]],
  },
  'extract-code': { works: [['x\n```\ny\n```', 'y']], fails: [['x', /no code block/]], tells: [['```\n1\n```\n```\n2\n```', /^2 code blocks joined/]] },
  'markdown-to-text': { works: [['# **Hi**', 'Hi'], ['a<br>b', 'a\nb']] },
  'json-to-typescript': { works: [['{"a":1}', 'export interface Root {\n  a: number;\n}']], fails: [['', /no JSON here/], ['{a:1}', /Line 1, column 2: “a” needs double quotes/]] },
  'json-to-schema': { works: [['5', '{\n  "$schema": "https://json-schema.org/draft/2020-12/schema",\n  "type": "integer"\n}']], fails: [['{', /cut off/]] },
  'curl-to-fetch': {
    works: [['curl https://a.com', 'const response = await fetch("https://a.com");\nconst text = await response.text();']],
    fails: [['wget x', /starts with curl/], ['curl "https://a.com" ^\n -H "a: b"', /Copy as cURL \(bash\)/], ['curl x -H novalue', /not a header/], ['curl x -F a=b', /--form has no safe match/]],
  },
  'lines-to-sql-list': { works: [['a\nb', "('a', 'b')"]], fails: [['', /one value per line/]], tells: [['1\n1', /^1 repeat in this list/], ['a,b', /only one line/]] },
  'strip-colors': { works: [['\x1b[31mred\x1b[0m', 'red']], tells: [['plain', /nothing to change/]] },
  'explain-cron': {
    works: [['30 9 * * 1-5', 'At 09:30, on Monday to Friday'], ['0 9 * * * /run.sh x', 'At 09:00, every day: /run.sh x'], ['0 0 30 2 *', 'At 00:00, on day 30 of the month, in February. This date does not exist, so it never runs'], ['0 0 29 2 *', 'At 00:00, on day 29 of the month, in February']],
    fails: [['* * *', /5 parts .* this has 3/], ['0 0 0 * * *', /If the first part is seconds/], ['0 0 L * *', /Quartz/], ['* * * * *\n99 * * * *', /Line 2: “99” is not a valid minute/]],
  },
  'convert-color': { works: [['#000', '#000000\nrgb(0 0 0)\nhsl(0 0% 0%)\noklch(0 0 0)']], fails: [['red', /Color names do not work/], ['oklch(0.7 0.4 150)', /cannot show this color/]] },

  'base64-encode': { works: [['سلام', '2LPZhNin2YU=']] },
  'base64-decode': { works: [['2LPZhNin2YU=', 'سلام'], ['data:text/plain;base64,aGk=', 'hi']], fails: [['a!b', /has no “!”/], ['aGVsb', /cut off/], ['/////w==', /binary data/]] },
  'url-encode': { works: [['a b&é', 'a%20b%26%C3%A9']], fails: [['\ud800', /broken emoji/]] },
  'url-decode': { works: [['a%20b%26%C3%A9', 'a b&é']], fails: [['100%', /a real % is written %25/], ['%zz', /“%zz” is not a code/], ['%ff', /do not form a letter/]], tells: [['a+b', /means a space/]] },
  'html-escape': { works: [['<a href="x">', '&lt;a href=&quot;x&quot;&gt;']] },
  'html-unescape': { works: [['&lt;b&gt; &copy; &nbsp;&#1587;&#x1F600; &amp;lt; &bogus; &notin;', '<b> © \u00a0س😀 &lt; &bogus; ∉'], ['&#0;&#128;&#xD800;&#99999999;', '\ufffd€\ufffd\ufffd']] },
  'hex-encode': { works: [['hi', '68 69']] },
  'hex-decode': { works: [['68 69', 'hi'], ['0x68,0x69', 'hi'], ['\\x68\\x69', 'hi']], fails: [['6z', /“z” does not belong/], ['686', /3 digits in total/]] },
  'binary-encode': { works: [['a', '01100001']] },
  'binary-decode': { works: [['01100001', 'a']], fails: [['2', /only 0 and 1/], ['0110', /4 digits in total/]] },
  'jwt-decode': { works: [[JWT, '{\n  "header": {\n    "alg": "HS256"\n  },\n  "payload": {\n    "exp": 1766836800\n  }\n}']], fails: [['a.b', /this has 2/], ['a.b.c', /The header \(part 1\)/], ['a.b.c.d.e', /encrypted/]], tells: [[JWT, /signature was not checked.*expires at 2025-12-27T12:00:00/]] },
  'rot13': { works: [['Hello', 'Uryyb'], ['Uryyb', 'Hello']] },

  'uppercase': { works: [['abc é', 'ABC É']] },
  'lowercase': { works: [['ABC É', 'abc é']] },
  'title-case': { works: [["don't stop the 3rd élan", "Don't Stop The 3rd Élan"]] },
  'camel-case': { works: [['Hello big_world', 'helloBigWorld']] },
  'pascal-case': { works: [['hello big_world', 'HelloBigWorld']] },
  'snake-case': { works: [['helloBig World', 'hello_big_world']], tells: [['!!!', /Nothing is left/]] },
  'kebab-case': { works: [['helloBig World', 'hello-big-world']] },

  'unix-to-date': { works: [['1766836800', '2025-12-27T12:00:00.000Z'], ['1766836800.5', '2025-12-27T12:00:00.500Z'], ['1766836800000000', '2025-12-27T12:00:00.000Z'], ['1766836800000000000', '2025-12-27T12:00:00.000Z']], fails: [['soon', /not a Unix time/], ['1\nsoon', /Line 2/]], tells: [['1766836800000', /Read as milliseconds/]] },
  'date-to-unix': {
    works: [['2025-12-27', '1766793600'], ['2025-12-27T12:00:00Z', '1766836800'], ['2025-12-27 15:30:00+03:30', '1766836800'], ['Sat, 27 Dec 2025 12:00:00 GMT', '1766836800'], ['1969-12-31T23:59:59Z', '-1']],
    fails: [['2026-02-31', /does not exist/], ['27/12/2026', /Put the year first/], ['hello 5', /not a date/], ['2026-01-01 25:00', /impossible time/], ['1766836800', /already a Unix time/], ['1405-10-06', /Persian year/]],
    tells: [['2025-12-27 12:00', /read as UTC/]],
  },
  'gregorian-to-persian': { works: [['on 2026-12-27', 'on 1405-10-06']], fails: [['2026-02-30', /does not exist/], ['1405-10-06', /Persian date already/], ['27/12/2026', /Put the year first/], ['x', /no date/]] },
  'persian-to-gregorian': { works: [['۱۴۰۵/۱۰/۰۶', '2026-12-27']], fails: [['1405-13-01', /does not exist/], ['2026-12-27', /Gregorian date already/]] },

  'sort-lines': { works: [['b\na10\na2\n', 'a2\na10\nb\n'], ['-9\n-10\n1.5', '-10\n-9\n1.5'], ['گل\nکار\nپا\nبا', 'با\nپا\nکار\nگل']] },
  'reverse-lines': { works: [['a\nb\n', 'b\na\n']] },
  'unique-lines': { works: [['a\nb\na\n', 'a\nb\n']], tells: [['a\na\nA', /^1 repeated line removed\. 1 more line differs only/], ['a\nb', /No repeated lines/]] },
  'remove-empty-lines': { works: [['a\n \n\nb', 'a\nb']], tells: [['a\n\nb', /^1 empty line removed/]] },
  'trim-lines': { works: [[' a \n\tb', 'a\nb']] },
  'number-lines': { works: [['a\nb\n', '1. a\n2. b\n']] },

  'csv-to-json': {
    works: [['a,b\n1,"x, y"', '[\n  {\n    "a": "1",\n    "b": "x, y"\n  }\n]'], ['a;b\r\n1,5;2\r\n', '[\n  {\n    "a": "1,5",\n    "b": "2"\n  }\n]']],
    fails: [['a,b\n1,2,3', /Row 2 has 3 cells/], ['a,a\n1,2', /Two columns are named “a”/], ['a,"b\n1', /Row 1: a cell starts with a quote/], ['a,b\n"x"y,2', /Row 2: there is text after/]],
    tells: [['a;b\n1;2', /separated by ;/], ['a,b\n1', /1 row with missing cells/], ['a', /Only one column.*only a header/], ['a,\n1,2', /1 column without a name/]],
  },
  'csv-to-markdown': { works: [['a,b\n1,x|y', '| a | b |\n| --- | --- |\n| 1 | x\\|y |']] },
  'markdown-to-csv': { works: [['| a | b |\n| - | - |\n| 1 | x\\|y |', 'a,b\n1,x|y']], fails: [['x', /needs a Markdown table/], ['| a |\n| - |\n| 1 | 2 |', /Row 2 has 2 cells/]] },
  'csv-to-tsv': { works: [['a,"b,c"', 'a\tb,c']] },
  'tsv-to-csv': { works: [['a\tb,c', 'a,"b,c"']], tells: [['a b', /no tabs/]] },

  'sha-1': { works: [['abc', 'a9993e364706816aba3e25717850c26c9cd0d89d']], tells: [['abc\n', /ends with a line break/]] },
  'sha-256': { works: [['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad']] },
  'sha-384': { works: [['abc', 'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7']] },
  'sha-512': { works: [['abc', 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f']] },
  'sha-all': { works: [['abc', /^SHA-1: a9993e.*\nSHA-256: ba7816.*\nSHA-384: cb0075.*\nSHA-512: ddaf35/]] },
  'md5': { works: [['abc', '900150983cd24fb0d6963f7d28e17f72']] },
  'crc32': { works: [['123456789', 'cbf43926']] },

  'extract-links': {
    works: [['See http://a.com/x_(y), (https://b.org) and www.c.com. http://a.com/x_(y)', 'http://a.com/x_(y)\nhttps://b.org\nwww.c.com'], ['<a href="HTTPS://A.com/b">', 'HTTPS://A.com/b'], ['https://a.com/سلام، بعد', 'https://a.com/سلام']],
    fails: [['none', /no link/]],
    tells: [['http://a.com http://a.com', { text: '2 links found, 1 repeat removed.', label: 'Keep repeats', swap: 'extract-links-all' }], ['http://a.com', /^1 link found\.$/]],
  },
  'extract-links-all': { works: [['http://a.com http://a.com', 'http://a.com\nhttp://a.com']], tells: [['http://a.com http://a.com', { text: '2 links found, and 1 of them is a repeat.', label: 'Remove repeats', swap: 'extract-links' }]] },
  'extract-emails': { works: [['A@x.com, a@x.com and b@x.com.', 'A@x.com\nb@x.com']], fails: [['a@b', /no email address/]], tells: [['a@x.com A@x.com', { text: '2 email addresses found, 1 repeat removed.', label: 'Keep repeats', swap: 'extract-emails-all' }]] },
  'extract-emails-all': { works: [['A@x.com a@x.com', 'A@x.com\na@x.com']] },
  'clean-links': { works: [['https://a.com/?utm_source=x&q=a%20b#t.', 'https://a.com/?q=a%20b#t.'], ['https://a.com?fbclid=1', 'https://a.com']], tells: [['https://a.com?fbclid=1 https://b.com', /from 1 of 2 links/], ['x', /no link/]] },
  'link-to-json': { works: [['https://a.com/b?q=1', '{\n  "protocol": "https",\n  "host": "a.com",\n  "path": "/b",\n  "query": {\n    "q": "1"\n  }\n}']], fails: [['a.com', /Add https:\/\//], ['localhost:3000/x', /Add https:\/\//], ['https://a.com https://b.com', /there are 2/], ['see https://a.com', /only the link/]] },

  'json-format': {
    works: [['{"a":[1]}', '{\n  "a": [\n    1\n  ]\n}'], ['\ufeff1', '1'], ['{"a":"\\u00e9","a":1E5,"b":{},"c":[ ]}', '{\n  "a": "\\u00e9",\n  "a": 1E5,\n  "b": {},\n  "c": []\n}']],
    fails: [['{"a":1,}', /column 7: Remove this comma/], ['{\n "a": 1\n "b": 2}', /Line 3, column 2: A comma is missing/], ['{"a":1}\n{"b":2}', /use lines-to-json/], ['{"a":None}', /is Python/], ['{“a”:1}', /straight-quotes/], ['{"a":1 // x\n}', /A comma is missing|comments/], ['[1}', /should be \]/]],
    tells: [['{"a":1,"a":2}', /"a" appears more than once.*use only the last/]],
  },
  'json-minify': { works: [['{ "a": 1 }', '{"a":1}']], fails: [['x', /double quotes/]] },
  'json-sort-keys': { works: [['{"b":1,"a":2}', '{\n  "a": 2,\n  "b": 1\n}']] },
  'json-to-lines': { works: [['[1,{"a":2}]', '1\n{"a":2}']], fails: [['{"a":1}', /needs a JSON list/]] },
  'lines-to-json': { works: [['1\n2', '[\n  1,\n  2\n]']], fails: [['{"a":1}\n{a:2}', /Line 2, column 2/], ['[1,\n2]', /Use json-format/]] },
  'json-to-csv': { works: [['[{"a":1,"b":"x,y"}]', 'a,b\n1,"x,y"'], ['{"a":1}', 'a\n1']], fails: [['[1]', /list of objects/]] },

  'yaml-to-json': {
    works: [
      ['version: 1.10\nid: 12345678901234567890\nok: true\nday: 2026-12-27', '{\n  "version": 1.10,\n  "id": 12345678901234567890,\n  "ok": true,\n  "day": "2026-12-27"\n}'],
      ['base: &b {x: 1}\nuse:\n  <<: *b\n  y: |-\n    a\n    b', '{\n  "base": {\n    "x": 1\n  },\n  "use": {\n    "x": 1,\n    "y": "a\\nb"\n  }\n}'],
      ['1.10: a', '{\n  "1.10": "a"\n}'],
    ],
    fails: [['a:\n\t- b', /Line 2, column 1: YAML does not allow tabs/], ['a: 1\na: 2', /Line 2.*appears twice/], ['a: b: c', /two “name: value” pairs/], ['a: "x', /never closed/], ['a: 1\nbad', /Line 2.*not “name: value”/], ['', /no YAML here/], ['a: &a [x,x]\n<<: 5', /<< merges/]],
    tells: [['a: no', /“no” was read as text/], ['zip: 0123', /0123 was read as the number 123/], ['a: .inf', /became null/], ['a: 1\n---\nb: 2', /^2 documents/], ['a: !Ref B', /tag !Ref was left out/], ['hello', /one single value/]],
  },
  'json-to-yaml': {
    works: [['{"a":1.10,"b":"no","c":"0123","d":[1,{"e":null}],"f":"x\\ny"}', 'a: 1.10\nb: "no"\nc: "0123"\nd:\n  - 1\n  - e: null\nf: |-\n  x\n  y\n'], ['{"<<":"pipe-0-"}', '"<<": pipe-0-']],
    fails: [['{a:1}', /double quotes/]],
  },
  'yaml-format': { works: [['# top\na:    1.10 # why\nb:   0xFF\n"<<": 1', '# top\na: 1.10 # why\nb: 0xFF\n"<<": 1'], ['a: 1\n---\nb:   2', 'a: 1\n---\nb: 2']], fails: [['a: [1', /Line 1/]] },
  'toml-to-json': {
    works: [['a = 1\nb = 1.0\n[c.d]\ne = [1, "x"]', '{\n  "a": 1,\n  "b": 1.0,\n  "c": {\n    "d": {\n      "e": [\n        1,\n        "x"\n      ]\n    }\n  }\n}']],
    fails: [['a = ', /Line 1, column \d+: /], ['a = 1\na = 2', /Line 2, column 1: /]],
    tells: [['a = 1979-05-27', /Dates became text/], ['a = inf', /became null/]],
  },
  'json-to-toml': {
    works: [['{"a":1,"b":1.0,"c":{"d":[true]}}', 'a = 1\nb = 1.0\n\n[c]\nd = [ true ]']],
    fails: [['[1]', /must start with \{/], ['{"a":[null]}', /list “a” has one/], ['{"a":99999999999999999999}', /too long/]],
    tells: [['{"a":{"b":null},"c":1}', /so a\.b was left out/]],
  },
  'xml-format': {
    works: [['<?xml version="1.0"?><a x="1"><!-- c --><b>t &amp; u</b><c></c></a>', '<?xml version="1.0"?>\n<a x="1">\n  <!-- c -->\n  <b>t &amp; u</b>\n  <c/>\n</a>'], ['<p>Hello <b>big</b> world</p>', '<p>Hello <b>big</b> world</p>'], ['<a xml:space="preserve"> <b/> </a>', '<a xml:space="preserve"> <b/> </a>']],
    fails: [['<a>\n<b></a>', /Line 2, column 4: <\/a> does not match <b> from line 2/], ['<p><br></p>', /looks like HTML/], ['<a>x & y</a>', /Write a plain & as &amp;/], ['<a>&nbsp;</a>', /does not know &nbsp;/], ['<a x=1/>', /Put quotes around the value of x/], ['<a x="1" x="2"/>', /appears twice/], ['<a/><b/>', /only one outermost tag/], [' <?xml version="1.0"?><a/>', /very first thing/], ['<a>', /<a> from line 1 is never closed/], ['hi', /not with text/], ['', /no XML here/]],
  },
  'xml-minify': { works: [['<a>\n  <b> x </b>\n  <!-- c -->\n</a>\n', '<a><b> x </b><!-- c --></a>']] },
  'xml-to-json': {
    works: [['<a id="1"><b>x</b><b>y &lt;&#1587;</b><c/><d k="v">t</d></a>', '{\n  "a": {\n    "@id": "1",\n    "b": [\n      "x",\n      "y <س"\n    ],\n    "c": "",\n    "d": {\n      "@k": "v",\n      "#text": "t"\n    }\n  }\n}'], ['<a><![CDATA[<x> & y]]></a>', '{\n  "a": "<x> & y"\n}']],
    fails: [['<!DOCTYPE a [<!ENTITY e "v">]><a>&e;</a>', /&e; is defined in the document type/]],
    tells: [['<a>1</a>', /All values are text/], ['<a>x<b/>y</a>', /place is lost/]],
  },
  'json-to-xml': {
    works: [['{"a":{"@id":1,"b":["x",null],"#text":"t"}}', '<?xml version="1.0" encoding="UTF-8"?>\n<a id="1">t<b>x</b><b/></a>'], ['{"a":{"b":["<&",true]}}', '<?xml version="1.0" encoding="UTF-8"?>\n<a>\n  <b>&lt;&amp;</b>\n  <b>true</b>\n</a>']],
    tells: [['[1,2]', /inside <root>/], ['{"a":{"2 b":1}}', /“2 b”, so it became _2_b/], ['{"a":{"b":[]}}', /Empty lists/]],
  },

  'show-hidden': { works: [['a\u200bb', 'a[U+200B]b']] },
  'remove-hidden': { works: [['a\u200bb می\u200cروم', 'ab می\u200cروم']] },
  'straight-quotes': { works: [['“it’s”', '"it\'s"']] },
  'remove-accents': { works: [['Café', 'Cafe']] },
  'slugify': { works: [['My First Post!', 'my-first-post']], tells: [['!!!', /Nothing is left/]] },
  'subtitles-to-text': { works: [[SRT, 'Hello']], fails: [['x', /no subtitles/]] },

  'keyboard-to-persian': { works: [['sghl', 'سلام']], tells: [['سلام', /Did you mean keyboard-to-english/]] },
  'keyboard-to-english': { works: [['سلام', 'sghl']], tells: [['hello', /Did you mean keyboard-to-persian/]] },
  'fix-persian-letters': { works: [['كتابي', 'کتابی']] },
  'number-to-words': { works: [['1,405', 'هزار و چهارصد و پنج']], fails: [['1.5', /decimal part/], ['1234567890123456', /has 16/]] },
  'digits-to-persian': { works: [['123', '۱۲۳']] },
  'digits-to-latin': { works: [['۱۲٣', '123']] },

  'number-to-hex': { works: [['255\n1,000', 'ff\n3e8']], fails: [['ff', /not a whole number/], ['1 2', /own line/]] },
  'hex-to-number': { works: [['#ff\n0x10', '255\n16']], fails: [['xyz', /0 to 9 and a to f/]] },
  'number-to-binary': { works: [['5', '101']], fails: [['5.5', /decimal part/]] },
  'binary-to-number': { works: [['1010 1010', '170']], fails: [['12', /only 0 and 1/]] },

  'check-national-id': { works: [['0499370899', '0499370899: well formed'], ['499370899', /9 digits and needs 10. Zeros/]], tells: [['0499370899\n1', /^1 well formed, 1 not valid/]] },
  'check-bank-card': { works: [['4111111111111111', /well formed$/], ['4111111111111112', /check digit is wrong$/], ['41', /it has 2 digits/]] },
  'check-iban': { works: [['GB82WEST12345698765432', /well formed$/], ['820540102680020817909002', /Add IR/], ['IR82', /2 after IR/]] },
};

const matches = (actual, expected) => expected instanceof RegExp ? assert.match(actual, expected) : assert.deepEqual(actual, expected);

for (const [id, { works = [], fails = [], tells = [] }] of Object.entries(CASES)) {
  test(id, async () => {
    for (const [input, output, values] of works) matches((await runSteps(input, [createStep(id, values)])).text, output);
    for (const [input, message, values] of fails) {
      const result = await runSteps(input, [createStep(id, values)]);
      assert.equal(result.failed, 0, `${id} should refuse ${JSON.stringify(input)}`);
      matches(result.message, message);
    }
    for (const [input, notice, values] of tells) {
      const { step, ...told } = (await runSteps(input, [createStep(id, values)])).notices[0];
      matches(notice instanceof RegExp ? told.text : told, notice);
    }
  });
}

test('every tool has a test, a description and a place in the list', () => {
  assert.deepEqual(Object.keys(CASES).sort(), [...TOOLS.keys()].sort());
  for (const tool of TOOLS.values()) {
    assert.ok(tool.about.length > 3, tool.id);
    assert.equal(search(tool.id)[0]?.id === tool.id, !tool.hidden, tool.id);
  }
});

test('looking for suggestions is fast on any large text', () => {
  const units = ['row 12345\n', 'a,b;c\t"d"\n', '{"a":1},', '<b>x</b>', 'key: value\n', '- x\n', 'a = 1 ', '# \n', '**a ', '1 * ', 'x', ' ', '\n', '%20', '[a', '0101 ', '&amp', 'eyJ.', '`', '2026-12-27 '];
  for (const tool of TOOLS.values()) for (const unit of units) {
    const text = unit.repeat(Math.ceil(200_000 / unit.length));
    const start = performance.now();
    tool.looks?.test(text);
    assert.ok(performance.now() - start < 150, `${tool.id} takes ${Math.round(performance.now() - start)}ms on ${JSON.stringify(unit)}`);
  }
});

test('no tool crashes, hangs or floods the page with an error', async () => {
  const awkward = ['', ' ', '\n', '\r\n', '0', '-', '"', '{', '[]', `{"a": "${'x'.repeat(5000)}`, `{"a": "${'x'.repeat(5000)}\n"}`, `"${'\\n'.repeat(5000)}`, '\ufeff', '\u0000', '👩‍👧', 'a'.repeat(100_000), '1'.repeat(50_000), '['.repeat(30_000), '*a '.repeat(15_000), 'a,b\n'.repeat(20_000)];
  for (const tool of TOOLS.values()) for (const input of awkward) {
    const start = performance.now();
    const result = await runSteps(input, [createStep(tool.id)]);
    const name = `${tool.id} with ${JSON.stringify(input.slice(0, 12))}`;
    assert.ok(performance.now() - start < 2000, `${name} is slow`);
    assert.ok(result.text !== undefined ? typeof result.text === 'string' : result.message.length < 300, name);
    assert.doesNotMatch(result.message ?? '', /undefined|Cannot read|is not a function|call stack|regular expression/i, name);
  }
});
