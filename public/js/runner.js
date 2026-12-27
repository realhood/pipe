// Runs jobs in a worker, one at a time. A new job stops the one that is still running,
// because its answer is no longer needed.

let worker, stop;

// Ends the running job. Its promise then gives undefined.
export function stopJob() {
  stop?.();
}

// Starting takes a moment, so the page does it as soon as somebody is about to type.
export function warmUp() {
  worker ??= new Worker(new URL('job-worker.js', import.meta.url), { type: 'module' });
  return worker;
}

export function startJob(job, onStep) {
  stopJob();
  const current = warmUp();
  return new Promise((resolve, reject) => {
    const finish = (settle, value) => {
      stop = undefined;
      current.onmessage = current.onerror = null;
      settle(value);
    };
    stop = () => {
      current.terminate();
      worker = undefined;
      finish(resolve);
    };
    current.onmessage = ({ data }) => {
      if (data.step !== undefined) onStep(data.step);
      else if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, data.result);
    };
    current.onerror = () => {
      current.terminate();
      worker = undefined;
      finish(reject, new Error('A part of this page could not load. Reload the page.'));
    };
    current.postMessage(job);
  });
}
