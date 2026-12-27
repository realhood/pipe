// Splits Markdown into { code, language?, text } parts. A fence that never closes runs to the end.
function parts(text) {
  const result = [];
  let fence;
  const add = (line, code) => {
    if (!result.length || result.at(-1).code !== code || result.at(-1).closed) result.push({ code, lines: [] });
    result.at(-1).lines.push(line);
  };
  for (const line of text.split(/\r?\n/)) {
    const [, indent, marks, info] = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/) ?? [];
    if (fence) {
      if (marks?.startsWith(fence.marks) && !info.trim()) {
        result.at(-1).closed = true;
        fence = undefined;
      } else {
        // Code inside a list is indented as far as its fence.
        add(line.startsWith(fence.indent) ? line.slice(fence.indent.length) : line, true);
      }
    } else if (marks && !(marks[0] === '`' && info.includes('`'))) {
      fence = { indent, marks };
      result.push({ code: true, language: info.trim().toLowerCase(), lines: [] });
    } else {
      add(line, false);
    }
  }
  return result.map(({ code, language, lines }) => ({ code, language, text: lines.join('\n') }));
}

export const codeBlocks = text => parts(text).filter(part => part.code);

export function extractCode(text) {
  const blocks = codeBlocks(text);
  if (!blocks.length) throw new Error('There is no code block in this text. Code blocks start and end with ``` on their own line.');
  return blocks.map(block => block.text).join('\n\n');
}

// Escaped marks such as \* hide in a private Unicode range until the rest is done.
const HIDE = 0xe000;

const inlineToText = line => line.split(/(`+)(.+?)\1(?!`)/).map((piece, i) => {
  if (i % 3 === 1) return '';
  if (i % 3 === 2) return piece.replace(/^ (.*\S.*) $/, '$1');
  return piece
    .replace(/\\([!-/:-@[-`{-~])/g, (_, mark) => String.fromCharCode(HIDE + mark.charCodeAt(0)))
    .replace(/!\[([^[\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)/g, '$1')
    .replace(/\[([^[\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, label, url) => label === url ? url : `${label} (${url})`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, '$1')
    .replace(/(\*{1,3})(?=\S)(.{0,1000}?[^\s*])\1/g, '$2')
    .replace(/(?<![\p{L}\p{N}_])(_{1,3})(?=\S)(.{0,1000}?[^\s_])\1(?![\p{L}\p{N}_])/gu, '$2')
    .replace(/~~(?=\S)(.{0,1000}?\S)~~/g, '$1')
    .replace(/[\ue000-\ue07f]/g, c => String.fromCharCode(c.charCodeAt(0) - HIDE));
}).join('');

function lineToText(line) {
  if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) return []; // a horizontal rule
  if (/^\s*(?:\|\s*)?:?-+:?\s*(?:\|\s*:?-+:?\s*)+(?:\|\s*)?$/.test(line)) return []; // the line under a table header
  const plain = line
    .replace(/^(\s{0,3}>\s?)+/, '')
    .replace(/^\s{0,3}#{1,6}\s+(\S.*)$/, (_, title) => title.trimEnd().replace(/\s{1,20}#+$/, '').trimEnd())
    .replace(/^(\s*)[*+-]\s+(?:\[[ xX]\]\s+)?/, '$1- ');
  const [, row] = plain.match(/^\s*\|(.*)\|\s*$/) ?? [];
  return [inlineToText(row ? row.split(/(?<!\\)\|/).map(cell => cell.trim()).join('\t') : plain)];
}

export const markdownToText = text => parts(text)
  .map(part => part.code ? part.text : part.text.split('\n').flatMap(lineToText).join('\n'))
  .join('\n').replace(/\n{3,}/g, '\n\n').trim();
