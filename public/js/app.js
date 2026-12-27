import { createCompare } from './compare.js';
import { acceptDrops, nameForResult, readFile, saveFile } from './files.js';
import { createLogo } from './logo.js';
import { createPipe } from './pipe.js';
import { makeReorderable } from './reorder.js';
import { recentTools, rememberTool } from './recent.js';
import { search } from './pipeline.js';
import { startJob, stopJob, warmUp } from './runner.js';
import { isSaved, removePipeline, savedPipelines, savePipeline } from './saved.js';
import { drawSettings } from './settings.js';
import { createStep, stepsFromHash, stepsToHash } from './steps.js';
import { createTextBox } from './text-box.js';
import { GROUPS, TOOLS } from './tools/index.js';

const $ = id => document.getElementById(id);
const searchBox = $('search');
const logo = createLogo($('logo'), { onTurn: () => pipe.toggle() });
const pipe = createPipe($('pipe'), { onPause: logo.setPaused });
const compare = createCompare($('compare'), () => update());
const input = createTextBox($('input'), $('input-info'), () => update());
const output = createTextBox($('output'), $('output-info'));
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
  if (!steps.length) openSaveForm(false);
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
  $('save').disabled = $('link').disabled = $('clear').disabled = !steps.length;
}

// Saved pipelines

function openSaveForm(isOpen) {
  $('save-form').hidden = !isOpen;
  $('save').setAttribute('aria-expanded', isOpen);
  if (isOpen) $('save-name').focus();
}

function labelSaveForm() {
  $('save-form').querySelector('[type="submit"]').textContent = isSaved($('save-name').value.trim()) ? 'Replace' : 'Save';
}

function onSave(event) {
  event.preventDefault();
  const name = $('save-name').value.trim();
  if (!name || !steps.length) return;
  const worked = savePipeline(name, stepsToHash(steps));
  tell(worked ? `Saved “${name}” in this browser.` : 'Your browser did not allow saving. Copy the link instead.');
  if (!worked) return;
  $('save-name').value = '';
  labelSaveForm();
  openSaveForm(false);
  drawList();
}

// Saved pipelines appear among the tools, so the search finds them too.
const savedTools = () => savedPipelines().map(({ name, steps: hash }) => ({
  id: name,
  about: stepsFromHash(hash).map(step => step.id).join(' | '),
  open: () => setSteps(stepsFromHash(hash)),
  remove: () => {
    removePipeline(name);
    drawList();
    tell(`Deleted “${name}”.`, 'Undo', () => {
      savePipeline(name, hash);
      drawList();
      tell(`“${name}” is back.`);
    });
  },
}));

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

const PATIENCE = 300; // milliseconds before the page says that it is working

let latestUpdate = 0;
let waiting;

const describeSize = ({ chars, words, lines }) => [[chars, 'char'], [words, 'word'], [lines, 'line']]
  .map(([number, word]) => `${number.toLocaleString('en')} ${number === 1 ? word : `${word}s`}`).join(', ');

// With a large text, it waits until the typing in the settings stops.
function update() {
  clearTimeout(waiting);
  if (input.isLarge) waiting = setTimeout(run, 250);
  else run();
}

const EMPTY = { text: '', stages: [''], notices: [], ideas: [] };

async function run() {
  const thisUpdate = ++latestUpdate;
  const names = steps.map(step => step.id);
  if (!input.text && !compare.isOpen) {
    stopJob();
    $('working').hidden = true;
    show(EMPTY, names);
    return;
  }
  const showStep = i => { $('working-on').textContent = `Working on step ${i + 1} of ${names.length}, ${names[i]}`; };
  $('working-on').textContent = 'Working';
  const slow = setTimeout(() => { $('working').hidden = false; }, PATIENCE);
  let result;
  try {
    result = await startJob({ text: input.text, steps, comparing: compare.isOpen ? compare.options : undefined }, showStep);
  } catch (error) {
    result = { ...EMPTY, text: undefined, message: error.message };
  }
  clearTimeout(slow);
  if (thisUpdate !== latestUpdate) return; // a newer edit is already being worked on
  $('working').hidden = true;
  show(result ?? { ...EMPTY, text: undefined, message: 'Stopped. Change something to start again.' }, names);
}

function show(result, names) {
  output.set(result.text ?? '');
  // Large texts get no moving letters, so the browser has its hands free.
  const still = input.isLarge || output.isLarge;
  [...$('steps').children].forEach((item, i) => item.classList.toggle('failed', i === result.failed));
  logo.show(input.text.slice(0, 400), result.stages.at(-1), still);
  drawNotices(result.notices);
  pipe.show({ stages: result.stages, steps: names, failed: result.failed, still });
  if (result.compared) compare.show(result.compared);
  $('error').textContent = result.message ?? '';
  $('count').textContent = result.size ? describeSize(result.size) : '';
  $('copy').disabled = $('download').disabled = $('reuse').disabled = !output.text;
  $('suggestions').replaceChildren(
    ...(result.ideas.length ? ['try '] : []),
    ...result.ideas.map(id => makeButton(id, () => addStep(id))),
  );
}

