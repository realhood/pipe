import { count } from './tools/text.js';

// Compares two texts: first line by line, then word by word inside lines that changed a little.

// shortcut: texts with more than 2,000 separate edits are no longer compared exactly in the middle,
// where everything counts as changed. Use a linear-space Myers diff if that ever matters.
const MAX_EDITS = 2000;

// Myers' algorithm: the fewest removals and additions that turn `a` into `b`.
// Returns runs of { type: 'same' | 'gone' | 'new', a, b, length }, where a and b are positions.
export function diff(a, b) {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const n = a.length - start - end, m = b.length - start - end;

  const middle = [];
  const add = (type, x, y) => middle.push({ type, a: start + x, b: start + y });
  const trace = n && m ? shortestEdits(a, b, start, n, m) : undefined;
  if (trace) {
    let x = n, y = m;
    for (let d = trace.length - 1; d > 0; d--) {
      const reach = trace[d - 1]; // how far each diagonal got with one edit less
      const k = x - y;
      const down = k === -d || (k !== d && reach[k - 1 + d] < reach[k + 1 + d]);
      const fromX = down ? reach[k + 1 + d] : reach[k - 1 + d];
      const fromY = fromX - (down ? k + 1 : k - 1);
      const stopX = down ? fromX : fromX + 1;
      while (x > stopX) add('same', --x, --y);
      if (down) add('new', x, --y);
      else add('gone', --x, y);
    }
    while (x > 0) add('same', --x, --y);
    middle.reverse();
  } else {
    for (let x = 0; x < n; x++) add('gone', x, 0);
    for (let y = 0; y < m; y++) add('new', n, y);
  }

  const runs = [];
  const push = (type, x, y, length) => {
    if (!length) return;
    const last = runs.at(-1);
    if (last?.type === type) last.length += length;
    else runs.push({ type, a: x, b: y, length });
  };
  push('same', 0, 0, start);
  for (const { type, a: x, b: y } of middle) push(type, x, y, 1);
  push('same', a.length - end, b.length - end, end);
  return runs;
}

function shortestEdits(a, b, start, n, m) {
  const trace = [];
  for (let d = 0; d <= Math.min(n + m, MAX_EDITS); d++) {
    // reach[k + d + 1] is the furthest position in `a` on diagonal k. The ends are never reached.
    const reach = new Int32Array(2 * d + 3).fill(-1);
    const before = trace[d - 1];
    for (let k = -d; k <= d; k += 2) {
      let x = 0;
      if (d) x = k === -d || (k !== d && before[k - 1 + d] < before[k + 1 + d]) ? before[k + 1 + d] : before[k - 1 + d] + 1;
      let y = x - k;
      while (x < n && y < m && a[start + x] === b[start + y]) { x++; y++; }
      reach[k + d + 1] = x;
      if (x >= n && y >= m) { trace.push(reach); return trace; }
    }
    trace.push(reach);
  }
}

const words = line => line.match(/\s+|[\p{L}\p{M}\p{N}_\u200c]+|[^]/gu) ?? [];

// Turns runs over words into parts to show: [{ text, changed }] for each side.
function compareLines(left, right, normal) {
  const a = words(left), b = words(right);
  const runs = diff(a.map(normal), b.map(normal));
  const same = runs.filter(run => run.type === 'same').reduce((sum, run) => sum + a.slice(run.a, run.a + run.length).join('').trim().length, 0);
  // Two lines with little in common are easier to read without word marks.
  if (same * 3 < Math.max(left.trim().length, right.trim().length)) return;
  const side = (tokens, type, position) => runs.filter(run => run.type !== type)
    .map(run => ({ text: tokens.slice(run[position], run[position] + run.length).join(''), changed: run.type !== 'same' }));
  return { left: side(a, 'new', 'a'), right: side(b, 'gone', 'b') };
}

// Returns rows of { type: 'same' | 'changed', left?, right? }, where a side is { number, parts }.
export function compareTexts(left, right, { ignoreCase = false, ignoreSpaces = false } = {}) {
  const normal = text => {
    if (ignoreSpaces) text = text.replace(/\s+/g, '');
    return ignoreCase ? text.toLowerCase() : text;
  };
  const a = left.split(/\r?\n/), b = right.split(/\r?\n/);
  // Numbers compare faster than long lines.
  const ids = new Map();
  const idOf = line => {
    const key = normal(line);
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key);
  };
  const runs = diff(a.map(idOf), b.map(idOf));

  const rows = [];
  let gone = [], added = [];
  const whole = (text, changed) => [{ text, changed }];
  const flush = () => {
    for (let i = 0; i < Math.max(gone.length, added.length); i++) {
      const [x, y] = [gone[i], added[i]];
      const parts = x !== undefined && y !== undefined ? compareLines(a[x], b[y], normal) : undefined;
      rows.push({
        type: 'changed',
        left: x === undefined ? undefined : { number: x + 1, parts: parts?.left ?? whole(a[x], true) },
        right: y === undefined ? undefined : { number: y + 1, parts: parts?.right ?? whole(b[y], true) },
      });
    }
    gone = [];
    added = [];
  };
  for (const { type, a: x, b: y, length } of runs) {
    if (type === 'same') flush();
    for (let i = 0; i < length; i++) {
      if (type === 'gone') gone.push(x + i);
      else if (type === 'new') added.push(y + i);
      else rows.push({ type, left: { number: x + i + 1, parts: whole(a[x + i], false) }, right: { number: y + i + 1, parts: whole(b[y + i], false) } });
    }
  }
  flush();
  return rows;
}

// Replaces long stretches without changes by { type: 'fold', rows }, keeping a few lines around each change.
export function foldSame(rows, around = 3) {
  const result = [];
  for (let i = 0; i < rows.length;) {
    if (rows[i].type !== 'same') { result.push(rows[i++]); continue; }
    let end = i;
    while (end < rows.length && rows[end].type === 'same') end++;
    const from = i ? i + around : 0;
    const to = end < rows.length ? end - around : end;
    if (to - from < 4) for (const row of rows.slice(i, end)) result.push(row);
    else {
      for (const row of rows.slice(i, from)) result.push(row);
      result.push({ type: 'fold', rows: rows.slice(from, to) });
      for (const row of rows.slice(to, end)) result.push(row);
    }
    i = end;
  }
  return result;
}

// Says in one sentence what the rows show.
export function summarize(rows, isEqual, ignoring) {
  if (isEqual) return 'The two texts are exactly the same.';
  const changed = rows.filter(row => row.type === 'changed');
  if (!changed.length) return ignoring ? 'No differences, apart from what you chose to ignore.' : 'The words are the same. Only the kind of line breaks differs (Windows or Unix).';
  const edited = changed.filter(row => row.left && row.right).length;
  const gone = changed.filter(row => !row.right).length;
  const added = changed.filter(row => !row.left).length;
  return [edited && `${count(edited, 'line')} changed`, gone && `${count(gone, 'line')} removed`, added && `${count(added, 'line')} added`].filter(Boolean).join(', ') + '.';
}
