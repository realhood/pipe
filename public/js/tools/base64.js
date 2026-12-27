import { fromBytes, quote, toBytes } from './text.js';

export const toBase64 = text => btoa(Array.from(toBytes(text), b => String.fromCharCode(b)).join(''));
export function fromBase64(text) {
  const data = text.replace(/^\s*data:[^,]*;base64,/i, '').replace(/\s/g, '');
  const [wrong] = data.match(/[^\w+/=-]/u) ?? [];
  if (wrong) throw new Error(`Base64 has no ${quote(wrong)}. It uses only letters, digits, + / - _ and =.`);
  let binary;
  try {
    binary = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    throw new Error('This Base64 is cut off or damaged: its length is wrong.');
  }
  return fromBytes(Array.from(binary, c => c.charCodeAt(0)));
}
