// The live pipe between the two boxes. Characters of the visitor's own text flow through it.
// Each step is a numbered valve with a tap, and past a valve the pipe carries that step's output.
// It looks like the pipe in the logo: the same outline, letters and taps.

const SVG = 'http://www.w3.org/2000/svg';
const SPEED = 42; // pixels per second
const SPACING = 17; // pixels between characters
const EDGE = 24; // distance from the pipe's ends to the top and bottom of the boxes
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

function draw(tag, attributes, parent) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  parent?.append(element);
  return element;
}

// A snake from the top left to the bottom right that swings from side to side at the valves.
function route(width, height, valves) {
  const drop = (height - 2 * EDGE) / (valves + 1);
  const points = [[0, EDGE]];
  for (let i = 0; i < valves; i++) points.push([width * (valves === 1 ? 0.5 : i % 2 ? 0.28 : 0.72), EDGE + drop * (i + 1)]);
  points.push([width, height - EDGE]);

  const last = points.length - 1;
  const curves = points.slice(1).map(([x, y], i) => {
    const [fromX, fromY] = points[i];
    // Level where the pipe meets a box, smooth everywhere else.
    const leave = i === 0 ? [width * 0.45, 0] : [(x - points[i - 1][0]) / 5, (y - points[i - 1][1]) / 5];
    const arrive = i + 1 === last ? [width * 0.45, 0] : [(points[i + 2][0] - fromX) / 5, (points[i + 2][1] - fromY) / 5];
    return `C${fromX + leave[0]} ${fromY + leave[1]} ${x - arrive[0]} ${y - arrive[1]} ${x} ${y}`;
  });
  return { points, curves, start: `M0 ${EDGE}` };
}

// The tap of the logo, standing on the pipe at x y and turned by `angle` degrees.
function drawTap(parent, x, y, angle, scale) {
  const tap = draw('g', { class: 'tap', transform: `translate(${x} ${y}) rotate(${angle}) scale(${scale})` }, parent);
  draw('path', { d: 'M-4 -17V-26M4 -17V-26' }, tap);
  draw('rect', { x: -11, y: -18, width: 22, height: 7, rx: 2.5 }, tap);
  draw('rect', { x: -15, y: -36, width: 30, height: 11, rx: 5.5 }, tap);
  draw('circle', { cy: -30.5, r: 3 }, tap);
}

export function createPipe(button, { onPause }) {
  const svg = button.querySelector('svg');
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = stillness.matches;
  let flow = { stages: [''], steps: [], failed: undefined };
  let characters = [];
  let line, radius, covers = [], valveDistances = [], valves = [], drops = [];
  let travelled = 0, lastTime, frame;

  function rebuild() {
    const { clientWidth: width, clientHeight: height } = button;
    svg.replaceChildren();
    drops = [];
    valves = [];
    if (!width || !height) return;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const { points, curves, start } = route(width, height, flow.steps.length);
    const path = start + curves.join('');
    // With many steps the bends come close together, so the pipe gets thinner.
    const scale = Math.max(0.6, Math.min(1, (height - 2 * EDGE) / (flow.steps.length + 1) / 34));
    svg.style.setProperty('--scale', scale);
    radius = 10 * scale;
    flow.steps.forEach((_, i) => {
      const [x, y] = points[i + 1];
      // Outwards at a bend. A single valve sits on a slope, so its tap leans with it.
      const angle = flow.steps.length === 1 ? 58 : i % 2 ? -90 : 90;
      drawTap(draw('g', { class: i === flow.failed ? 'failed' : '' }, svg), x, y, angle, scale);
    });
    draw('path', { d: path, class: 'wall' }, svg);
    line = draw('path', { d: path, class: 'bore' }, svg);
    valveDistances = flow.steps.map((_, i) =>
      draw('path', { d: start + curves.slice(0, i + 1).join('') }).getTotalLength());

    // Characters stop in front of a valve that failed.
    const end = flow.failed === undefined ? line.getTotalLength() : valveDistances[flow.failed] - SPACING;
    const layer = draw('g', { class: flow.failed === undefined ? 'drops' : 'drops stuck' }, svg);
    drops = Array.from({ length: Math.max(0, Math.ceil(end / SPACING)) }, () => draw('text', {}, layer));

    covers = [[0, 12], [line.getTotalLength(), 12], ...valveDistances.map(distance => [distance, radius + 5])];
    valves = flow.steps.map((id, i) => {
      const [x, y] = points[i + 1];
      const valve = draw('g', { class: i === flow.failed ? 'valve failed' : 'valve', transform: `translate(${x} ${y})` }, svg);
      draw('title', {}, valve).textContent = id;
      draw('circle', { r: radius }, valve);
      draw('text', { 'font-size': radius * 1.15 }, valve).textContent = i === flow.failed ? '×' : i + 1;
      return valve;
    });
    draw('rect', { class: 'flange', x: 0, y: EDGE - 17, width: 6, height: 34 }, svg);
    draw('rect', { class: 'flange', x: width - 6, y: height - EDGE - 17, width: 6, height: 34 }, svg);
    place();
  }

  function place() {
    const shift = travelled % SPACING;
    const first = Math.floor(travelled / SPACING);
    drops.forEach((drop, slot) => {
      const distance = shift + slot * SPACING;
      // Nothing shows under a valve or an end, so characters never look cut in half.
      const covered = covers.some(([at, size]) => Math.abs(at - distance) < size);
      drop.classList.toggle('covered', covered);
      if (covered) return;
      const stage = characters[valveDistances.filter(valve => valve < distance).length] ?? characters.at(-1);
      // Each character keeps its number for the whole trip, so its place in the text stays the same.
      const number = first - slot;
      const { x, y } = line.getPointAtLength(distance);
      drop.textContent = stage[((number % stage.length) + stage.length) % stage.length];
      drop.setAttribute('transform', `translate(${x} ${y})`);
    });
    // A valve swells as a character goes through it.
    valves.forEach((valve, i) => {
      const near = Math.cos(((valveDistances[i] - shift) / SPACING) * 2 * Math.PI);
      valve.querySelector('circle').setAttribute('transform', `scale(${1 + 0.07 * near})`);
    });
  }

  function tick(time) {
    travelled += SPEED * Math.min(0.05, (time - (lastTime ?? time)) / 1000);
    lastTime = time;
    place();
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    lastTime = undefined;
    const moving = !paused && !flow.still && flow.failed === undefined && drops.length > 0;
    if (moving) frame = requestAnimationFrame(tick);
  }

  function labelButton() {
    button.title = paused ? 'Start the flow' : 'Pause the flow';
    button.setAttribute('aria-label', `${button.title} animation`);
  }

  function toggle() {
    paused = !paused;
    onPause(paused);
    labelButton();
    run();
  }

  button.addEventListener('click', toggle);
  new ResizeObserver(() => { rebuild(); run(); }).observe(button);
  labelButton();

  return {
    toggle,
    // `stages` holds the beginning of the text before the first step and after each step that worked.
    // With `still`, for large texts, nothing moves.
    show(next) {
      // While somebody types, only the letters change. Drawing the pipe again would make it flicker.
      const isSame = String(next.steps) === String(flow.steps) && next.failed === flow.failed && next.still === flow.still;
      flow = next;
      characters = flow.stages.map(text => {
        const found = [...text.slice(0, 400)].filter(c => VISIBLE.test(c));
        return found.length ? found : ['·'];
      });
      if (isSame && line) place();
      else {
        rebuild();
        run();
      }
    },
  };
}
