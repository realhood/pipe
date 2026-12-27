// The logo: the word "Pipe" written by one long pipe that crosses over itself.
// The visitor's text runs through the letters, and past the i it is the result.

const SVG = 'http://www.w3.org/2000/svg';
const SPEED = 26; // units per second
const SPACING = 13; // units between characters
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;
const IDLE = [...'textgoesin'];

// The line, as curves that each start where the last one ends.
const START = '24 124';
const CURVES = [
  'C24 94 24 62 24 38', 'C24 18 36 10 54 10', 'C76 10 90 20 90 38', 'C90 56 76 66 54 66', // P
  'C38 66 4 60 4 81', 'C4 99 24 100 42 100', 'C70 100 100 100 128 100', // under the P, to the i
  'C150 100 180 100 202 100', 'C222 100 234 88 234 73', 'C234 58 222 46 204 46', 'C186 46 176 56 176 74', // p
  'C176 90 176 104 176 120', 'C176 142 198 146 214 134', 'C240 116 270 104 298 86', // down and across
  'C314 74 310 46 288 46', 'C270 46 260 58 260 74', 'C260 92 272 102 290 102', // e
  'C312 102 324 100 340 100', 'C360 100 366 112 366 132', 'C366 140 366 146 366 154', // out, into the command line
];
// Where a new layer begins, so that it passes over the ones before it.
const LAYERS = [0, 3, 10, 14];
const BRANCH = 7; // curves before the pipe that branches off for the i
const BRANCH_BOTTOM = 87, BRANCH_TOP = 68; // where characters show inside the i, below its tap

function draw(tag, attributes, parent) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent?.append(element);
  return element;
}

const pathOf = (from, to) => `M${from ? CURVES[from - 1].split(' ').slice(-2).join(' ') : START}${CURVES.slice(from, to).join('')}`;
const lengthOf = curves => curves ? draw('path', { d: pathOf(0, curves) }).getTotalLength() : 0;
const characters = text => {
  const found = [...text.slice(0, 400)].filter(c => VISIBLE.test(c));
  return found.length ? found : undefined;
};

export function createLogo(svg) {
  const place = svg.querySelector('.line');
  const line = draw('path', { d: pathOf(0, CURVES.length) });
  const total = line.getTotalLength();
  const branchAt = lengthOf(BRANCH);
  // A layer also repaints the last curve of the one before it, which hides the seam between them.
  const layers = LAYERS.map((from, i) => {
    const group = draw('g', {}, place);
    const d = pathOf(from, LAYERS[i + 1] ? LAYERS[i + 1] + 1 : CURVES.length);
    draw('path', { d, class: 'wall' }, group);
    draw('path', { d, class: 'bore' }, group);
    return { group, start: lengthOf(from) };
  });
  const branch = svg.querySelector('.branch');
  const rising = Array.from({ length: 4 }, () => draw('text', { x: 128 }, branch));
  const drops = Array.from({ length: Math.floor(total / SPACING) }, () => draw('text', {}));

  let before = IDLE, after = IDLE;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let travelled = 0, lastTime, frame;

  const pick = (text, number) => text[((number % text.length) + text.length) % text.length];

  function step() {
    const first = Math.floor(travelled / SPACING);
    drops.forEach((drop, slot) => {
      const distance = travelled % SPACING + slot * SPACING;
      const text = distance < branchAt ? before : after;
      const { x, y } = line.getPointAtLength(distance);
      const { group } = layers.findLast(layer => layer.start <= distance);
      if (drop.parentNode !== group) group.append(drop);
      drop.textContent = pick(text, first - slot);
      drop.setAttribute('transform', `translate(${x} ${y})`);
      drop.classList.toggle('covered', distance < 9 || distance > total - 9);
    });
    rising.forEach((drop, slot) => {
      const y = 100 - travelled % SPACING - slot * SPACING;
      drop.textContent = pick(before, first - slot);
      drop.setAttribute('y', y);
      drop.classList.toggle('covered', y > BRANCH_BOTTOM || y < BRANCH_TOP);
    });
  }

  function tick(time) {
    travelled += SPEED * Math.min(0.05, (time - (lastTime ?? time)) / 1000);
    lastTime = time;
    step();
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    lastTime = undefined;
    step();
    if (!paused) frame = requestAnimationFrame(tick);
  }

  run();
  return {
    show(input, result) {
      before = characters(input) ?? IDLE;
      after = characters(result) ?? before;
      if (paused) step();
    },
    setPaused(value) {
      paused = value;
      run();
    },
  };
}
