// Runs a visitor's regular expression. The page calls it through regex.js, which adds a time limit.

function compile(pattern, ignoreCase) {
  const flags = `gm${ignoreCase ? 'i' : ''}`;
  try {
    return new RegExp(pattern, `${flags}u`);
  } catch {
    try {
      return new RegExp(pattern, flags); // Unicode mode refuses some harmless escapes, such as \-
    } catch (error) {
      throw new Error(`This pattern has a mistake: ${error.message.split(': ').at(-1)}.`);
    }
  }
}

export function runRegexNow({ action, text, pattern, ignoreCase, replacement }) {
  const regex = compile(pattern, ignoreCase);
  const matches = Array.from(text.matchAll(regex));
  if (action === 'replace') return { text: text.replace(regex, replacement), count: matches.length };
  // With ( ) groups in the pattern, only those parts are wanted.
  return { text: matches.map(([whole, ...groups]) => groups.length ? groups.map(group => group ?? '').join('\t') : whole).join('\n'), count: matches.length };
}
