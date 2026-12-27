import { fromBytes, toBytes } from './text.js';

export const toBase64 = text => btoa(Array.from(toBytes(text), b => String.fromCharCode(b)).join(''));
export function fromBase64(text) {
  let binary;
  try {
    binary = atob(text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    throw new Error('This is not valid Base64.');
  }
  return fromBytes(Array.from(binary, c => c.charCodeAt(0)));
}
