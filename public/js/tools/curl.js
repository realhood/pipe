import { toBase64 } from './base64.js';
import { quote } from './text.js';

const ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', f: '\f', v: '\v' };

// Splits a command the way bash does, for the quoting that copied curl commands use.
function shellWords(command) {
  const result = [];
  let word;
  const add = text => { word = (word ?? '') + text; };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (c === '\\') {
      const [newline] = command.slice(i + 1).match(/^\r?\n/) ?? [];
      if (newline) i += newline.length;
      else add(command[++i] ?? '');
    } else if (c === "'" || (c === '$' && command[i + 1] === "'")) {
      const special = c === '$';
      if (special) i++;
      add('');
      for (i++; command[i] !== "'"; i++) {
        if (i >= command.length) throw new Error('A quote is never closed.');
        if (!special || command[i] !== '\\') { add(command[i]); continue; }
        const [whole, code] = command.slice(i + 1).match(/^(?:u([\da-f]{1,4})|x([\da-f]{1,2}))/i) ?? [];
        if (whole) { add(String.fromCharCode(parseInt(code ?? whole.slice(1), 16))); i += whole.length; }
        else { i++; add(ESCAPES[command[i]] ?? command[i] ?? ''); }
      }
    } else if (c === '"') {
      add('');
      for (i++; command[i] !== '"'; i++) {
        if (i >= command.length) throw new Error('A quote is never closed.');
        if (command[i] === '\\' && /["\\$`\n]/.test(command[i + 1] ?? '')) {
          i++;
          if (command[i] !== '\n') add(command[i]);
        } else add(command[i]);
      }
    } else if (/\s/.test(c)) {
      if (word !== undefined) result.push(word);
      word = undefined;
    } else if (word === undefined && /[|;>]/.test(c)) {
      return result; // the rest is another command
    } else add(c);
  }
  if (word !== undefined) result.push(word);
  return result;
}

const LONG = {
  X: 'request', H: 'header', d: 'data', u: 'user', A: 'user-agent', e: 'referer', b: 'cookie', G: 'get', I: 'head',
  s: 'silent', S: 'show-error', L: 'location', k: 'insecure', i: 'include', v: 'verbose', f: 'fail', g: 'globoff',
  o: 'output', m: 'max-time', w: 'write-out', F: 'form', T: 'upload-file',
};
const WITH_VALUE = new Set(['request', 'header', 'data', 'data-raw', 'data-ascii', 'data-binary', 'data-urlencode', 'json', 'user', 'user-agent', 'referer', 'cookie', 'url', 'output', 'max-time', 'write-out', 'connect-timeout', 'retry']);
const SWITCHES = new Set(['get', 'head', 'silent', 'show-error', 'location', 'include', 'verbose', 'fail', 'globoff', 'compressed', 'http1.1', 'http2', 'no-progress-meter']);

// Turns -sSLd x and --data=x style options into [name, value] pairs. The link gets the name "url".
function readOptions(args) {
  const options = [];
  const take = name => {
    if (!args.length) throw new Error(`--${name} needs a value after it.`);
    return args.shift();
  };
  const add = (name, attached) => {
    if (WITH_VALUE.has(name)) options.push([name, attached || take(name)]);
    else if (SWITCHES.has(name)) options.push([name, true]);
    else throw new Error(`The option ${name.length > 1 ? '--' : '-'}${name} has no safe match in fetch. Remove it first.`);
  };
  while (args.length) {
    const arg = args.shift();
    if (arg.startsWith('--')) add(arg.slice(2));
    else if (arg.length > 1 && arg.startsWith('-')) {
      for (let i = 1; i < arg.length; i++) {
        const name = LONG[arg[i]] ?? arg[i];
        if (WITH_VALUE.has(name)) { add(name, arg.slice(i + 1)); break; }
        add(name);
      }
    } else options.push(['url', arg]);
  }
  return options;
}

