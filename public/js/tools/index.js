// Every tool is { id, about, run, tell?, looks?, settings?, hidden? }:
//   run     takes text and returns text, or a promise of it. It throws an Error the visitor can read.
//   tell    takes the text before and after, and returns what the visitor should know about this step.
//           It can also return { text, label, swap }, where the button `label` changes the step to `swap`.
//   looks   matches text the tool is probably meant for, so the page can suggest it.
//   settings  what the visitor can choose, as described in steps.js. `run` gets the values second,
//           and may return { text, tell } when only it knows what happened.
//   hidden  keeps a tool out of the list and the search. Another tool offers it.
// The id appears in shared links, so renaming one breaks old links.

import caseTools from './case.js';
import checks from './checks.js';
import cleaning from './cleaning.js';
import code from './code.js';
import dates from './dates.js';
import editing from './editing.js';
import encoding from './encoding.js';
import hashing from './hashing.js';
import json from './json-tools.js';
import lines from './lines.js';
import links from './links.js';
import numbers from './numbers.js';
import persian from './persian.js';
import prompts from './prompts.js';
import regex from './regex.js';
import tables from './tables.js';
import toml from './toml.js';
import xml from './xml.js';
import yaml from './yaml.js';

// Ordered so that the columns on the page come out about equally long.
export const GROUPS = {
  'Find, split, join': [...editing, ...regex],
  'AI, prompts': prompts,
  'Code': code,
  'Encode, decode': encoding,
  'Letter case': caseTools,
  'Dates': dates,
  'Lines': lines,
  'YAML, TOML, XML': [...yaml, ...toml, ...xml],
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
