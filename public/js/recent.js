// Remembers which tools were used last. Only their names are stored, never any text.
import { TOOLS } from './tools/index.js';

const KEY = 'recent-tools';
const LIMIT = 8;

let recent = read();

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved.filter(id => TOOLS.has(id)).slice(0, LIMIT) : [];
  } catch {
    return []; // storage can be blocked or damaged
  }
}

export const recentTools = () => recent;

export function rememberTool(id) {
  recent = [id, ...recent.filter(other => other !== id)].slice(0, LIMIT);
  try { localStorage.setItem(KEY, JSON.stringify(recent)); } catch { /* the list lasts until the page closes */ }
}
