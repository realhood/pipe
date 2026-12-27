// Helpers shared by several tool groups.

export const lines = text => text.split(/\r?\n/);
export const eachLine = fn => text => lines(text).map(fn).join('\n');

export const toBytes = text => new TextEncoder().encode(text);
export function fromBytes(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(bytes));
  } catch {
    throw new Error('This decodes to binary data, not text.');
  }
}
