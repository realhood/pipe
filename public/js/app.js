import { createCompare } from './compare.js';
import { createLogo } from './logo.js';
import { createPipe } from './pipe.js';
import { makeReorderable } from './reorder.js';
import { recentTools, rememberTool } from './recent.js';
import { runSteps, search, suggest } from './pipeline.js';
import { drawSettings } from './settings.js';
import { createStep, stepsFromHash, stepsToHash } from './steps.js';
import { GROUPS, TOOLS } from './tools/index.js';
import { count } from './tools/text.js';

const $ = id => document.getElementById(id);
const input = $('input');
const output = $('output');
const searchBox = $('search');
const logo = createLogo($('logo'), { onTurn: () => pipe.toggle() });
const pipe = createPipe($('pipe'), { onPause: logo.setPaused });
const compare = createCompare($('compare'), () => update());
let steps = stepsFromHash(location.hash);

// Not a step, because it needs two texts, but people look for it among the tools.
const COMPARE = { id: 'compare-texts', about: 'See the differences between two texts, also called a diff', open: () => openCompare(true) };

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

// Browsers refuse too many address changes in a row, so it waits until the typing stops.
let addressTimer;

function updateAddress() {
  clearTimeout(addressTimer);
  addressTimer = setTimeout(() => {
    history.replaceState(null, '', steps.length ? stepsToHash(steps) : location.pathname);
  }, 250);
}

function setSteps(next) {
  steps = next;
  updateAddress();
  drawSteps();
  update();
}

function changeSetting(step, name, value) {
  step.values[name] = value;
  updateAddress();
  update();
}

function addStep(id) {
  rememberTool(id);
  drawRecent();
  setSteps([...steps, createStep(id)]);
  // The first field is what the visitor needs next.
  if (TOOLS.get(id).settings) $('settings').lastElementChild.querySelector('input[type="text"]').focus({ preventScroll: true });
}

function drawRecent() {
  const ids = recentTools();
  $('recent').replaceChildren(
    make('span', ids.length ? 'Recent' : 'Tools you use will wait here for next time.'),
    ...ids.map(id => makeToolButton(TOOLS.get(id))),
  );
}

function drawSteps() {
  $('steps').replaceChildren(...steps.map(({ id }) => {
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
  drawSettings($('settings'), steps, changeSetting);
  $('link').disabled = $('clear').disabled = !steps.length;
}

function moveStep(from, to) {
  const [step] = steps.splice(from, 1);
  steps.splice(to, 0, step);
  updateAddress();
  drawSettings($('settings'), steps, changeSetting);
  $('order').textContent = `${step.id} is now step ${to + 1} of ${steps.length}`;
  update();
}

// What each step did, with a button where there is a choice.
function drawNotices(notices) {
  $('notices').replaceChildren(...notices.map(({ step, text, label, swap }) => {
    const item = make('li', '');
    item.append(make('b', steps[step].id), ` ${text} `);
    if (swap) item.append(makeButton(label, () => setSteps(steps.with(step, createStep(swap)))));
    return item;
  }));
}

// Result

const countText = text => [
  count([...text].length, 'char'),
  count(text.split(/\s+/).filter(Boolean).length, 'word'),
  count(text.split('\n').length, 'line'),
].join(', ');

let latestUpdate = 0;

async function update() {
  const thisUpdate = ++latestUpdate;
  // Without text there is nothing to run, so opening a shared link shows no error.
  const result = input.value ? await runSteps(input.value, steps) : { text: '', stages: [''], notices: [] };
  const ideas = result.text ? await suggest(result.text) : [];
  const compared = compare.isOpen ? await prepareCompare(result) : undefined;
  if (thisUpdate !== latestUpdate) return; // a newer edit is already being worked on

  [...$('steps').children].forEach((item, i) => item.classList.toggle('failed', i === result.failed));
  logo.show(input.value, result.text ?? '');
  drawNotices(result.notices);
  pipe.show({ stages: result.stages, steps: steps.map(step => step.id), failed: result.failed });
  if (compared) compare.show(compared);
  output.value = result.text ?? '';
  $('error').textContent = result.message ?? '';
  $('count').textContent = output.value && countText(output.value);
  $('copy').disabled = $('reuse').disabled = !output.value;
  $('suggestions').replaceChildren(
    ...(ideas.length ? ['try '] : []),
    ...ideas.map(tool => makeButton(tool.id, () => addStep(tool.id))),
  );
}

// Compare

async function prepareCompare(result) {
  if (result.text === undefined) return { problem: 'Fix the failed step first.' };
  if (!input.value) return { problem: 'Put the first text in the Text box above.' };
  if (!compare.other) {
    return steps.length
      ? { left: { name: 'Text', text: input.value }, right: { name: 'Result', text: result.text } }
      : { problem: 'Paste the second text below.' };
  }
  const second = await runSteps(compare.other, steps);
  if (second.text === undefined) return { problem: `The second text fails at a step. ${second.message}` };
  const after = steps.length ? ', after your steps' : '';
  return { left: { name: `First text${after}`, text: result.text }, right: { name: `Second text${after}`, text: second.text } };
}

function openCompare(isOpen) {
  $('open-compare').setAttribute('aria-expanded', isOpen);
  compare.open(isOpen);
}

// List of tools

const describe = tool => `${tool.id}: ${tool.about}`;
const showAbout = text => { $('about').textContent = text; };
let restingAbout = '';

function makeToolButton(tool, className) {
  const button = makeButton(tool.id, tool.open ?? (() => addStep(tool.id)), className);
  button.title = tool.about;
  for (const type of ['mouseenter', 'focus']) button.addEventListener(type, () => showAbout(describe(tool)));
  for (const type of ['mouseleave', 'blur']) button.addEventListener(type, () => showAbout(restingAbout));
  return button;
}

function findTools(typed) {
  const words = typed.toLowerCase().split(/[\s-]+/);
  const isCompare = words.every(word => describe(COMPARE).toLowerCase().includes(word));
  const byName = words.every(word => COMPARE.id.includes(word));
  return !isCompare ? search(typed) : byName ? [COMPARE, ...search(typed)] : [...search(typed), COMPARE];
}

function drawList() {
  const typed = searchBox.value.trim();
  const found = findTools(typed);
  const next = typed ? found[0] : undefined;
  restingAbout = next ? `Enter ${next.open ? 'opens' : 'adds'} ${describe(next)}`
    : typed ? 'No tool matches that. Try a shorter word.'
    : `${found.length - 1} tools. Pick several, then drag the steps to change their order.`;
  showAbout(restingAbout);

  $('list').replaceChildren(...Object.entries({ ...GROUPS, Compare: [COMPARE] }).flatMap(([group, tools]) => {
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
    const [tool] = findTools(typed);
    if (!tool) return;
    searchBox.value = '';
    drawList();
    if (tool.open) tool.open();
    else addStep(tool.id);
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
$('open-compare').addEventListener('click', () => openCompare(!compare.isOpen));
$('close-compare').addEventListener('click', () => {
  openCompare(false);
  $('open-compare').focus();
});
$('clear').addEventListener('click', () => setSteps([]));
$('link').addEventListener('click', () => copy(new URL(stepsToHash(steps), location.href).href, 'Link copied. It holds the steps and their settings, not your text.'));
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
