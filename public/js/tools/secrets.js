// Replaces known kinds of private data with labels. The same value always gets the same label,
// so the text still makes sense. It can only find what matches a pattern below.

import { cardProblem, ibanProblem, nationalIdProblem } from './checks.js';
import { latinDigits } from './digits.js';

const compact = text => latinDigits(text).replace(/[\s-]/g, '').toUpperCase();
const validAddress = text => text.split('.').every(part => Number(part) <= 255);

// Order matters: an earlier kind is replaced before a later one can match part of it.
// `group` hides only that part of the match, and `valid` rejects look-alikes.
const KINDS = [
  { label: 'PRIVATE_KEY', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)/g },
  { label: 'TOKEN', pattern: /\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]*/g },
  { label: 'API_KEY', pattern: /\b(?:sk-[\w-]{16,}|[srp]k_(?:live|test)_\w{10,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|glpat-[\w-]{16,}|npm_\w{30,}|hf_\w{25,}|xox[abeprs]-[\w-]{10,}|(?:AKIA|ASIA)[A-Z\d]{16}|AIza[\w-]{30,}|SG\.[\w-]{16,}\.[\w-]{16,})/g },
  { label: 'PASSWORD', pattern: /(\b[a-z][a-z\d+.-]{0,20}:\/\/[^\s:/@]*:)([^\s/@]+)(?=@)/gi, group: 2 },
  { label: 'TOKEN', pattern: /(\b(?:Bearer|Basic)\s+)([\w.~+/-]{8,}=*)/gi, group: 2 },
  { label: 'SECRET', pattern: /((?:password|passwd|passphrase|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[:=]\s*)("[^"\n]+"|'[^'\n]+'|[^\s"',;&[\]{}()]{4,})/gi, group: 2 },
  { label: 'EMAIL', pattern: /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu },
  { label: 'IBAN', pattern: /(?<![A-Z\d])[A-Z]{2}[\d۰-۹]{2}(?:[ -]?[A-Z\d۰-۹]){11,30}(?![A-Z\d])/gi, valid: text => !ibanProblem(compact(text)) },
  { label: 'CARD', pattern: /(?<![\d۰-۹])[\d۰-۹](?:[ -]?[\d۰-۹]){12,18}(?![\d۰-۹])/g, valid: text => !cardProblem(compact(text)) },
  { label: 'PHONE', pattern: /(?<![\w.۰-۹])(?:(?:\+|00|۰۰)[ -]?[\d۰-۹](?:[ ().-]{0,2}[\d۰-۹]){7,14}|[0۰][9۹](?:[ -]?[\d۰-۹]){9}|\(\d{3}\) ?\d{3}[ -]\d{4}|\d{3}-\d{3}-\d{4})(?![\w۰-۹])/g },
  { label: 'NATIONAL_ID', pattern: /(?<![\w.۰-۹])[\d۰-۹]{3}-?[\d۰-۹]{6}-?[\d۰-۹](?![\w۰-۹])/g, valid: text => !nationalIdProblem(compact(text)) },
  { label: 'IP', pattern: /(?<![\w:])(?:[\da-f]{0,4}:){2,7}[\da-f]{0,4}(?![\w:])/gi, valid: text => text.length > 4 && URL.canParse(`http://[${text}]`) },
  { label: 'IP', pattern: /(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?![\w.]*\d)/g, valid: validAddress },
];

export function hideSecrets(text) {
  const labels = new Map();
  const counts = {};
  const labelFor = (label, value) => {
    const key = `${label} ${value}`;
    if (!labels.has(key)) {
      counts[label] = (counts[label] ?? 0) + 1;
      labels.set(key, `[${label}_${counts[label]}]`);
    }
    return labels.get(key);
  };
  return KINDS.reduce((result, { label, pattern, group, valid }) => result.replace(pattern, (match, before, value) => {
    if (valid && !valid(match)) return match;
    if (!group) return labelFor(label, match);
    const quote = /^["']/.test(value) ? value[0] : '';
    const bare = quote ? value.slice(1, -1) : value;
    if (/^\[[A-Z_]+_\d+\]$/.test(bare)) return match; // already hidden by an earlier kind
    return before + quote + labelFor(label, bare) + quote;
  }), text);
}

// Counts what was hidden, by kind.
export function tellHidden(_, output) {
  const labels = [...new Set(output.match(/\[[A-Z_]+_\d+\]/g))].map(label => label.slice(1).replace(/_\d+\]$/, '').toLowerCase().replaceAll('_', ' '));
  const counts = new Map();
  for (const kind of labels) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const kinds = Array.from(counts, ([kind, number]) => `${number} × ${kind}`);
  return `${kinds.length ? `Hidden: ${kinds.join(', ')}.` : 'Nothing was recognised.'} It finds common patterns only, not names or street addresses, so read the result before you share it.`;
}

export const KNOWN_KEYS = KINDS[2].pattern;
