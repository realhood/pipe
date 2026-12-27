// A step is one tool with its settings: { id, values }.
// A tool lists its settings as { name, label, type: 'text' | 'choice' | 'check', value, options? },
// where `value` is what the visitor starts with.

import { TOOLS } from './tools/index.js';

const settingsOf = id => TOOLS.get(id).settings ?? [];

export const createStep = (id, values = {}) => ({
  id,
  values: { ...Object.fromEntries(settingsOf(id).map(setting => [setting.name, setting.value])), ...values },
});

// Chat apps cut links at a closing bracket, which encodeURIComponent leaves as it is.
const encode = text => encodeURIComponent(text).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// Links look like #split-text:by=%3B,sort-lines. Browsers never send this part to a server.
// Only settings that differ from the start are written, so most links stay short.
export const stepsToHash = steps => '#' + steps.map(({ id, values }) => {
  const changed = settingsOf(id).filter(setting => values[setting.name] !== setting.value)
    .map(({ name }) => `${name}=${encode(values[name] === true ? 'yes' : values[name] === false ? 'no' : values[name])}`);
  return changed.length ? `${id}:${changed.join(';')}` : id;
}).join(',');

// Anybody can write a link, so unknown tools, settings and choices are ignored.
function readValues(id, text) {
  const written = new Map(text.split(';').map(part => {
    const [name, value = ''] = part.split('=');
    try { return [name, decodeURIComponent(value)]; } catch { return [name]; }
  }));
  return Object.fromEntries(settingsOf(id).flatMap(({ name, type, options }) => {
    const value = written.get(name);
    if (value === undefined) return [];
    if (type === 'check') return value === 'yes' || value === 'no' ? [[name, value === 'yes']] : [];
    if (type === 'choice') return options.includes(value) ? [[name, value]] : [];
    return [[name, value]];
  }));
}

export const stepsFromHash = hash => hash.slice(1).split(',').flatMap(part => {
  const [id, settings = ''] = part.split(':');
  return TOOLS.has(id) ? [createStep(id, readValues(id, settings))] : [];
});
