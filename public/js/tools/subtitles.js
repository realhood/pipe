const TIMING = /^\s*(?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->/;
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&lrm;': '', '&rlm;': '' };

// Keeps only the spoken lines: whatever follows a timing line, up to the next empty line.
export function subtitlesToText(text) {
  const spoken = [];
  let inCue = false, cues = 0;
  for (const line of text.split(/\r?\n/)) {
    if (TIMING.test(line)) {
      inCue = true;
      cues++;
      // A missing empty line before the timing leaves the cue number at the end of the last cue.
      if (cues > 1 && spoken.at(-1) === String(cues)) spoken.pop();
    } else if (!line.trim()) inCue = false;
    else if (inCue) {
      const words = line.replace(/<[^>]*>|\{\\[^}]*\}/g, '').replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, entity => ENTITIES[entity]).trim();
      // Automatic captions repeat the last line while the next one appears.
      if (words && words !== spoken.at(-1)) spoken.push(words);
    }
  }
  if (!cues) throw new Error('No subtitles found. This needs an SRT or VTT file.');
  return spoken.join('\n');
}
