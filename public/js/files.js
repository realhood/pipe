// Opens files as text and saves text as files. Files are read by the browser and go nowhere else.

const MAX_SIZE = 500e6; // bytes. Browsers cannot hold a text above about 530 million characters

function decode(bytes) {
  const mark = `${bytes[0]},${bytes[1]}`;
  if (mark === '255,254' || mark === '254,255') return new TextDecoder(mark === '255,254' ? 'utf-16le' : 'utf-16be').decode(bytes);
  if (bytes.subarray(0, 8000).includes(0)) throw new Error('is not a text file');
  try {
    // The invisible mark at the start of some files stays, so that hashes match the file.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error('is not saved as UTF-8, so some letters would turn out wrong. Save it as UTF-8 first');
  }
}

export async function readFile(file) {
  if (file.size > MAX_SIZE) throw new Error(`${file.name} is too large. This works up to ${MAX_SIZE / 1e6} MB.`);
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Error(`${file.name} could not be opened. Folders do not work, only single files.`);
  }
  try {
    return decode(bytes);
  } catch (error) {
    throw new Error(`${file.name} ${error.message}.`);
  }
}

const ENDINGS = ['json', 'yaml', 'toml', 'xml', 'csv', 'tsv'];

// data.csv after csv-to-json becomes data.json. Without a file, the name is result.txt.
export function nameForResult(original, steps) {
  const [, base = 'result', ending = 'txt'] = original?.match(/^(.*?)(?:\.([^.]*))?$/) ?? [];
  const made = steps.flatMap(id => {
    const [, to] = id.match(/-to-(\w+)$/) ?? [];
    return to === 'markdown' ? ['md'] : to === 'typescript' ? ['ts'] : ENDINGS.includes(to) ? [to] : /^json-to-lines$/.test(id) ? ['jsonl'] : [];
  }).at(-1);
  return `${base || 'result'}${original && steps.length && !made ? '-result' : ''}.${made ?? ending}`;
}

export function saveFile(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Dropping a file anywhere on the page opens it.
export function acceptDrops(onFile, onHover) {
  const hasFile = event => event.dataTransfer?.types.includes('Files');
  addEventListener('dragover', event => {
    if (!hasFile(event)) return;
    event.preventDefault();
    onHover(event.target);
  });
  addEventListener('dragleave', event => { if (!event.relatedTarget) onHover(); });
  addEventListener('drop', event => {
    if (!hasFile(event)) return;
    event.preventDefault();
    onHover();
    onFile(event.dataTransfer.files[0], event.target);
  });
}
