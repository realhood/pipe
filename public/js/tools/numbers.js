import { latinDigits } from './digits.js';
import { eachLine } from './text.js';

// Whole numbers only, one per line. BigInt keeps every digit of long ones.
const convert = (pattern, prefix, toRadix, name) => eachLine(line => {
  if (!line.trim()) return line;
  const [, sign, digits] = latinDigits(line).trim().match(pattern) ?? [];
  if (!digits) throw new Error(`“${line.trim()}” is not a ${name}.`);
  return sign + BigInt(prefix + digits).toString(toRadix);
});

const WHOLE = /^(-?)(\d+)$/;

export default [
  { id: 'number-to-hex', about: 'Number 255 to ff', run: convert(WHOLE, '', 16, 'whole number') },
  { id: 'hex-to-number', about: 'Hexadecimal ff to 255', run: convert(/^(-?)(?:0x)?([\da-f]+)$/i, '0x', 10, 'hexadecimal number') },
  { id: 'number-to-binary', about: 'Number 5 to 101', run: convert(WHOLE, '', 2, 'whole number') },
  { id: 'binary-to-number', about: 'Binary 101 to 5', run: convert(/^(-?)(?:0b)?([01]+)$/i, '0b', 10, 'binary number') },
];
