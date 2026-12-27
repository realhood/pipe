import { fromBytes, quote, toBytes } from './text.js';

export function toBase64(text) {
  const bytes = toBytes(text);
  let binary = '';
  // In blocks, because a function takes only so many values at once.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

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
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return fromBytes(bytes);
}
