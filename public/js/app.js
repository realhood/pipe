import { createLogo } from './logo.js';
import { createPipe } from './pipe.js';
import { makeReorderable } from './reorder.js';
import { recentTools, rememberTool } from './recent.js';
import { runSteps, search, stepsFromHash, stepsToHash, suggest } from './pipeline.js';
import { GROUPS, TOOLS } from './tools/index.js';

const $ = id => document.getElementById(id);
const input = $('input');
const output = $('output');
const searchBox = $('search');
const logo = createLogo($('logo'));
const pipe = createPipe($('pipe'), { onPause: logo.setPaused });
let steps = stepsFromHash(location.hash);

function make(tag, text, className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function makeButton(text, onClick, className) {
  const button = make('button', text, className);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

// Steps

function setSteps(next) {
  steps = next;
  history.replaceState(null, '', steps.length ? stepsToHash(steps) : location.pathname);
  drawSteps();
  update();
}

function addStep(id) {
  rememberTool(id);
  drawRecent();
  setSteps([...steps, id]);
}

function drawRecent() {
  const ids = recentTools();
  $('recent').replaceChildren(
    make('span', ids.length ? 'Recent' : 'Tools you use will wait here for next time.'),
    ...ids.map(id => makeToolButton(TOOLS.get(id))),
  );
}

function drawSteps() {
  $('steps').replaceChildren(...steps.map(id => {
    const item = make('li', '');
    // The place in the list can change by dragging, so it is looked up when it is needed.
    const place = () => [...$('steps').children].indexOf(item);
    const handle = makeButton(id, () => {}, 'handle');
    handle.title = 'Drag to change the order, or use the left and right arrow keys';
    handle.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');
    const remove = makeButton('×', () => {
      setSteps(steps.toSpliced(place(), 1));
      searchBox.focus({ preventScroll: true });
    }, 'remove');
    remove.setAttribute('aria-label', `Remove ${id}`);
    item.append(handle, remove);
    return item;
  }));
  $('link').disabled = $('clear').disabled = !steps.length;
}

function moveStep(from, to) {
  const [id] = steps.splice(from, 1);
  steps.splice(to, 0, id);
  history.replaceState(null, '', stepsToHash(steps));
  $('order').textContent = `${id} is now step ${to + 1} of ${steps.length}`;
  update();
}

// What each step did, with a button where there is a choice.
function drawNotices(notices) {
  $('notices').replaceChildren(...notices.map(({ step, text, label, swap }) => {
    const item = make('li', '');
    item.append(make('b', steps[step]), ` ${text} `);
    if (swap) item.append(makeButton(label, () => setSteps(steps.with(step, swap))));
    return item;
  }));
}

// Result

const countText = text =>
  `${[...text].length} chars, ${text.split(/\s+/).filter(Boolean).length} words, ${text.split('\n').length} lines`;

let latestUpdate = 0;

async function update() {
  const thisUpdate = ++latestUpdate;
  // Without text there is nothing to run, so opening a shared link shows no error.
  const result = input.value ? await runSteps(input.value, steps) : { text: '', stages: [''], notices: [] };
  const ideas = result.text ? await suggest(result.text) : [];
  if (thisUpdate !== latestUpdate) return; // a newer edit is already being worked on

  [...$('steps').children].forEach((item, i) => item.classList.toggle('failed', i === result.failed));
  logo.show(input.value, result.text ?? '');
  drawNotices(result.notices);
  pipe.show({ stages: result.stages, steps, failed: result.failed });
  output.value = result.text ?? '';
  $('error').textContent = result.message ?? '';
  $('count').textContent = output.value && countText(output.value);
  $('copy').disabled = $('reuse').disabled = !output.value;
  $('suggestions').replaceChildren(
    ...(ideas.length ? ['try '] : []),
    ...ideas.map(tool => makeButton(tool.id, () => addStep(tool.id))),
  );
}

// List of tools

const describe = tool => `${tool.id}: ${tool.about}`;
const showAbout = text => { $('about').textContent = text; };
let restingAbout = '';

function makeToolButton(tool, className) {
  const button = makeButton(tool.id, () => addStep(tool.id), className);
  button.title = tool.about;
  for (const type of ['mouseenter', 'focus']) button.addEventListener(type, () => showAbout(describe(tool)));
  for (const type of ['mouseleave', 'blur']) button.addEventListener(type, () => showAbout(restingAbout));
  return button;
}

function drawList() {
  const typed = searchBox.value.trim();
  const found = search(typed);
  const next = typed ? found[0] : undefined;
  restingAbout = next ? `Enter adds ${describe(next)}`
    : typed ? 'No tool matches that. Try a shorter word.'
    : `${found.length} tools. Pick several, then drag the steps to change their order.`;
  showAbout(restingAbout);

  $('list').replaceChildren(...Object.entries(GROUPS).flatMap(([group, tools]) => {
    const visible = tools.filter(tool => found.includes(tool));
    if (!visible.length) return [];
    const list = make('ul', '');
    list.append(...visible.map(tool => {
      const item = make('li', '');
      item.append(makeToolButton(tool, tool === next ? 'next' : ''));
      return item;
    }));
    const section = make('section', '');
    section.append(make('h2', group), list);
    return [section];
  }));
}

function onSearchKey(event) {
  const typed = searchBox.value.trim();
  if (event.key === 'Enter' && typed) {
    const [tool] = search(typed);
    if (!tool) return;
    searchBox.value = '';
    drawList();
    addStep(tool.id);
  } else if (event.key === 'Backspace' && !searchBox.value && steps.length) {
    setSteps(steps.slice(0, -1));
  }
}

// Dragging the corner of one box resizes the other one too.
let boxHeight = '';
const matchHeight = new ResizeObserver(() => {
  const dragged = [input, output].find(box => box.style.height && box.style.height !== boxHeight);
  if (!dragged) return;
  boxHeight = dragged.style.height;
  input.style.height = output.style.height = boxHeight;
});
matchHeight.observe(input);
matchHeight.observe(output);

// Copying

let hideStatus;

async function copy(text, done) {
  let message = done;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    message = 'Your browser did not allow copying.';
  }
  $('status').textContent = message;
  clearTimeout(hideStatus);
  hideStatus = setTimeout(() => { $('status').textContent = ''; }, 2500);
}

input.addEventListener('input', update);
searchBox.addEventListener('input', drawList);
searchBox.addEventListener('keydown', onSearchKey);
$('clear').addEventListener('click', () => setSteps([]));
$('link').addEventListener('click', () => copy(new URL(stepsToHash(steps), location.href).href, 'Link copied. It holds the steps, not your text.'));
$('copy').addEventListener('click', () => copy(output.value, 'Result copied.'));
$('reuse').addEventListener('click', () => {
  input.value = output.value;
  setSteps([]);
  input.focus();
});
addEventListener('hashchange', () => {
  if (location.hash === '#privacy') return;
  steps = stepsFromHash(location.hash);
  drawSteps();
  update();
});

makeReorderable($('steps'), '.handle', moveStep);
drawSteps();
drawRecent();
drawList();
update();
