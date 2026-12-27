// Every tool is { id, about, run, looks?, note? }:
//   run    takes text and returns text, or a promise of it. It throws an Error the visitor can read.
//   looks  matches text the tool is probably meant for, so the page can suggest it.
//   note   is a warning the page shows while the tool is one of the steps.
// The id appears in shared links, so renaming one breaks old links.

import caseTools from './case.js';
import checks from './checks.js';
import cleaning from './cleaning.js';
import code from './code.js';
import dates from './dates.js';
import encoding from './encoding.js';
import hashing from './hashing.js';
import json from './json-tools.js';
import lines from './lines.js';
import links from './links.js';
import numbers from './numbers.js';
import persian from './persian.js';
import prompts from './prompts.js';
import tables from './tables.js';

// Ordered so that the columns on the page come out about equally long.
export const GROUPS = {
  'AI, prompts': prompts,
  'Code': code,
  'Encode, decode': encoding,
  'Letter case': caseTools,
  'Dates': dates,
  'Lines': lines,
  'Tables': tables,
  'Hash': hashing,
  'Links, emails': links,
  'JSON': json,
  'Clean': cleaning,
  'Persian': persian,
  'Numbers': numbers,
  'Checks': checks,
};

export const TOOLS = new Map(Object.values(GROUPS).flat().map(tool => [tool.id, tool]));
