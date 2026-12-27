import { runJob } from './job.js';

addEventListener('message', async ({ data }) => {
  try {
    postMessage({ result: await runJob(data, step => postMessage({ step })) });
  } catch (error) {
    // Only the browser itself fails here, for example when there is no memory left.
    postMessage({ error: `Your browser could not finish this. The text may be too large for it. (${error.message})` });
  }
});
