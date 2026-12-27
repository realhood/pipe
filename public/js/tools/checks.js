// These check the length and check digits only. They cannot tell whether a number was ever issued.

import { latinDigits } from './digits.js';
import { eachLine } from './text.js';

// `problem` returns what is wrong with the number, or nothing when it is well formed.
const check = problem => eachLine(line => {
  if (!line.trim()) return line;
  const reason = problem(latinDigits(line).replace(/[\s-]/g, '').toUpperCase());
  return `${line.trim()}: ${reason ? `not valid, ${reason}` : 'well formed'}`;
});

const isRepeated = digits => /^(\d)\1*$/.test(digits);
const WRONG = 'the check digit is wrong';

export function nationalIdProblem(id) {
  if (!/^\d{10}$/.test(id)) return 'it needs 10 digits';
  if (isRepeated(id)) return 'all digits are the same';
  const remainder = [...id.slice(0, 9)].reduce((sum, digit, i) => sum + digit * (10 - i), 0) % 11;
  const expected = remainder < 2 ? remainder : 11 - remainder;
  if (Number(id[9]) !== expected) return WRONG;
}

export function cardProblem(card) {
  if (!/^\d{13,19}$/.test(card)) return 'it needs 13 to 19 digits, or 16 for an Iranian card';
  if (isRepeated(card)) return 'all digits are the same';
  const sum = [...card].reverse().reduce((total, digit, i) => {
    const value = i % 2 ? digit * 2 : Number(digit);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  if (sum % 10) return WRONG;
}

export function ibanProblem(iban) {
  if (!/^[A-Z]{2}\d{2}[A-Z\d]{11,30}$/.test(iban)) return 'it needs two letters, two digits and the account, like IR82…';
  if (iban.startsWith('IR') && !/^IR\d{24}$/.test(iban)) return 'an Iranian IBAN is IR and 24 digits';
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, letter => letter.charCodeAt(0) - 55);
  if (BigInt(digits) % 97n !== 1n) return 'the check digits are wrong';
}

export default [
  { id: 'check-national-id', about: 'Is an Iranian national ID well formed?', run: check(nationalIdProblem) },
  { id: 'check-bank-card', about: 'Is a bank card number well formed?', run: check(cardProblem) },
  { id: 'check-iban', about: 'Is an IBAN (شبا) well formed?', run: check(ibanProblem), looks: /^\s*[A-Z]{2}\d{2}( ?[A-Z\d]{4}){3,}( ?[A-Z\d]{1,3})?\s*$/ },
];
