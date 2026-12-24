import { useEffect, useRef, useState } from 'react';
import { matchLiveValues, prepareLiveValues } from './livePreviewValues';

function createAnalyzer() {
  const worker = new Worker(new URL('../workers/livePreview.worker.js', import.meta.url), { type: 'module' });
  let running = null;
  let pending = null;
  let sequence = 0;
  let failed = false;
  const start = task => {
    running = task;
    worker.postMessage({ id: task.id, source: task.source });
  };
  worker.onmessage = event => {
    if (event.data.id !== running?.id) return;
    const completed = running;
    running = null;
    completed.done(event.data.plan);
    if (pending) {
      const next = pending;
      pending = null;
      start(next);
    }
  };
  worker.onerror = () => {
    failed = true;
    worker.terminate();
    running?.done(null);
    pending?.done(null);
    running = pending = null;
  };
  return {
    analyze(source, done) {
      if (failed) { done(null); return; }
      const task = { id: ++sequence, source, done };
      // one running analysis and only the latest waiting edit
      if (running) pending = task;
      else start(task);
    },
    destroy() { worker.terminate(); },
  };
}

export default function useLivePreview(input, previewRef) {
  const [settled, setSettled] = useState(() => ({
    ...input,
    livePlan: input.projectType === 'js' ? prepareLiveValues(input.editedSource) : null,
  }));
  const size = input.editedSource.length + input.files.reduce((total, file) => total + file.content.length, 0);
  const delay = size > 100000 ? 1000 : size > 30000 ? 650 : 350;
  const liveDelay = size > 100000 ? 200 : size > 30000 ? 100 : 50;
  const analyzerRef = useRef(null);

  useEffect(() => {
    try {
      analyzerRef.current = createAnalyzer();
    } catch {
      // retain delayed restarts if workers are unavailable
    }
    return () => {
      analyzerRef.current?.destroy();
      analyzerRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let restartTimer;
    let timer;
    const started = Date.now();
    const sameEnvironment = ['projectKey', 'projectType', 'canvasWidth', 'canvasHeight', 'editorTitle']
      .every(key => input[key] === settled[key]);
    const restart = plan => {
      restartTimer = window.setTimeout(() => {
        if (active) setSettled({ ...input, livePlan: plan });
      }, Math.max(0, delay - (Date.now() - started)));
    };
    const analyze = () => {
      if (input.projectType !== 'js' || !analyzerRef.current) {
        restart(null);
        return;
      }
      try {
        analyzerRef.current.analyze(input.editedSource, async plan => {
          if (!active) return;
          const previous = settled.livePlan;
          if (plan && previous && sameEnvironment && plan.source === previous.source && plan.name === previous.name) {
            const applied = await previewRef.current?.applyLiveValues(plan);
            if (!active) return;
            if (applied) return;
          }
          restart(plan);
        });
      } catch {
        restart(null);
      }
    };
    const frame = window.requestAnimationFrame(async () => {
      const plan = input.projectType === 'js' && sameEnvironment
        ? matchLiveValues(settled.livePlan, input.editedSource) : null;
      if (plan) {
        const applied = await previewRef.current?.applyLiveValues(plan);
        if (!active || applied) return;
      }
      if (active) timer = window.setTimeout(analyze, Math.max(0, liveDelay - (Date.now() - started)));
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.clearTimeout(restartTimer);
    };
    // settled is the running baseline, not a trigger for another compilation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, previewRef, delay, liveDelay]);

  // never show a previous project's preview while waiting for the timer
  return [settled.projectKey === input.projectKey ? settled : input, next => setSettled({
    ...next,
    livePlan: next.projectType === 'js' ? prepareLiveValues(next.editedSource) : null,
  })];
}