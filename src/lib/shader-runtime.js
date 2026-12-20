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
  const allPasses = [...bufferPasses, { name: 'Image', file: 'image.glsl' }];
  const bufferTargets = bufferPasses.map(() => ({ read: null, write: null }));
  const vertexSource = `#version 300 es
in vec2 aPosition;
out vec2 uv;

void main() {
  uv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

//Popups for the workspace.
  let statusTimeout = null;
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

  function createProgram(fragmentSource, passName) {
    const vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource, `${passName} vertex`);
    const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource, passName);
    const program = gl.createProgram();
    if (!program) throw new Error(`${passName}: Could not allocate a WebGL program.`);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program) || 'Unknown program link error.';
      gl.deleteProgram(program);
      throw new Error(`${passName}: ${message}`);
    }
    return program;
  }

  async function loadShader(pass) {
    const response = await fetch(pass.file);
    if (!response.ok) throw new Error(`${pass.name}: Could not load ${pass.file}.`);
    const source = await response.text();
    const channels = [...source.matchAll(/\buniform\s+sampler2D\s+((?:channel|asset)_[a-zA-Z0-9_]+)\s*;/g)]
      .map(match => match[1]);
    const bufferChannels = new Set(bufferPasses.map(buffer => buffer.channel));
    const unknownChannel = channels.find(channel =>
      !bufferChannels.has(channel) && !assetChannels.has(channel));
    if (unknownChannel) {
      throw new Error(`${pass.name}: ${unknownChannel} does not match a GLSL pass or provided texture.`);
    }
    return { program: createProgram(source, pass.name), channels };
  }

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

  function createTarget(width, height) {
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!texture || !framebuffer) throw new Error('Could not allocate a buffer pass target.');

    //Allow user edit of these later!  Bearkirb don't forget.
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(texture);
      throw new Error('Could not create a complete buffer pass target.');
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, framebuffer };
  }

  function clearTarget(target, width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  let targetsInitialized = false;
  //Reset everything upon resize since shader's aren't nice and flexy.
  function resizeTargets() {
    const width = canvas.width;
    const height = canvas.height;
    for (const targets of bufferTargets) {
      if (targets.read) {
        gl.deleteFramebuffer(targets.read.framebuffer);
        gl.deleteTexture(targets.read.texture);
      }
      if (targets.write) {
        gl.deleteFramebuffer(targets.write.framebuffer);
        gl.deleteTexture(targets.write.texture);
      }
      targets.read = createTarget(width, height);
      targets.write = createTarget(width, height);
      clearTarget(targets.read, width, height);
      clearTarget(targets.write, width, height);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    targetsInitialized = true;
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(bounds.width * pixelRatio));
    const height = Math.max(1, Math.floor(bounds.height * pixelRatio));
    if (canvas.width === width && canvas.height === height && targetsInitialized) return;
    canvas.width = width;
    canvas.height = height;
    resizeTargets();
  }

  let pointerX = 0;
  let pointerY = 0;
  let clickX = 0;
  let clickY = 0;
  let frameCount = 0;
  let startTime = null;
  let previousTime = null;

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

  function drawPass(pass, target, bufferTextures, assetTextures, channelUnits, time, deltaTime) {
    const program = pass.program;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);

    const position = gl.getAttribLocation(program, 'aPosition');
    if (position >= 0) {
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    }

    //Best to have some helpers
    const set2f = (name, x, y) => {
      const location = gl.getUniformLocation(program, name);
      if (location !== null) gl.uniform2f(location, x, y);
    };
    const set1f = (name, value) => {
      const location = gl.getUniformLocation(program, name);
      if (location !== null) gl.uniform1f(location, value);
    };

    set2f('uResolution', canvas.width, canvas.height);
    set1f('uTime', time);
    set1f('uDeltaTime', deltaTime);
    const frameLocation = gl.getUniformLocation(program, 'uFrame');
    if (frameLocation !== null) gl.uniform1i(frameLocation, frameCount);
    const mouseLocation = gl.getUniformLocation(program, 'uMouse');
    if (mouseLocation !== null) gl.uniform4f(mouseLocation, pointerX, pointerY, clickX, clickY);

    pass.channels.forEach(channel => {
      const bufferIndex = bufferPasses.findIndex(buffer => buffer.channel === channel);
      const texture = bufferIndex >= 0 ? bufferTextures[bufferIndex] : assetTextures.get(channel);
      const textureUnit = channelUnits.get(channel);
      gl.activeTexture(gl.TEXTURE0 + textureUnit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const location = gl.getUniformLocation(program, channel);
      if (location !== null) gl.uniform1i(location, textureUnit);
    });

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let quadBuffer = null;
  
  async function start() {
    showStatus('Compiling shader passes…');
    const channelNames = bufferPasses.map(pass => pass.channel);
    if (new Set(channelNames).size !== channelNames.length) {
      throw new Error('Two GLSL pass names resolve to the same channel name.');
    }
    const programs = await Promise.all(allPasses.map(loadShader));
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
    const channelUnits = new Map(textureChannels.map((channel, index) => [channel, index]));
    const assetTextures = new Map(await Promise.all(
      referencedAssets.map(async channel => [channel, await loadAssetTexture(channel, assetUrls[channel])]),
    ));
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

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(resizeCanvas).observe(canvas);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    requestAnimationFrame(render);

    function render(timestamp) {
      resizeCanvas();
      if (startTime === null) startTime = timestamp;
      //Hopefully airtight time calcs compared to shadertoy's weird startup behavior.
      const time = (timestamp - startTime) / 1000;
      const deltaTime = previousTime === null ? 0 : (timestamp - previousTime) / 1000;
      previousTime = timestamp;

      bufferPasses.forEach((pass, index) => {
        drawPass(
          programs[index],
          bufferTargets[index].write,
          bufferTargets.map(targets => targets.read.texture),
          assetTextures,
          channelUnits,
          time,
          deltaTime,
        );
      });

      drawPass(
        programs[programs.length - 1],
        null,
        bufferTargets.map(targets => targets.write.texture),
        assetTextures,
        channelUnits,
        time,
        deltaTime,
      );

      for (const targets of bufferTargets) {
        [targets.read, targets.write] = [targets.write, targets.read];
      }
      frameCount += 1;
      requestAnimationFrame(render);
    }
  }

  //light this candle
  start().catch(error => {
    showStatus(error instanceof Error ? error.message : String(error), true);
  });
})();
