// The logo: the word "Pipe" written by one long pipe that crosses over itself.
// The visitor's text runs through the letters, and past the i it is the result.
// The i is a valve that works: a click turns its wheel and stops the flow.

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
const VALVE = 7; // curves before the valve
const WHEEL = { x: 128, y: 26.5, rx: 22, ry: 8, spokes: 5, turns: 1.5 }; // a round wheel, seen a little from above
const TURN_TIME = 1; // seconds to open or close it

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

// Starts and ends gently, like a hand on a wheel.
const smooth = part => part * part * (3 - 2 * part);

export function createLogo(svg, { onTurn }) {
  const place = svg.querySelector('.line');
  const line = draw('path', { d: pathOf(0, CURVES.length) });
  const total = line.getTotalLength();
  const valveAt = lengthOf(VALVE);
  // A layer also repaints the last curve of the one before it, which hides the seam between them.
  const layers = LAYERS.map((from, i) => {
    const group = draw('g', {}, place);
    const d = pathOf(from, LAYERS[i + 1] ? LAYERS[i + 1] + 1 : CURVES.length);
    draw('path', { d, class: 'wall' }, group);
    draw('path', { d, class: 'bore' }, group);
    // Letters move up a layer half a letter early, or the new layer would cover half of them.
    return { group, start: Math.max(0, lengthOf(from) - 7) };
  });
  const spokes = Array.from({ length: WHEEL.spokes }, () => ['spoke-under', 'spoke'].map(name =>
    draw('line', { x1: WHEEL.x, y1: WHEEL.y, class: name }, svg.querySelector('.spokes'))));
  const drops = Array.from({ length: Math.floor(total / SPACING) }, () => draw('text', {}));

  let before = IDLE, after = IDLE;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let open = paused ? 0 : 1; // how far the valve is open
  let still = false; // large texts get a picture that does not move
  let travelled = 0, lastTime, frame;

  const pick = (text, number) => text[((number % text.length) + text.length) % text.length];

  function step() {
    const first = Math.floor(travelled / SPACING);
    drops.forEach((drop, slot) => {
      const distance = travelled % SPACING + slot * SPACING;
      const text = distance < valveAt ? before : after;
      const { x, y } = line.getPointAtLength(distance);
      const { group } = layers.findLast(layer => layer.start <= distance);
      if (drop.parentNode !== group) group.append(drop);
      drop.textContent = pick(text, first - slot);
      drop.setAttribute('transform', `translate(${x} ${y})`);
      drop.classList.toggle('covered', distance < 9 || distance > total - 9);
    });
    spokes.forEach((pair, i) => {
      const angle = 2 * Math.PI * (i / WHEEL.spokes + smooth(open) * WHEEL.turns);
      for (const spoke of pair) {
        spoke.setAttribute('x2', WHEEL.x + WHEEL.rx * Math.cos(angle));
        spoke.setAttribute('y2', WHEEL.y + WHEEL.ry * Math.sin(angle));
      }
    });
  }

  function tick(time) {
    const seconds = Math.min(0.05, (time - (lastTime ?? time)) / 1000);
    lastTime = time;
    open = Math.min(1, Math.max(0, open + (paused ? -1 : 1) * seconds / TURN_TIME));
    travelled += SPEED * smooth(open) * seconds;
    step();
    frame = !still && (open || !paused) ? requestAnimationFrame(tick) : undefined;
  }

  function run() {
    cancelAnimationFrame(frame);
    lastTime = undefined;
    step();
    if (!still && (open || !paused)) frame = requestAnimationFrame(tick);
  }

  svg.querySelector('.valve').addEventListener('click', onTurn);
  run();
  return {
    show(input, result, isStill = false) {
      if (still !== isStill) {
        still = isStill;
        run();
      }
      before = characters(input) ?? IDLE;
      after = characters(result) ?? before;
      if (paused || still) step();
    },
    setPaused(value) {
      paused = value;
      run();
    },
  };
}
