import { inspectJson } from './json-problem.js';

// Keeps numbers exactly as written, so long IDs are not rounded.
// shortcut: browsers without JSON.rawJSON still round integers above 2^53, drop this note once they are gone
export function parseJson(text) {
  const clean = text.replace(/^\ufeff/, '');
  try {
    return JSON.parse(clean, (key, value, context) =>
      typeof value === 'number' && JSON.rawJSON && context?.source ? JSON.rawJSON(context.source) : value);
  } catch (error) {
    throw new Error(inspectJson(clean).problem ?? error.message);
  }
}

// Numbers from parseJson are objects too, so a plain typeof check is not enough.
export const isObject = value => value !== null && typeof value === 'object' && !JSON.isRawJSON?.(value);
