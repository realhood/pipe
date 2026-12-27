import { createStep } from './steps.js';
import { TOOLS } from './tools/index.js';

// What the visitor should know about one step that worked: { text, label?, swap? } or nothing.
function noticeFor(tool, before, after, reported) {
  if (before && !after) return { text: reported ? `Nothing is left after this step. ${reported}` : 'Nothing is left after this step.' };
  const told = reported ?? tool.tell?.(before, after);
  if (told) return typeof told === 'string' ? { text: told } : told;
  if (before && before === after) return { text: 'This step had nothing to change.' };
}

// Runs the steps in order. On a failure it returns { failed, message } instead of { text }.
// `stages` holds the starting text and the output of each step that worked, `notices` what to know about them.
export async function runSteps(text, steps) {
  const stages = [text];
  const notices = [];
  for (const [i, { id, values }] of steps.entries()) {
    const tool = TOOLS.get(id);
    try {
      const result = await tool.run(text, values);
      text = result.text ?? result;
      const notice = noticeFor(tool, stages.at(-1), text, result.tell);
      if (notice) notices.push({ step: i, ...notice });
      stages.push(text);
    } catch (error) {
      return { failed: i, message: `${id}: ${error.message}`, stages, notices };
    }
  }
  return { text, stages, notices };
}

// Suggests only tools that work on this text and change it.
export async function suggest(text) {
  const candidates = [...TOOLS.values()].filter(tool => tool.looks?.test(text));
  const results = await Promise.all(candidates.map(tool => runSteps(text, [createStep(tool.id)])));
  return candidates.filter((_, i) => results[i].text !== undefined && results[i].text !== text);
}

// Tools whose name or description contains every typed word. The closest names come first.
export function search(query) {
  const words = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const matches = text => words.every(word => text.toLowerCase().includes(word));
  const tools = [...TOOLS.values()].filter(tool => !tool.hidden);
  const typed = words.join('-');
  const rank = tool => tool.id === typed ? 0 : tool.id.startsWith(typed) ? 1 : tool.id.includes(typed) ? 2 : 3;
  const byName = tools.filter(tool => matches(tool.id)).sort((a, b) => rank(a) - rank(b));
  return [...byName, ...tools.filter(tool => !byName.includes(tool) && matches(tool.about))];
}
