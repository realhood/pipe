// Helpers shared by several tool groups.

export const lines = text => text.split(/\r?\n/);

// Runs a tool on each line, and says which line an error is about.
export const eachLine = fn => text => {
  const all = lines(text);
  return all.map((line, i) => {
    try {
      return fn(line, i);
    } catch (error) {
      throw all.length > 1 ? new Error(`Line ${i + 1}: ${error.message}`) : error;
    }
  }).join('\n');
};

// A line break at the very end closes the last line. It does not start another, empty one.
export const wholeLines = fn => text => {
  const [end = ''] = text.match(/\r?\n$/) ?? [];
  return fn(text.slice(0, text.length - end.length)) + (end && '\n');
};

// Quotes the visitor's text in a message, without filling the page with it.
export const quote = text => `“${text.length > 40 ? `${text.slice(0, 40)}…` : text}”`;

export const count = (number, one, many = one.endsWith('s') ? `${one}es` : `${one}s`) => `${number} ${number === 1 ? one : many}`;

// In a one-line field, \n and \t are the only way to write a line break and a tab.
export const readEscapes = text => text.replace(/\\([nt\\])/g, (_, letter) => ({ n: '\n', t: '\t', '\\': '\\' })[letter]);

export const toBytes = text => new TextEncoder().encode(text);

export function fromBytes(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(bytes));
  } catch {
    throw new Error('This decodes to a file or other binary data, not text.');
  }
}
