import { extractJson, tellFound } from './find-json.js';
import { codeBlocks, extractCode, markdownToText } from './markdown.js';
import { hideSecrets, KNOWN_KEYS, tellHidden } from './secrets.js';

export default [
  { id: 'hide-secrets', about: 'Replace keys, passwords, emails, phones and cards with labels before you paste into a chatbot', run: hideSecrets, tell: tellHidden, looks: new RegExp(KNOWN_KEYS.source) },
  { id: 'extract-json', about: 'Pull the JSON out of a chatbot reply', run: extractJson, tell: tellFound, looks: /```json/i },
  { id: 'extract-code', about: 'Keep only the code blocks of a chatbot reply', run: extractCode, tell: text => codeBlocks(text).length > 1 ? `${codeBlocks(text).length} code blocks joined, with an empty line between them.` : '', looks: /^[ \t]*```/m },
  { id: 'markdown-to-text', about: 'Remove ** and # marks from a chatbot reply', run: markdownToText, looks: /\*\*\S[^\n]*\*\*|^#{1,6} \S/m },
];
