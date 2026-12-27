import { TOOLS } from './tools/index.js';

// The steps live in the address after the #, which browsers never send to a server.
export const stepsFromHash = hash => hash.slice(1).split(',').filter(id => TOOLS.has(id));
export const stepsToHash = steps => '#' + steps.join(',');

// Runs the steps in order. On a failure it returns { failed, message } instead of { text }.
// `stages` always holds the starting text and the output of each step that worked.
export async function runSteps(text, steps) {
  const stages = [text];
  for (const [i, id] of steps.entries()) {
    try {
      text = await TOOLS.get(id).run(text);
      stages.push(text);
    } catch (error) {
      return { failed: i, message: `${id}: ${error.message}`, stages };
    }
  }
  return { text, stages };
}

// Suggests only tools that work on this text and change it.
export async function suggest(text) {
  const candidates = [...TOOLS.values()].filter(tool => tool.looks?.test(text));
  const results = await Promise.all(candidates.map(tool => runSteps(text, [tool.id])));
  return candidates.filter((_, i) => results[i].text !== undefined && results[i].text !== text);
}

// Tools whose name or description contains every typed word, name matches first.
export function search(query) {
  const words = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const matches = text => words.every(word => text.toLowerCase().includes(word));
  const tools = [...TOOLS.values()];
  const byName = tools.filter(tool => matches(tool.id));
  return [...byName, ...tools.filter(tool => !byName.includes(tool) && matches(tool.about))];
}
