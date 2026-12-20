import shaderRuntime from './shader-runtime.js?raw';

//Using u for uniforms since that is less misleading than the i from shadertoy.  Makes it seem like it's going to be an int.
const shaderHeader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform vec2 uResolution;
uniform float uTime;
uniform float uDeltaTime;
uniform int uFrame;
uniform vec4 uMouse;
`;

const indexHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: #080b14; }
    #shader-canvas { display: block; width: 100%; height: 100%; }
    #shader-status {
      position: fixed; right: 12px; bottom: 10px; max-width: min(80vw, 700px);
      padding: 6px 9px; border-radius: 6px; background: #080b14cc; color: #b7c5dd;
      font: 12px/1.4 system-ui, sans-serif; pointer-events: none;
    }
    #shader-status.is-error { color: #ffaaa6; white-space: pre-wrap; }
  </style>
</head>
<body>
  <canvas id="shader-canvas" aria-label="Live shader output"></canvas>
  <div id="shader-status" role="status"></div>
  <script>window.shaderPassFiles = /*SHADER_PASS_FILES*/;</script>
  <script>${shaderRuntime.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>`;

export const DEFAULT_SHADER_FILES = [
  { name: 'index.html', content: indexHtml },
  {
    name: 'image.glsl',
    content: `${shaderHeader}// Add a .glsl tab to create a buffer pass.
// For a pass named blur.glsl, sample it with uniform sampler2D channel_blur;
void main() {
  // uv ranges from 0 to 1 across the canvas.
  fragColor = vec4(uv.x, uv.y, 0.5, 1.0);
}
`,
  },
];

export function getShaderPassStarter(name) {
  const identifier = String(name)
    .replace(/\.glsl$/i, '')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .toLowerCase();
  return `${shaderHeader}// Read this pass with uniform sampler2D channel_${identifier};
// Then sample it with texture(channel_${identifier}, uv).
void main() {
  fragColor = vec4(uv.x, uv.y, 0.5, 1.0);
}
`;
}
