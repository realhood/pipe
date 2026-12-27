// Keeps numbers exactly as written, so long IDs are not rounded.
// shortcut: browsers without JSON.rawJSON still round integers above 2^53, drop this note once they are gone
export const parseJson = text => JSON.parse(text, (key, value, context) =>
  typeof value === 'number' && JSON.rawJSON && context?.source ? JSON.rawJSON(context.source) : value);

// Numbers from parseJson are objects too, so a plain typeof check is not enough.
export const isObject = value => value !== null && typeof value === 'object' && !JSON.isRawJSON?.(value);
