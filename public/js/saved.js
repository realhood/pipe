// Pipelines the visitor saved by name. They stay in this browser, as [{ name, steps }],
// where `steps` is written like the end of a link.

const KEY = 'saved-pipelines';

export function savedPipelines() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved.filter(item => typeof item?.name === 'string' && typeof item?.steps === 'string') : [];
  } catch {
    return []; // storage can be blocked or damaged
  }
}

// Each change starts from what is stored now, because another tab may have changed it.
// They return false when the browser refuses to store anything.
function store(pipelines) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pipelines));
    return true;
  } catch {
    return false;
  }
}

export const isSaved = name => savedPipelines().some(item => item.name === name);

// A name that exists is replaced and keeps its place.
export function savePipeline(name, steps) {
  const saved = savedPipelines();
  const place = saved.findIndex(item => item.name === name);
  return store(place < 0 ? [...saved, { name, steps }] : saved.with(place, { name, steps }));
}

export const removePipeline = name => store(savedPipelines().filter(item => item.name !== name));
