import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ErrorBoundary } from 'react-error-boundary';

const MAX_THUMBNAIL_LENGTH = 300_000;
// Time to let the program run (draw loops, timers, images) before we snapshot it
const CAPTURE_SETTLE_MS = 1200;

function addToHead(source, content) {
  const headMatch = /<head\b[^>]*>/i.exec(source);
  if (headMatch) {
    const insertAt = headMatch.index + headMatch[0].length;
    return `${source.slice(0, insertAt)}${content}${source.slice(insertAt)}`;
  }

  const htmlMatch = /<html\b[^>]*>/i.exec(source);
  if (htmlMatch) {
    const insertAt = htmlMatch.index + htmlMatch[0].length;
    return `${source.slice(0, insertAt)}<head>${content}</head>${source.slice(insertAt)}`;
  }

  return `<!doctype html><html><head>${content}</head><body>${source}</body></html>`;
}

const SandboxPreview = forwardRef(function SandboxPreview(
  {
    html,
    css,
    js,
    format,
    source,
    onConsoleWrite = () => {},
    clearConsole = () => {},
    captureEnabled = false,
    scaleCanvasToFit = false,
    viewportWidth = 480,
    viewportHeight = 480
  },
  ref,
) {
  const captureScript = `<script>
window.addEventListener('message', async event => {
  if (event.data?.type !== 'kacl:capture-thumbnail') return;
  const requestId = event.data.requestId;
  if (typeof requestId !== 'string') return;
  try {
    const width = window.innerWidth || 800;
    const height = window.innerHeight || 450;
    const thumbnail = document.createElement('canvas');
    thumbnail.width = 480;
    thumbnail.height = 480;
    const context = thumbnail.getContext('2d');
    if (!context) throw new Error('Could not create a thumbnail image.');

    const drawContained = source => {
      const scale = Math.min(thumbnail.width / source.width, thumbnail.height / source.height);
      const drawWidth = source.width * scale;
      const drawHeight = source.height * scale;
      context.drawImage(
        source,
        0, 0, source.width, source.height,
        (thumbnail.width - drawWidth) / 2, (thumbnail.height - drawHeight) / 2,
        drawWidth, drawHeight
      );
    };

    // Canvas programs (Processing.js style): if one canvas fills most of the
    // page, copy it directly. html2canvas only sees a canvas at one instant
    // and often mis-sizes pages whose body is empty or absolutely positioned.
    let drewCanvas = false;
    const bigCanvas = Array.from(document.querySelectorAll('canvas'))
      .map(canvas => ({ canvas, rect: canvas.getBoundingClientRect() }))
      .filter(item => item.canvas.width > 0 && item.canvas.height > 0 &&
        item.rect.width * item.rect.height >= width * height * 0.4)
      .sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height)[0];
    if (bigCanvas) {
      try {
        drawContained(bigCanvas.canvas);
        drewCanvas = true;
      } catch (canvasError) {
        drewCanvas = false;
      }
    }

    if (!drewCanvas) {
      if (typeof window.html2canvas !== 'function') throw new Error('Thumbnail capture is unavailable.');
      const rootBackground = getComputedStyle(document.documentElement).backgroundColor;
      const bodyBackground = getComputedStyle(document.body).backgroundColor;
      const isTransparent = color => color === 'rgba(0, 0, 0, 0)' || color === 'transparent';
      if (isTransparent(rootBackground) && isTransparent(bodyBackground)) {
        document.documentElement.style.setProperty('background-color', 'transparent', 'important');
        document.body.style.setProperty('background-color', 'transparent', 'important');
      }
      // Capture exactly the viewport (not document.body, which can be 0px tall)
      const source = await window.html2canvas(document.documentElement, {
        backgroundColor: null,
        imageTimeout: 5000,
        logging: false,
        useCORS: true,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width,
        height,
        windowWidth: width,
        windowHeight: height
      });
      if (!source.width || !source.height) throw new Error('The program has nothing to capture.');
      drawContained(source);
    }
    const webp = thumbnail.toDataURL('image/webp', 0.72);
    const data = webp.startsWith('data:image/webp;')
      ? webp
      : thumbnail.toDataURL('image/png');
    parent.postMessage({ type: 'kacl:thumbnail', requestId, data }, '*');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    parent.postMessage({ type: 'kacl:thumbnail-error', requestId, message: message.slice(0, 200) }, '*');
  }
});
</script>`;

  const isSingleFile = format === 'single';
  const doc = isSingleFile ? source : `<!doctype html><html><head><style>${css}</style></head>
<body>${html}<script>${js}</script></body></html>`;

  useImperativeHandle(ref, () => ({
    async captureThumbnail() {
      if (!captureEnabled) throw new Error('Thumbnail capture is unavailable.');
      const { default: html2canvasSource } = await import('html2canvas/dist/html2canvas.min.js?raw');
      const safeHtml2canvasSource = html2canvasSource.replace(/<\/script/gi, '<\\/script');
      const base = `${window.location.origin}${import.meta.env.BASE_URL}`;
      const captureDocument = isSingleFile
        ? addToHead(source, `<base href="${base}"><script>${safeHtml2canvasSource}</script>${captureScript}`)
        : `<!doctype html><html><head><base href="${base}"><style>${css}</style>
<script>${safeHtml2canvasSource}</script></head><body>${html}<script>${js}</script>${captureScript}</body></html>`;
      const captureUrl = `data:text/html;charset=utf-8,${encodeURIComponent(captureDocument)}`;
      if (captureUrl.length > 2_000_000) {
        throw new Error('This project is too large to capture a thumbnail in the browser.');
      }

      const captureFrame = document.createElement('iframe');
      captureFrame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      captureFrame.setAttribute('aria-hidden', 'true');
      captureFrame.tabIndex = -1;
      captureFrame.style.cssText = `position:fixed;left:0;top:0;z-index:-1;width:${viewportWidth}px;height:${viewportHeight}px;border:0;opacity:0;pointer-events:none`;
      captureFrame.src = captureUrl;
      document.body.appendChild(captureFrame);

      try {
        await new Promise((resolve, reject) => {
          try {
            const timeout = window.setTimeout(() => {
              captureFrame.removeEventListener('load', onLoad);
              reject(new Error('Project preview is still loading. Please try saving again.'));
            }, 15000);
            const onLoad = () => {
              window.clearTimeout(timeout);
              try {
                resolve();
              }
              catch (e) {
                console.log("onLoad in first promise caught error");
                console.log(e);
              }
            };
            captureFrame.addEventListener('load', onLoad, { once: true });
          }
          catch (e) {
            console.log("first promise caught error");
            console.log(e);
          }
        });

        const target = captureFrame.contentWindow;
        if (!target) throw new Error('Project preview is unavailable.');

        // Let draw loops, timers and images run before taking the snapshot
        loopTimeout = new Promise(resolve => window.setTimeout(() => {
          try {
            resolve();
          }
          catch (e) {
            console.log("second promise caught error");
            console.log(e);
          }
        }, CAPTURE_SETTLE_MS));

        return await new Promise((resolve, reject) => {
          try {
            let settled = false;
            const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
            const finish = (error, data) => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timeout);
              window.removeEventListener('message', onMessage);
              if (error) reject(error);
              else resolve(data);
            };
            const onMessage = event => {
              if (!event.data || typeof event.data !== 'object') return;
              const message = event.data;
              if (message.requestId !== requestId) return;
              if (message.type === 'kacl:thumbnail-error') {
                finish(new Error(typeof message.message === 'string' ? message.message : 'Thumbnail capture failed.'));
              } else if (message.type === 'kacl:thumbnail') {
                if (typeof message.data !== 'string' ||
                  message.data.length > MAX_THUMBNAIL_LENGTH ||
                  !/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+=*$/.test(message.data)) {
                  finish(new Error('The captured thumbnail is invalid or too large.'));
                } else {
                  finish(undefined, message.data);
                }
              }
            };
            const timeout = window.setTimeout(() => {
              finish(new Error('Thumbnail capture timed out. Please try saving again.'));
            }, 15000);

            window.addEventListener('message', onMessage);
            target.postMessage({ type: 'kacl:capture-thumbnail', requestId }, '*');
            }
          catch (e) {
            console.log("third promise caught error");
            console.log(e);
          }
        });
      }
      catch (e) {
        console.log("capture frame caught error");
        console.log(error);
      }
      finally {
        captureFrame.remove();
      }
    },
  }), [captureEnabled, captureScript, css, html, isSingleFile, js, source, viewportHeight, viewportWidth]);

  const iframeRef = useRef(null);
  useEffect(() => {
    if (!iframeRef.current) {
      console.error("[SandboxPreview] IFrame ref does not exist!");
      return;
    }

    const iframe = iframeRef.current;
    const innerWindow = iframe.contentDocument.defaultView;
    const onLoad = () => {
      try {
        innerWindow.writeToPreviewConsole = onConsoleWrite;
        innerWindow.clearPreviewConsole = clearConsole;
        innerWindow.runUserCode();
      }
      catch(e) {
        console.log("onLoad caught error");
        console.log(e);
      }
    };
    iframe.addEventListener("load", onLoad);

    return (() => {
      iframe.removeEventListener("load", onLoad);
    });
  });

  return (
    <ErrorBoundary
      onError={(e) => {
        console.log("boundary caught error");
        console.log(e);
      }}
      >
      <iframe
        title="Project preview"
        sandbox="allow-scripts allow-same-origin"
        srcDoc={doc}
        style={{
          width: scaleCanvasToFit ? '100%' : viewportWidth,
          height: scaleCanvasToFit ? '100%' : viewportHeight,
          border: 0,
          background: '#fff',
        }}
        ref={iframeRef}
      />
    </ErrorBoundary>
  );
});

export default SandboxPreview;