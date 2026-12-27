import { latinDigits } from './digits.js';
import { eachLine, quote } from './text.js';

// Reads a whole number, with or without commas between the thousands.
export function readWhole(line) {
  const text = latinDigits(line).trim();
  const [, sign, digits] = text.match(/^([-−]?)(\d+|\d{1,3}(?:[,،٬]\d{3})+)$/) ?? [];
  if (digits) return { sign: sign && '-', digits: digits.replace(/\D/g, '') };
  if (/^[-−]?[\d,]*[.٫]\d+$/.test(text)) throw new Error(`${quote(text)} has a decimal part. This takes whole numbers only.`);
  if (/^\d+(\s+\d+)+$/.test(text)) throw new Error('Put each number on its own line.');
  throw new Error(`${quote(text)} is not a whole number.`);
}

// BigInt keeps every digit of long numbers.
const fromNumber = radix => eachLine(line => {
  if (!line.trim()) return line;
  const { sign, digits } = readWhole(line);
  return sign + BigInt(digits).toString(radix);
});

const toNumber = (pattern, prefix, name) => eachLine(line => {
  if (!line.trim()) return line;
  const text = latinDigits(line).trim();
  const [, sign, digits] = text.match(pattern) ?? [];
  if (!digits) throw new Error(`${quote(text)} is not ${name}. Put each number on its own line.`);
  return sign + BigInt(prefix + digits.replace(/[\s_]/g, '')).toString();
});

export default [
  { id: 'number-to-hex', about: 'Number 255 to ff', run: fromNumber(16) },
  { id: 'hex-to-number', about: 'Hexadecimal ff to 255', run: toNumber(/^(-?)(?:0x|#)?([\da-f]+)$/i, '0x', 'a hexadecimal number, which uses 0 to 9 and a to f') },
  { id: 'number-to-binary', about: 'Number 5 to 101', run: fromNumber(2) },
  { id: 'binary-to-number', about: 'Binary 101 to 5', run: toNumber(/^(-?)(?:0b)?([01][01\s_]*)$/i, '0b', 'a binary number, which uses only 0 and 1') },
];
