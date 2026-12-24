import { prepareLiveValues } from '../lib/livePreviewValues.js';

self.onmessage = event => {
  self.postMessage({ id: event.data.id, plan: prepareLiveValues(event.data.source) });
};