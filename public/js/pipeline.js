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
// `stages` holds the beginning of the text before the first step and after each one that worked, for the
// picture of the pipe. `notices` holds what to know about the steps.
const beginning = text => text.slice(0, 400);

export async function runSteps(text, steps, onStep) {
  const stages = [beginning(text)];
  const notices = [];
  for (const [i, { id, values }] of steps.entries()) {
    const tool = TOOLS.get(id);
    const before = text;
    onStep?.(i);
    try {
      const result = await tool.run(text, values);
      text = result.text ?? result;
      const notice = noticeFor(tool, before, text, result.tell);
      if (notice) notices.push({ step: i, ...notice });
      stages.push(beginning(text));
    } catch (error) {
      // Browsers cannot hold a text above about 500 million characters.
      const isTooLarge = error instanceof RangeError && /string length|too long|allocation|array length/i.test(error.message);
      return { failed: i, message: `${id}: ${isTooLarge ? 'The result is too large for a browser. Split the file into smaller parts first.' : error.message}`, stages, notices };
    }
  }
  return { text, stages, notices };
}

const LARGE = 200_000; // characters

// Suggests only tools that work on this text and change it.
export async function suggest(text) {
  // Trying tools on a large text takes long, so there the start and the end have to be enough.
  if (text.length > LARGE) {
    const sample = text.slice(0, 20_000) + text.slice(-20_000);
    return [...TOOLS.values()].filter(tool => tool.looks?.test(sample));
  }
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
