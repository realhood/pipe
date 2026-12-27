// These check the length and check digits only. They cannot tell whether a number was ever issued.

import { latinDigits } from './digits.js';
import { count, eachLine } from './text.js';

// `problem` returns what is wrong with the number, or nothing when it is well formed.
const check = problem => eachLine(line => {
  if (!line.trim()) return line;
  const reason = problem(latinDigits(line).replace(/[\s-]/g, '').toUpperCase());
  return `${line.trim()}: ${reason ? `not valid, ${reason}` : 'well formed'}`;
});

const isRepeated = digits => /^(\d)\1*$/.test(digits);
const WRONG = 'the check digit is wrong';

export function nationalIdProblem(id) {
  if (/\D/.test(id)) return 'it can have only digits';
  if (id.length === 8 || id.length === 9) return `it has ${id.length} digits and needs 10. Zeros at the start are often lost, so try adding them`;
  if (id.length !== 10) return `it has ${count(id.length, 'digit')} and needs 10`;
  if (isRepeated(id)) return 'all digits are the same';
  const remainder = [...id.slice(0, 9)].reduce((sum, digit, i) => sum + digit * (10 - i), 0) % 11;
  const expected = remainder < 2 ? remainder : 11 - remainder;
  if (Number(id[9]) !== expected) return WRONG;
}

export function cardProblem(card) {
  if (/\D/.test(card)) return 'it can have only digits';
  if (card.length < 13 || card.length > 19) return `it has ${count(card.length, 'digit')}. Cards have 13 to 19, and Iranian cards 16`;
  if (isRepeated(card)) return 'all digits are the same';
  const sum = [...card].reverse().reduce((total, digit, i) => {
    const value = i % 2 ? digit * 2 : Number(digit);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  if (sum % 10) return WRONG;
}

export function ibanProblem(iban) {
  if (/^\d{24}$/.test(iban)) return 'the country is missing. Add IR at the start for an Iranian account';
  if (!/^[A-Z]{2}\d{2}/.test(iban)) return 'it must start with two letters and two digits, like IR82';
  if (iban.startsWith('IR') && !/^IR\d{24}$/.test(iban)) return `an Iranian IBAN is IR and 24 digits, but this has ${iban.length - 2} after IR`;
  if (!/^[A-Z\d]{15,34}$/.test(iban)) return `it has ${iban.length} characters. An IBAN has 15 to 34 letters and digits`;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, letter => letter.charCodeAt(0) - 55);
  if (BigInt(digits) % 97n !== 1n) return 'the check digits are wrong';
}

// Counting helps when there are many lines to check.
function tell(_, output) {
  const results = output.split('\n').filter(line => line.trim());
  const wrong = results.filter(line => line.includes(': not valid, ')).length;
  return `${results.length - wrong} well formed, ${wrong} not valid. This cannot tell whether a number was really issued.`;
}

export default [
  { id: 'check-national-id', about: 'Is an Iranian national ID well formed?', run: check(nationalIdProblem), tell },
  { id: 'check-bank-card', about: 'Is a bank card number well formed?', run: check(cardProblem), tell },
  { id: 'check-iban', about: 'Is an IBAN (شبا) well formed?', run: check(ibanProblem), tell, looks: /^\s*[A-Z]{2}\d{2}( ?[A-Z\d]{4}){3,}( ?[A-Z\d]{1,3})?\s*$/ },
];
