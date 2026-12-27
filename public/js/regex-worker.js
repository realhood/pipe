import { runRegexNow } from './tools/regex-engine.js';

addEventListener('message', ({ data }) => {
  try {
    postMessage({ result: runRegexNow(data) });
  } catch (error) {
    postMessage({ error: error.message });
  }
});
postMessage('ready');