// Compare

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
  const matches = text => words.every(word => text.toLowerCase().includes(word));
  const saved = savedTools().filter(tool => matches(tool.id));
  const compareFirst = matches(COMPARE.id) ? [COMPARE] : [];
  const compareLast = !compareFirst.length && matches(COMPARE.about) ? [COMPARE] : [];
  return [...saved, ...compareFirst, ...search(typed), ...compareLast];
}

function drawList() {
  const typed = searchBox.value.trim();
  const found = findTools(typed);
  const next = typed ? found[0] : undefined;
  const saved = found.filter(tool => tool.remove);
  restingAbout = next ? `Enter ${next.open ? 'opens' : 'adds'} ${describe(next)}`
    : typed ? 'No tool matches that. Try a shorter word.'
    : `${found.length - saved.length - 1} tools. Pick several, then drag the steps to change their order.`;
  showAbout(restingAbout);

  $('list').replaceChildren(...Object.entries({ Saved: saved, ...GROUPS, Compare: [COMPARE] }).flatMap(([group, tools]) => {
    const visible = tools.filter(tool => found.includes(tool));
    if (!visible.length) return [];
    const list = make('ul', '');
    list.append(...visible.map(tool => {
      const item = make('li', '');
      item.append(makeToolButton(tool, tool === next ? 'next' : ''));
      if (tool.remove) {
        const remove = makeButton('×', tool.remove, 'delete');
        remove.setAttribute('aria-label', `Delete ${tool.id}`);
        item.className = 'saved';
        item.append(remove);
      }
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
const boxes = [$('input'), $('output')];
let boxHeight = '';
const matchHeight = new ResizeObserver(() => {
  const dragged = boxes.find(box => box.style.height && box.style.height !== boxHeight);
  if (!dragged) return;
  boxHeight = dragged.style.height;
  for (const box of boxes) box.style.height = boxHeight;
});
for (const box of boxes) matchHeight.observe(box);

// Files

async function openFile(file, box = input) {
  if (!file) return;
  try {
    box.set(await readFile(file), file.name);
    tell(`${file.name} is open. It stays on your device.`);
    update();
  } catch (error) {
    tell(error.message, undefined, undefined, 10_000);
  }
}

// Short messages at the bottom, with a button when there is something to undo

let hideStatus;

function tell(message, label, action, time = action ? 8000 : 2500) {
  const [text, ...rest] = $('status').children;
  text.textContent = message;
  rest.forEach(button => button.remove());
  if (action) $('status').append(makeButton(label, action));
  clearTimeout(hideStatus);
  if (message) hideStatus = setTimeout(() => tell(''), time);
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    tell(done);
  } catch {
    tell('Your browser did not allow copying. For a large text, use Download.', undefined, undefined, 5000);
  }
}

searchBox.addEventListener('input', drawList);
searchBox.addEventListener('keydown', onSearchKey);
$('open-compare').addEventListener('click', () => openCompare(!compare.isOpen));
$('close-compare').addEventListener('click', () => {
  openCompare(false);
  $('open-compare').focus();
});
$('save').addEventListener('click', () => openSaveForm($('save-form').hidden));
$('save-cancel').addEventListener('click', () => {
  openSaveForm(false);
  $('save').focus();
});
$('save-name').addEventListener('input', labelSaveForm);
$('save-form').addEventListener('submit', onSave);
$('download').addEventListener('click', () => saveFile(output.text, nameForResult(input.name, steps.map(step => step.id))));
$('input').addEventListener('focus', warmUp, { once: true });
$('stop').addEventListener('click', stopJob);
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => {
  openFile($('file').files[0]);
  $('file').value = ''; // so that the same file can be opened again
});
const boxAt = target => target?.closest?.('#compare') ? compare.other : input;
acceptDrops((file, target) => openFile(file, boxAt(target)), target => {
  $('input').classList.toggle('dropping', Boolean(target) && boxAt(target) === input);
  $('other').classList.toggle('dropping', Boolean(target) && boxAt(target) === compare.other);
});
$('clear').addEventListener('click', () => setSteps([]));
$('link').addEventListener('click', () => copy(new URL(stepsToHash(steps), location.href).href, 'Link copied. It holds the steps and their settings, not your text.'));
$('copy').addEventListener('click', () => copy(output.text, 'Result copied.'));
$('reuse').addEventListener('click', () => {
  input.set(output.text);
  setSteps([]);
  $('input').focus();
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

addEventListener('storage', drawList); // another tab saved or deleted a pipeline

// Without internet the page opens from a copy that sw.js keeps. Private windows may refuse this.
navigator.serviceWorker?.register('sw.js')
  .then(() => navigator.serviceWorker.ready)
  .then(() => { $('offline').hidden = false; })
  .catch(() => {});
