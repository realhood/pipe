import { extractJson } from './find-json.js';
import { extractCode, markdownToText } from './markdown.js';
import { hideSecrets, KNOWN_KEYS } from './secrets.js';

export default [
  { id: 'hide-secrets', about: 'Replace keys, passwords, emails, phones and cards with labels before you paste into a chatbot', run: hideSecrets, looks: new RegExp(KNOWN_KEYS.source), note: 'hide-secrets finds common patterns only. It does not know names or addresses, so read the result before you share it.' },
  { id: 'extract-json', about: 'Pull the JSON out of a chatbot reply', run: extractJson, looks: /```json/i },
  { id: 'extract-code', about: 'Keep only the code blocks of a chatbot reply', run: extractCode, looks: /^\s*```/m },
  { id: 'markdown-to-text', about: 'Remove ** and # marks from a chatbot reply', run: markdownToText, looks: /\*\*\S[^\n]*\*\*|^#{1,6} \S/m },
];
