// Every tool is { id, about, run, looks? }:
//   run    takes text and returns text, or a promise of it. It throws an Error the visitor can read.
//   looks  matches text the tool is probably meant for, so the page can suggest it.
// The id appears in shared links, so renaming one breaks old links.

import caseTools from './case.js';
import cleaning from './cleaning.js';
import data from './data.js';
import dates from './dates.js';
import encoding from './encoding.js';
import hashing from './hashing.js';
import lines from './lines.js';
import persian from './persian.js';

export const GROUPS = {
  'Encode, decode': encoding,
  'Letter case': caseTools,
  'Lines': lines,
  'Hash': hashing,
  'JSON, CSV': data,
  'Find, clean': cleaning,
  'Dates': dates,
  'Persian': persian,
};

export const TOOLS = new Map(Object.values(GROUPS).flat().map(tool => [tool.id, tool]));
