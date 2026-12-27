import assert from 'node:assert/strict';
import test from 'node:test';
import { compareTexts, diff, foldSame } from '../public/js/diff.js';

const textOf = side => side?.parts.map(part => part.text).join('');
const marks = side => side.parts.map(part => part.changed ? `[${part.text}]` : part.text).join('');
const changed = rows => rows.filter(row => row.type === 'changed').length;

// The classic slow method, to check the fast one against.
function commonLength(a, b) {
  const table = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    table[i][j] = a[i - 1] === b[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1]);
  return table[a.length][b.length];
}

test('diff is correct and as short as possible on random input', () => {
  let seed = 7;
  const random = limit => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % limit; };
  for (let round = 0; round < 6000; round++) {
    const letters = 1 + random(4);
    const make = () => Array.from({ length: random(13) }, () => 'abcd'[random(letters)]);
    const a = make(), b = make();
    let x = 0, y = 0, same = 0;
    for (const run of diff(a, b)) {
      if (run.type !== 'new') { assert.equal(run.a, x); x += run.length; }
      if (run.type !== 'gone') { assert.equal(run.b, y); y += run.length; }
      if (run.type === 'same') {
        assert.deepEqual(a.slice(run.a, run.a + run.length), b.slice(run.b, run.b + run.length));
        same += run.length;
      }
    }
    assert.deepEqual([x, y], [a.length, b.length], `${a} ${b}`);
    assert.equal(same, commonLength(a, b), `${a} ${b}`);
  }
});

test('both texts can be read back from the rows', () => {
  const left = 'one\ntwo\nthree\n\nfour', right = 'zero\none\n2\nthree\nfour\nfive';
  const rows = compareTexts(left, right);
  assert.equal(rows.flatMap(row => row.left ? [textOf(row.left)] : []).join('\n'), left);
  assert.equal(rows.flatMap(row => row.right ? [textOf(row.right)] : []).join('\n'), right);
  assert.deepEqual(rows.flatMap(row => row.right ? [row.right.number] : []), [1, 2, 3, 4, 5, 6]);
});

test('changed words are marked, unless the lines have little in common', () => {
  const [row] = compareTexts('The quick brown fox', 'The slow brown fox');
  assert.equal(marks(row.left), 'The [quick] brown fox');
  assert.equal(marks(row.right), 'The [slow] brown fox');
  const [persian] = compareTexts('من می\u200cروم خانه', 'من می\u200cآیم خانه');
  assert.equal(marks(persian.left), 'من [می\u200cروم] خانه');
  const [other] = compareTexts('completely different', 'nothing alike here');
  assert.equal(marks(other.left), '[completely different]');
});

test('capitals and spaces can be ignored, and are still shown as they are', () => {
  assert.equal(changed(compareTexts('Hello  World', 'hello world')), 1);
  const rows = compareTexts('Hello  World', 'hello world', { ignoreCase: true, ignoreSpaces: true });
  assert.equal(changed(rows), 0);
  assert.equal(textOf(rows[0].left), 'Hello  World');
  assert.equal(textOf(rows[0].right), 'hello world');
  assert.equal(changed(compareTexts('a\r\nb', 'a\nb')), 0);
});

test('long unchanged parts are folded without losing a line', () => {
  const lines = Array.from({ length: 100 }, (_, i) => `line ${i}`);
  const rows = compareTexts(lines.join('\n'), lines.with(50, 'new').join('\n'));
  const folded = foldSame(rows);
  assert.deepEqual(folded.map(row => row.type === 'fold' ? row.rows.length : row.type), [47, 'same', 'same', 'same', 'changed', 'same', 'same', 'same', 46]);
  assert.deepEqual(folded.flatMap(row => row.rows ?? [row]), rows);
});

test('large and completely different texts stay fast', () => {
  const start = performance.now();
  const many = (word, count) => Array.from({ length: count }, (_, i) => `${word} ${i}`).join('\n');
  compareTexts(many('a', 20000), many('b', 20000));
  compareTexts(many('a', 50000), many('a', 50000).replace('a 25000', 'x'));
  compareTexts('a '.repeat(20000), 'b '.repeat(20000));
  assert.ok(performance.now() - start < 4000, `${Math.round(performance.now() - start)}ms`);
});
