/**
 * Files and assets for shader projects.
 * @module lib/shaderProject
 */
import blueNoiseUrl from '../assets/shader_assets/blue_noise_RGBA.png?url';
import cubemapUrl from '../assets/shader_assets/cubemap.png?url';
import organicUrl from '../assets/shader_assets/organic.png?url';
import textUrl from '../assets/shader_assets/text.png?url';
import whiteNoiseUrl from '../assets/shader_assets/white_noise_RGBA.png?url';

export const SHADER_ASSETS = [
  { channel: 'asset_blue_noise_rgba', name: 'Blue noise', filename: 'blue_noise_RGBA.png', url: blueNoiseUrl },
  { channel: 'asset_cubemap', name: 'Cubemap texture', filename: 'cubemap.png', url: cubemapUrl },
  { channel: 'asset_organic', name: 'Organic texture', filename: 'organic.png', url: organicUrl },
  { channel: 'asset_text', name: 'Text texture', filename: 'text.png', url: textUrl },
  { channel: 'asset_white_noise_rgba', name: 'White noise', filename: 'white_noise_RGBA.png', url: whiteNoiseUrl },
];
export const DEFAULT_SHADER_BUFFER_OPTIONS = {
  filter: 'linear',
  mipmap: false,
  wrap: 'clamp',
};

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
  <script>window.shaderAssets = /*SHADER_ASSETS*/;</script>
  <script>window.shaderBufferOptions = /*SHADER_BUFFER_OPTIONS*/;</script>
  <script src="/*SHADER_RUNTIME_URL*/"></script>
</body>
</html>`;

/**
 * Builds the shader preview page.
 * @param {Object} shaderFiles
 * @param {Object} shaderAssets
 * @param {string} shaderRuntimeUrl
 * @param {Object} [bufferOptions]
 * @returns {string} HTML.
 */
export function getShaderIndexHtml(shaderFiles, shaderAssets, shaderRuntimeUrl, bufferOptions = {}) {
  const safeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
  const safeUrl = shaderRuntimeUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return indexHtml
    .replace('/*SHADER_PASS_FILES*/', safeJson(shaderFiles))
    .replace('/*SHADER_ASSETS*/', safeJson(shaderAssets))
    .replace('/*SHADER_BUFFER_OPTIONS*/', safeJson(bufferOptions))
    .replace('/*SHADER_RUNTIME_URL*/', safeUrl);
}

/**
 * @param {string} origin
 * @param {string} baseUrl
 * @returns {string} URL of shader-runtime.js.
 */
export function getShaderRuntimeUrl(origin, baseUrl) {
  return `${origin}${baseUrl}`.replace(/\/$/, '') + '/shader-runtime.js';
}

/**
 * Replaces (or adds) index.html with the generated preview page.
 * @param {Object[]} files
 * @param {Object} shaderFiles
 * @param {string} shaderRuntimeUrl
 * @param {Object} [bufferOptions]
 * @returns {Object[]}
 */
export function getShaderProjectFiles(files, shaderFiles, shaderRuntimeUrl, bufferOptions = {}) {
  const shaderAssetUrls = Object.fromEntries(
    SHADER_ASSETS.map(asset => [asset.channel, asset.url]),
  );
  const indexContent = getShaderIndexHtml(shaderFiles, shaderAssetUrls, shaderRuntimeUrl, bufferOptions);
  let hasIndex = false;
  const projectFiles = files.map(file => {
    if (file.name.toLowerCase() !== 'index.html') return file;
    hasIndex = true;
    return { ...file, content: indexContent };
  });
  if (!hasIndex) projectFiles.push({ name: 'index.html', content: indexContent });
  return projectFiles;
}

export const DEFAULT_SHADER_FILES = [
  { name: 'index.html', content: indexHtml },
  {
    name: 'image.glsl',
    content: `${shaderHeader}void main() {
  fragColor = vec4(uv.x, uv.y, 0.5, 1.0);
}
`,
  },
];

/**
 * @returns {string} Starting GLSL for a new pass.
 */
export function getShaderPassStarter() {
  return `${shaderHeader}
void main() {
  fragColor = vec4(uv.x, uv.y, 0.5, 1.0);
}
`;
}
