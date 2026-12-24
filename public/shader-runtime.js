/**
 * Renders shader projects with WebGL 2 inside the preview.
 * @module preview/shader-runtime
 */
(() => {
  const canvas = document.getElementById('shader-canvas');
  const status = document.getElementById('shader-status');

  const imageFile = 'image.glsl';
  const passFiles = Array.isArray(window.shaderPassFiles) ? window.shaderPassFiles : [];
  const assetUrls = window.shaderAssets && typeof window.shaderAssets === 'object'
    ? window.shaderAssets
    : {};
  const assetChannels = new Set(Object.keys(assetUrls));
  const bufferPasses = passFiles
    .filter(file => typeof file === 'string' && /\.glsl$/i.test(file) && file.toLowerCase() !== imageFile)
    .map(file => {
      const baseName = file.split(/[\\/]/).pop().replace(/\.glsl$/i, '');
      const identifier = file
        .replace(/\.glsl$/i, '')
        .replace(/[\\/]/g, '_')
        .replace(/[^a-zA-Z0-9_]/g, '_')
        .toLowerCase();
      return { name: baseName, file, channel: `channel_${identifier}` };
    });
  const bufferIndexByChannel = new Map(
    bufferPasses.map((pass, index) => [pass.channel, index]),
  );
  const bufferOptions = new Map();
  const defaultBufferOptions = { filter: 'linear', mipmap: false, wrap: 'clamp' };
  /**
   * @param {Object} options
   * @returns {Object} Valid `filter`, `mipmap` and `wrap`.
   * @function normalizeBufferOptions
   * @memberof module:preview/shader-runtime~
   */
  function normalizeBufferOptions(options) {
    if (!options || typeof options !== 'object') options = {};
    return {
      filter: options.filter === 'nearest' ? 'nearest' : 'linear',
      mipmap: options.mipmap === true,
      wrap: ['repeat', 'mirror'].includes(options.wrap) ? options.wrap : 'clamp',
    };
  }
  for (const pass of bufferPasses) {
    bufferOptions.set(pass.file, normalizeBufferOptions(window.shaderBufferOptions?.[pass.file]));
  }
  const allPasses = [...bufferPasses, { name: 'Image', file: 'image.glsl' }];
  let bufferTargets = bufferPasses.map(() => ({ read: null, write: null }));
  const vertexSource = `#version 300 es
in vec2 aPosition;
out vec2 uv;

void main() {
  uv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

// Status notices are displayed over the shader preview.
  let statusTimeout = null;
  /**
   * Shows a notice over the canvas. Errors stay; others hide after 3 seconds.
   * @param {string} message
   * @param {boolean} [isError]
   * @function showStatus
   * @memberof module:preview/shader-runtime~
   */
  function showStatus(message, isError = false) {
    if (statusTimeout !== null) {
      clearTimeout(statusTimeout);
      statusTimeout = null;
    }

    status.hidden = false;
    status.textContent = message;
    status.classList.toggle('is-error', isError);

    if (!isError) {
      statusTimeout = setTimeout(() => {
        status.hidden = true;
        statusTimeout = null;
      }, 3000);
    }
  }

  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) {
    showStatus('WebGL 2 is unavailable in this browser.', true);
    return;
  }


  /**
   * @param {number} type
   * @param {string} source
   * @param {string} passName Used in error messages.
   * @returns {WebGLShader}
   * @function compileShader
   * @memberof module:preview/shader-runtime~
   */
  function compileShader(type, source, passName) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`${passName}: Could not allocate shader: Something went very wrong.`);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || 'Shader compiler error. But we\'re not sure why.';
      gl.deleteShader(shader);
      throw new Error(`${passName}: ${message}`);
    }
    return shader;
  }

  /**
   * @param {string} fragmentSource
   * @param {string} passName
   * @returns {WebGLProgram}
   * @function createProgram
   * @memberof module:preview/shader-runtime~
   */
  function createProgram(fragmentSource, passName) {
    let vertexShader = null;
    let fragmentShader = null;
    let program = null;
    try {
      vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource, `${passName} vertex`);
      fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource, passName);
      program = gl.createProgram();
      if (!program) throw new Error(`${passName}: Could not allocate a WebGL program.`);
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const message = gl.getProgramInfoLog(program) || 'Unknown program link error.';
        throw new Error(`${passName}: ${message}`);
      }
      return program;
    } catch (error) {
      if (program) gl.deleteProgram(program);
      throw error;
    } finally {
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
    }
  }

  /**
   * Fetches and compiles a pass and works out which textures it samples.
   * @param {Object} pass
   * @returns {Promise<Object>}
   * @function loadShader
   * @memberof module:preview/shader-runtime~
   */
  async function loadShader(pass) {
    const response = await fetch(pass.file);
    if (!response.ok) throw new Error(`${pass.name}: Could not load ${pass.file}.`);
    const source = await response.text();
    const samplerNames = [...source.matchAll(/\buniform\s+sampler2D\s+((?:channel|buffer|asset)_[a-zA-Z0-9_]+)\s*;/g)]
      .map(match => match[1]);
    const samplers = samplerNames.map(name => {
      const bufferChannel = name.startsWith('buffer_')
        ? `channel_${name.slice('buffer_'.length).toLowerCase()}`
        : name;
      const bufferIndex = bufferIndexByChannel.get(bufferChannel);
      return {
        uniformName: name,
        channel: bufferIndex === undefined ? name : bufferChannel,
        bufferIndex,
      };
    });
    const unknownChannel = samplers.find(sampler =>
      sampler.bufferIndex === undefined && !assetChannels.has(sampler.channel));
    if (unknownChannel) {
      throw new Error(`${pass.name}: ${unknownChannel.channel} does not match a GLSL pass or provided texture.`);
    }
    const program = createProgram(source, pass.name);
    return {
      ...pass,
      program,
      channels: samplers.map(sampler => sampler.channel),
      samplers: samplers.map(sampler => ({
        ...sampler,
        location: gl.getUniformLocation(program, sampler.uniformName),
      })),
      uniforms: {
        position: gl.getAttribLocation(program, 'aPosition'),
        resolution: gl.getUniformLocation(program, 'uResolution'),
        time: gl.getUniformLocation(program, 'uTime'),
        deltaTime: gl.getUniformLocation(program, 'uDeltaTime'),
        frame: gl.getUniformLocation(program, 'uFrame'),
        mouse: gl.getUniformLocation(program, 'uMouse'),
      },
    };
  }

  /**
   * @param {string} channel
   * @param {string} url
   * @returns {Promise<WebGLTexture>}
   * @function loadAssetTexture
   * @memberof module:preview/shader-runtime~
   */
  function loadAssetTexture(channel, url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const texture = gl.createTexture();
        if (!texture) {
          reject(new Error(`${channel}: Could not allocate a texture.`));
          return;
        }

        try {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          resolve(texture);
        } catch (error) {
          gl.deleteTexture(texture);
          reject(error);
        } finally {
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        }
      };
      image.onerror = () => reject(new Error(`${channel}: Could not load the provided texture.`));
      image.src = url;
    });
  }

  /**
   * Applies filtering and wrapping. Leaves the texture bound.
   * @param {WebGLTexture} texture
   * @param {Object} options
   * @function applyTargetOptions
   * @memberof module:preview/shader-runtime~
   */
  function applyTargetOptions(texture, options) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      options.mipmap
        ? options.filter === 'nearest' ? gl.NEAREST_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR
        : options.filter === 'nearest' ? gl.NEAREST : gl.LINEAR,
    );
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MAG_FILTER,
      options.filter === 'nearest' ? gl.NEAREST : gl.LINEAR,
    );
    const wrap = options.wrap === 'repeat'
      ? gl.REPEAT
      : options.wrap === 'mirror'
        ? gl.MIRRORED_REPEAT
        : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  /**
   * @param {number} width
   * @param {number} height
   * @param {Object} options
   * @returns {Object} `texture` and `framebuffer`.
   * @function createTarget
   * @memberof module:preview/shader-runtime~
   */
  function createTarget(width, height, options) {
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!texture || !framebuffer) {
      if (texture) gl.deleteTexture(texture);
      if (framebuffer) gl.deleteFramebuffer(framebuffer);
      throw new Error('Could not allocate a buffer pass target.');
    }

    //Allow user edit of these later: Resolved.  ACtually remembered to edit lol
    try {
      applyTargetOptions(texture, options);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error('Could not create a complete buffer pass target.');
      }

      return { texture, framebuffer };
    } catch (error) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(texture);
      throw error;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  /**
   * Fills a target with black.
   * @param {Object} target
   * @param {number} width
   * @param {number} height
   * @function clearTarget
   * @memberof module:preview/shader-runtime~
   */
  function clearTarget(target, width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  let targetsInitialized = false;
  //Reset everything upon resize since shader's aren't nice and flexy.
  /**
   * Makes a read and write target for each buffer pass.
   * @param {number} width
   * @param {number} height
   * @returns {Object[]}
   * @function createBufferTargets
   * @memberof module:preview/shader-runtime~
   */
  function createBufferTargets(width, height) {
    const targetsList = [];
    try {
      for (const pass of bufferPasses) {
        const options = bufferOptions.get(pass.file) ?? defaultBufferOptions;
        const targets = { read: null, write: null };
        targetsList.push(targets);
        targets.read = createTarget(width, height, options);
        targets.write = createTarget(width, height, options);
        clearTarget(targets.read, width, height);
        clearTarget(targets.write, width, height);
        if (options.mipmap) {
          gl.bindTexture(gl.TEXTURE_2D, targets.read.texture);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.bindTexture(gl.TEXTURE_2D, targets.write.texture);
          gl.generateMipmap(gl.TEXTURE_2D);
        }
      }
      return targetsList;
    } catch (error) {
      deleteBufferTargets(targetsList);
      throw error;
    }
  }

  /**
   * @param {Object} target
   * @function deleteTarget
   * @memberof module:preview/shader-runtime~
   */
  function deleteTarget(target) {
    if (!target) return;
    gl.deleteFramebuffer(target.framebuffer);
    gl.deleteTexture(target.texture);
  }

  /**
   * @param {Object[]} targetsList
   * @function deleteBufferTargets
   * @memberof module:preview/shader-runtime~
   */
  function deleteBufferTargets(targetsList) {
    for (const targets of targetsList) {
      deleteTarget(targets.read);
      deleteTarget(targets.write);
    }
  }

  /**
   * Recreates the buffers at the canvas size, clearing their contents.
   * @function resizeTargets
   * @memberof module:preview/shader-runtime~
   */
  function resizeTargets() {
    deleteBufferTargets(bufferTargets);
    bufferTargets = createBufferTargets(canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    targetsInitialized = true;
  }

  /**
   * Matches the canvas to its displayed size (pixel ratio capped at 2).
   * @function resizeCanvas
   * @memberof module:preview/shader-runtime~
   */
  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(bounds.width * pixelRatio));
    const height = Math.max(1, Math.floor(bounds.height * pixelRatio));
    if (canvas.width === width && canvas.height === height && targetsInitialized) return;
    canvas.width = width;
    canvas.height = height;
    resizeTargets();
    hasRenderedFrame = false;
  }

  /**
   * Resizes, and redraws if paused.
   * @function handleCanvasResize
   * @memberof module:preview/shader-runtime~
   */
  function handleCanvasResize() {
    resizeCanvas();
    if (ready && paused && !hasRenderedFrame) scheduleRender();
  }

  let pointerX = 0;
  let pointerY = 0;
  let clickX = 0;
  let clickY = 0;
  let frameCount = 0;
  let startTime = null;
  let previousTime = null;

  /**
   * @param {PointerEvent} event
   * @returns {number[]} Canvas pixels, with the origin at bottom left.
   * @function pointerPosition
   * @memberof module:preview/shader-runtime~
   */
  function pointerPosition(event) {
    const bounds = canvas.getBoundingClientRect();
    const ratioX = canvas.width / Math.max(1, bounds.width);
    const ratioY = canvas.height / Math.max(1, bounds.height);
    return [
      (event.clientX - bounds.left) * ratioX,
      (bounds.bottom - event.clientY) * ratioY,
    ];
  }

  canvas.addEventListener('pointermove', event => {
    [pointerX, pointerY] = pointerPosition(event);
  });
  canvas.addEventListener('pointerdown', event => {
    [pointerX, pointerY] = pointerPosition(event);
    [clickX, clickY] = [pointerX, pointerY];
  });
  canvas.addEventListener('pointerup', () => {
    //Prefer to keep the last click rather than reset, but it is an option.
    //clickX = 0;
    //clickY = 0;
  });

  /**
   * @param {Object} pass
   * @param {?Object} target Null draws to the screen.
   * @param {WebGLTexture[]} bufferTextures
   * @param {number} time
   * @param {number} deltaTime
   * @function drawPass
   * @memberof module:preview/shader-runtime~
   */
  function drawPass(pass, target, bufferTextures, time, deltaTime) {
    const program = pass.program;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);

    const { position, resolution, time: timeLocation, deltaTime: deltaTimeLocation, frame, mouse } = pass.uniforms;
    if (position >= 0) {
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    }

    //Best to have some helpers
    const set2f = (location, x, y) => {
      if (location !== null) gl.uniform2f(location, x, y);
    };
    const set1f = (location, value) => {
      if (location !== null) gl.uniform1f(location, value);
    };

    set2f(resolution, canvas.width, canvas.height);
    set1f(timeLocation, time);
    set1f(deltaTimeLocation, deltaTime);
    if (frame !== null) gl.uniform1i(frame, frameCount);
    if (mouse !== null) gl.uniform4f(mouse, pointerX, pointerY, clickX, clickY);

    pass.samplers.forEach(sampler => {
      const { channel, bufferIndex, location } = sampler;
      const texture = bufferIndex === undefined
        ? assetTextures.get(channel)
        : bufferTextures[bufferIndex];
      const textureUnit = channelUnits.get(channel);
      gl.activeTexture(gl.TEXTURE0 + textureUnit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (location !== null) gl.uniform1i(location, textureUnit);
    });

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Draws the buffer passes then the image, and swaps read and write buffers.
   * @param {number} time
   * @param {number} deltaTime
   * @function drawFrame
   * @memberof module:preview/shader-runtime~
   */
  function drawFrame(time, deltaTime) {
    const previousBufferTextures = bufferTargets.map(targets => targets.read.texture);
    const currentBufferTextures = bufferTargets.map(targets => targets.write.texture);
    bufferPasses.forEach((_, index) => {
      drawPass(programs[index], bufferTargets[index].write, previousBufferTextures, time, deltaTime);
    });

    bufferPasses.forEach((pass, index) => {
      if (!bufferOptions.get(pass.file)?.mipmap) return;
      gl.bindTexture(gl.TEXTURE_2D, currentBufferTextures[index]);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    drawPass(programs[programs.length - 1], null, currentBufferTextures, time, deltaTime);

    for (const targets of bufferTargets) {
      [targets.read, targets.write] = [targets.write, targets.read];
    }
  }

  let quadBuffer = null;
  let assetTextures = new Map();
  let channelUnits = new Map();
  let programs = [];
  let animationFrameId = null;
  let renderAnimationFrame = null;
  let capturing = false;
  let ready = false;
  let paused = false;
  let pausedElapsedTime = 0;
  let hasRenderedFrame = false;

  //Modified this section to be more functional when used with dynamic pausing and such.
  /**
   * Requests a frame unless one is pending.
   * @function scheduleRender
   * @memberof module:preview/shader-runtime~
   */
  function scheduleRender() {
    if (renderAnimationFrame && animationFrameId === null) {
      animationFrameId = requestAnimationFrame(renderAnimationFrame);
    }
  }

  /**
   * Restarts time and clears buffers without recompiling.
   * @function resetShader
   * @memberof module:preview/shader-runtime~
   */
  function resetShader() {
    if (paused && animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    frameCount = 0;
    startTime = null;
    previousTime = null;
    pausedElapsedTime = 0;
    bufferTargets.forEach((targets, index) => {
      const pass = bufferPasses[index];
      clearTarget(targets.read, canvas.width, canvas.height);
      clearTarget(targets.write, canvas.width, canvas.height);
      if (bufferOptions.get(pass.file)?.mipmap) {
        gl.bindTexture(gl.TEXTURE_2D, targets.read.texture);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindTexture(gl.TEXTURE_2D, targets.write.texture);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (paused && ready) {
      drawFrame(0, 0);
      hasRenderedFrame = true;
    }
  }

  /**
   * @param {Object} options Keyed by pass file name.
   * @function updateBufferOptions
   * @memberof module:preview/shader-runtime~
   */
  function updateBufferOptions(options) {
    if (!options || typeof options !== 'object') return;
    for (const [index, pass] of bufferPasses.entries()) {
      if (!Object.prototype.hasOwnProperty.call(options, pass.file)) continue;
      const normalized = normalizeBufferOptions(options[pass.file]);
      bufferOptions.set(pass.file, normalized);
      const targets = bufferTargets[index];
      if (!targets) continue;
      for (const target of [targets.read, targets.write]) {
        applyTargetOptions(target.texture, normalized);
        if (normalized.mipmap) gl.generateMipmap(gl.TEXTURE_2D);
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  //cleanup thoroughness
  /**
   * Deletes all WebGL objects.
   * @function releaseResources
   * @memberof module:preview/shader-runtime~
   */
  function releaseResources() {
    if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
    deleteBufferTargets(bufferTargets);
    bufferTargets = [];
    assetTextures.forEach(texture => gl.deleteTexture(texture));
    assetTextures.clear();
    programs.forEach(pass => gl.deleteProgram(pass.program));
    programs = [];
    if (quadBuffer) gl.deleteBuffer(quadBuffer);
    quadBuffer = null;
  }

  /**
   * Renders a PNG using temporary buffers, posts it to the editor, then restores the preview.
   * @param {Object} request `requestId`, `width`, `height`, `frames` and `time`.
   * @returns {Promise<void>}
   * @function captureScreenshot
   * @memberof module:preview/shader-runtime~
   */
  async function captureScreenshot(request) {
    const requestId = request.requestId;
    const width = Number(request.width);
    const height = Number(request.height);
    //Ensure numbers that are reasonable.
    const requestedFrames = request.frames === '' || request.frames === null || request.frames === undefined
      ? null
      : Number(request.frames);
    const requestedTime = request.time === '' || request.time === null || request.time === undefined
      ? null
      : Number(request.time);
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);

    //4K seems like a reasonable limit, just to make sure people don't crash their browser.
    //Still will happen if it's a heavy shader, but that's a problem on shadertoy too and not super simple to solve.
    if (!Number.isInteger(width) || !Number.isInteger(height)
      || width < 1 || height < 1 || width > maxTextureSize || height > maxTextureSize
      || width * height > 8294400) {
      throw new Error(`Image size must fit the device limit (${maxTextureSize}px per side, 8.3 megapixels total).`);
    }
    if (requestedFrames !== null
      && (!Number.isInteger(requestedFrames) || requestedFrames < 1 || requestedFrames > 600)) {
      throw new Error('Frame count must be between 1 and 600.');
    }
    if (requestedTime !== null
      && (!Number.isFinite(requestedTime) || requestedTime < 0 || requestedTime > 3600)) {
      throw new Error('Time must be between 0 and 3600 seconds.');
    }

    const frameTotal = requestedFrames ?? 1;
    const savedCanvasSize = { width: canvas.width, height: canvas.height };
    const savedTargets = bufferTargets;
    const savedClock = { frameCount, startTime, previousTime };
    let captureTargets = [];
    cancelAnimationFrame(animationFrameId);
    capturing = true;

    try {
      //Make a mini screenshot canvas and draw loop.
      canvas.width = width;
      canvas.height = height;
      captureTargets = createBufferTargets(width, height);
      bufferTargets = captureTargets;
      targetsInitialized = true;

      //Drawing out requested number of frames, with a breakout as anti-freeze.
      //Maybe not the best, look later Bearkirb, but it has worked for me in the past.
      for (let frame = 0; frame < frameTotal; frame += 1) {
        frameCount = frame;
        const time = requestedTime === null
          ? frame / 60
          : frameTotal === 1
            ? requestedTime
            : requestedTime * frame / (frameTotal - 1);
        const deltaTime = requestedTime !== null && frameTotal > 1
          ? requestedTime / (frameTotal - 1)
          : 1 / 60;
        drawFrame(time, deltaTime);
        if (frame % 12 === 11) await new Promise(resolve => setTimeout(resolve, 0));
      }

      const pixels = new Uint8Array(width * height * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const screenshotCanvas = document.createElement('canvas');
      screenshotCanvas.width = width;
      screenshotCanvas.height = height;
      const context = screenshotCanvas.getContext('2d');
      if (!context) throw new Error('Could not create an image for the shader screenshot.');
      const imageData = context.createImageData(width, height);
      const rowSize = width * 4;
      for (let row = 0; row < height; row += 1) {
        const sourceStart = (height - row - 1) * rowSize;
        imageData.data.set(pixels.subarray(sourceStart, sourceStart + rowSize), row * rowSize);
      }
      context.putImageData(imageData, 0, 0);
      window.parent.postMessage({
        type: 'kacl:shader-capture-result',
        requestId,
        data: screenshotCanvas.toDataURL('image/png'),
      }, '*');
    } finally { //yay cleanup time.
      deleteBufferTargets(captureTargets);
      canvas.width = savedCanvasSize.width;
      canvas.height = savedCanvasSize.height;
      bufferTargets = savedTargets;
      targetsInitialized = true;
      hasRenderedFrame = false;
      frameCount = savedClock.frameCount;
      startTime = savedClock.startTime;
      previousTime = null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      capturing = false;
      scheduleRender();
    }
  }

  window.addEventListener('message', event => {
    if (event.source !== window.parent) return;
    if (event.data?.type === 'kacl:shader-buffer-options') {
      updateBufferOptions(event.data.options);
      return;
    }
    if (event.data?.type === 'kacl:shader-reset') {
      resetShader();
      return;
    }
    if (event.data?.type === 'kacl:shader-playback') {
      if (event.data.paused === true && !paused) {
        pausedElapsedTime = startTime === null
          ? 0
          : Math.max(0, (performance.now() - startTime) / 1000);
        paused = true;
        //better handling this way
        if (ready && !hasRenderedFrame) scheduleRender();
      } else if (event.data.paused === false && paused) {
        paused = false;
        if (startTime !== null) startTime = performance.now() - pausedElapsedTime * 1000;
        previousTime = null;
        if (ready) scheduleRender();
      }
      return;
    }
    if (event.data?.type !== 'kacl:capture-shader') return;
    if (typeof event.data.requestId !== 'string') return;
    if (!ready) {
      window.parent.postMessage({
        type: 'kacl:shader-capture-error',
        requestId: event.data.requestId,
        message: 'Wait for the shader preview to finish compiling.',
      }, '*');
      return;
    }
    if (capturing) {
      window.parent.postMessage({
        type: 'kacl:shader-capture-error',
        requestId: event.data.requestId,
        message: 'A shader screenshot is already being rendered.',
      }, '*');
      return;
    }
    captureScreenshot(event.data).catch(error => {
      window.parent.postMessage({
        type: 'kacl:shader-capture-error',
        requestId: event.data.requestId,
        message: error instanceof Error ? error.message : String(error),
      }, '*');
    });
  });
  
  /**
   * Compiles every pass, loads textures and begins rendering.
   * @returns {Promise<void>}
   * @function start
   * @memberof module:preview/shader-runtime~
   */
  async function start() {
    showStatus('Compiling shader passes…');

    const channelNames = bufferPasses.map(pass => pass.channel);

    if (new Set(channelNames).size !== channelNames.length) {
      throw new Error('Two GLSL pass names resolve to the same channel name.');
    }
    
    programs = [];
    for (const pass of allPasses) {
      programs.push(await loadShader(pass));
    }

    const referencedAssets = [...new Set(
      programs.flatMap(pass => pass.channels.filter(channel => assetChannels.has(channel))),
    )];

    const referencedBuffers = bufferPasses
      .filter(buffer => programs.some(pass => pass.channels.includes(buffer.channel)))
      .map(buffer => buffer.channel);

    const textureChannels = [...referencedBuffers, ...referencedAssets];
    const maxTextureUnits = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
    if (textureChannels.length > maxTextureUnits) {
      throw new Error(`This shader uses ${textureChannels.length} textures, but this device supports ${maxTextureUnits} per pass.`);
    }
    channelUnits = new Map(textureChannels.map((channel, index) => [channel, index]));
    for (const channel of referencedAssets) {
      assetTextures.set(channel, await loadAssetTexture(channel, assetUrls[channel]));
    }

    quadBuffer = gl.createBuffer();
    if (!quadBuffer) throw new Error('Could not create fullscreen quad vertex buffer.');
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    resizeCanvas();
    if (!canvas.width || !canvas.height) {
      canvas.width = 1;
      canvas.height = 1;
      resizeTargets();
    }

    //Using modern flexing look at me!
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(handleCanvasResize).observe(canvas);
    } else {
      window.addEventListener('resize', handleCanvasResize);
    }

    renderAnimationFrame = timestamp => {
      animationFrameId = null;
      if (capturing) return;
      resizeCanvas();
      if (startTime === null) startTime = timestamp;
      //Hopefully airtight time calcs compared to shadertoy's weird startup behavior.
      const time = paused ? pausedElapsedTime : (timestamp - startTime) / 1000;
      const deltaTime = paused || previousTime === null ? 0 : (timestamp - previousTime) / 1000;
      previousTime = timestamp;

      drawFrame(time, deltaTime);
      if (!hasRenderedFrame) window.__cloverPreviewReady?.();
      frameCount += 1;
      hasRenderedFrame = true;
      //Handle paused time correctly this time to preserve edit pause.
      if (paused) {
        pausedElapsedTime = time;
        return;
      }
      scheduleRender();
    };
    ready = true;
    scheduleRender();
  }

  //light this candle
  start().catch(error => {
    window.__cloverPreviewFailed?.();
    releaseResources();
    showStatus(error instanceof Error ? error.message : String(error), true);
  });
})();