// Like curl's --data-urlencode, which also escapes !'()* and writes spaces as +.
const encodeForm = text => encodeURIComponent(text)
  .replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  .replaceAll('%20', '+');

export function curlToFetch(command) {
  if (/\^\s*\r?\n|\^"/.test(command)) throw new Error('This command is for the Windows command line. In the browser, choose Copy as cURL (bash) instead.');
  const [program, ...args] = shellWords(command.trim().replace(/^\$\s+/, ''));
  if (program !== 'curl') throw new Error('This needs a command that starts with curl.');

  let url, method;
  const headers = new Map(); // by lowercase name, because header names ignore case
  const data = [];
  const flags = new Set();
  const setHeader = (name, value) => headers.set(name.toLowerCase(), [name, value]);
  const setDefault = (name, value) => { if (!headers.has(name.toLowerCase())) setHeader(name, value); };
  const removed = new Set();

  for (const [name, value] of readOptions(args)) {
    if (name === 'url') {
      if (url) throw new Error('There are two links in this command. Put quotes around the link if it has spaces.');
      url = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `http://${value}`;
    } else if (name === 'request') method = value;
    else if (name === 'header') {
      const [, key, sign, text] = value.match(/^([^:;]+)([:;])\s*([\s\S]*)$/) ?? [];
      if (!key) throw new Error(`${quote(value)} is not a header. It needs a name and a value, like Accept: text/html.`);
      if (sign === ':' && !text) removed.add(key.toLowerCase());
      else {
        const old = headers.get(key.toLowerCase());
        setHeader(key, old ? `${old[1]}, ${text}` : text);
      }
    } else if (name === 'user') setHeader('Authorization', `Basic ${toBase64(value.includes(':') ? value : `${value}:`)}`);
    else if (name === 'user-agent') setHeader('User-Agent', value);
    else if (name === 'referer') setHeader('Referer', value);
    else if (name === 'cookie') {
      if (!value.includes('=')) throw new Error('Cookies from a file cannot be converted.');
      setHeader('Cookie', value);
    } else if (name.startsWith('data') || name === 'json') {
      if (value.startsWith('@') && name !== 'data-raw') throw new Error('Data from a file (@) cannot be converted. Paste the data itself.');
      if (name === 'data-urlencode') {
        const [, key, text] = value.match(/^([^=]*)=([\s\S]*)$/) ?? [, '', value];
        if (key === '' && value.includes('@') && !value.startsWith('=')) throw new Error('Data from a file (@) cannot be converted. Paste the data itself.');
        data.push((key && `${key}=`) + encodeForm(text));
      } else data.push(value);
      if (name === 'json') flags.add('json');
    } else flags.add(name);
  }
  if (!url) throw new Error('There is no link in this command.');

  let body;
  if (data.length && flags.has('get')) {
    const [address, fragment] = url.split(/#(.*)/s);
    url = `${address}${address.includes('?') ? '&' : '?'}${data.join('&')}${fragment === undefined ? '' : `#${fragment}`}`;
  } else if (data.length) {
    body = data.join(flags.has('json') ? '' : '&');
    if (flags.has('json')) {
      setDefault('Content-Type', 'application/json');
      setDefault('Accept', 'application/json');
    } else setDefault('Content-Type', 'application/x-www-form-urlencoded');
  }
  for (const name of removed) headers.delete(name);
  method ??= flags.has('head') ? 'HEAD' : body === undefined ? 'GET' : 'POST';
  if (body !== undefined && /^(GET|HEAD)$/i.test(method)) throw new Error('fetch cannot send data with GET. Use -G to put it in the link.');

  const options = [];
  if (method !== 'GET') options.push(`  method: ${JSON.stringify(method)},`);
  if (headers.size) options.push('  headers: {', ...[...headers.values()].map(([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`), '  },');
  if (body !== undefined) options.push(`  body: ${JSON.stringify(body)},`);
  return `const response = await fetch(${JSON.stringify(url)}${options.length ? `, {\n${options.join('\n')}\n}` : ''});\nconst text = await response.text();`;
}
