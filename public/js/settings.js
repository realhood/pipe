// Draws one row of fields for each step that has settings.

import { TOOLS } from './tools/index.js';

function makeField({ name, label, type, options }, step, onChange) {
  const box = document.createElement('label');
  box.className = type;
  const field = document.createElement(type === 'choice' ? 'select' : 'input');
  if (type === 'choice') field.append(...options.map(option => new Option(option, option)));
  else field.type = type === 'check' ? 'checkbox' : 'text';
  if (type === 'check') field.checked = step.values[name];
  else field.value = step.values[name];
  Object.assign(field, { autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  if (type === 'text') field.dir = 'auto';
  field.addEventListener('input', () => onChange(step, name, type === 'check' ? field.checked : field.value));
  box.append(...(type === 'check' ? [field, label] : [label, field]));
  return box;
}

export function drawSettings(list, steps, onChange) {
  list.replaceChildren(...steps.flatMap((step, i) => {
    const { settings } = TOOLS.get(step.id);
    if (!settings) return [];
    const row = document.createElement('li');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Settings of step ${i + 1}, ${step.id}`);
    const title = document.createElement('b');
    title.textContent = step.id;
    row.append(title, ...settings.map(setting => makeField(setting, step, onChange)));
    return [row];
  }));
}
