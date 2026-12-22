/* ============================================================================
   Rose & Bouquet - WebGL2 engine
   Point-splat renderer with a dark velvet occlusion pass, additive crystal
   sprites, bloom and a responsive touch/mouse camera.
   (c) 2026 r9nar. All rights reserved.
   ========================================================================== */
(function (global) {
  'use strict';

  var canvas = document.getElementById('stage');
  var gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: true, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false
  });
  if (!gl) { showError('This browser does not support WebGL2.'); return; }

  var statusEl = document.getElementById('status');
  var hintEl = document.getElementById('hint');

  function showError(msg) {
    if (statusEl) { statusEl.textContent = msg; statusEl.classList.add('error'); }
  }

  /* ---------------------------------------------------------------- shaders */
  var VELVET_VS = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 aPos; in vec3 aCol; in float aOrder;',
    'uniform mat4 uProj, uView, uModel;',
    'out vec3 vCol; out float vOrder;',
    'void main(){ vCol = aCol; vOrder = aOrder;',
    '  gl_Position = uProj * uView * uModel * vec4(aPos, 1.0); }'
  ].join('\n');

  var VELVET_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 vCol; in float vOrder;',
    'uniform float uReveal;',
    'out vec4 fragColor;',
    'float sstep(float a, float b, float x){',
    '  float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }',
    'void main(){',
    '  if (vOrder > uReveal) discard;',
    '  float fade = sstep(uReveal + 0.01, uReveal - 0.06, vOrder);',
    '  fragColor = vec4(vCol * fade, 1.0); }'
  ].join('\n');

  var PART_VS = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 aPos; in vec3 aCol; in float aSize; in float aOrder;',
    'in float aPhase; in float aType; in float aTrail;',
    'uniform mat4 uProj, uView, uModel;',
    'uniform float uTime, uReveal, uPointScale, uMaxPoint;',
    'out vec3 vCol; out float vAlpha; out float vType; out float vPhase;',
    'float sstep(float a, float b, float x){',
    '  float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }',
    'void main(){',
    '  vec4 eyePos = uView * uModel * vec4(aPos, 1.0);',
    '  gl_Position = uProj * eyePos;',
    '  vType = aType; vPhase = aPhase;',
    '  if (aOrder > uReveal + 0.015) {',
    '    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;',
    '    vAlpha = 0.0; vCol = vec3(0.0); return; }',
    '  float age = uReveal - aOrder;',
    '  float appear = sstep(-0.015, 0.045, age);',
    '  float pop = exp(-pow((age - 0.022) / 0.032, 2.0));',
    '  float twinkle = 0.74 + 0.26 * sin(uTime * 3.6 + aPhase);',
    '  if (aType > 1.5 && aType < 2.5) twinkle = 0.52 + 0.48 * sin(uTime * 4.4 + aPhase * 1.7);',
    '  float pulse = 0.0;',
    '  if (aTrail >= 0.0) {',
    '    float h1 = fract(uTime * 0.14);',
    '    float h2 = fract(uTime * 0.14 + 0.50);',
    '    float d1 = min(abs(aTrail - h1), 1.0 - abs(aTrail - h1));',
    '    float d2 = min(abs(aTrail - h2), 1.0 - abs(aTrail - h2));',
    '    pulse = 0.72 * exp(-pow(d1 / 0.068, 2.0)) + 0.50 * exp(-pow(d2 / 0.068, 2.0));',
    '  }',
    '  float dist = max(1.5, -eyePos.z);',
    '  float sizeFactor = appear * (1.0 + 0.60 * pop + 0.50 * pulse);',
    '  if (aType > 1.5 && aType < 2.5) sizeFactor *= (0.72 + 0.46 * twinkle);',
    '  gl_PointSize = clamp(aSize * uPointScale * (13.6 / dist) * sizeFactor, 1.0, uMaxPoint);',
    '  vec3 boosted = aCol * (0.88 + 0.34 * twinkle + 0.90 * pop + 0.95 * pulse);',
    '  vCol = clamp(boosted, 0.0, 1.65);',
    '  vAlpha = appear * (0.88 + 0.12 * twinkle + 0.25 * pop);',
    '}'
  ].join('\n');

  var PART_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 vCol; in float vAlpha; in float vType; in float vPhase;',
    'out vec4 fragColor;',
    'void main(){',
    '  if (vAlpha <= 0.005) discard;',
    '  vec2 p = gl_PointCoord * 2.0 - 1.0;',
    '  float r = length(p);',
    '  if (r > 1.0) discard;',
    '  float intensity = 0.0;',
    '  vec3 outCol = vCol;',
    '  if (vType < 0.5) {',
    '    float core = exp(-r * r * 14.0);',
    '    float halo = exp(-r * r * 4.2) * 0.46;',
    '    intensity = (core + halo) * 0.90;',
    '    outCol = mix(vCol, vec3(1.0, 0.99, 0.96), core * 0.45);',
    '  } else if (vType < 1.5) {',
    '    float glow = pow(clamp(1.0 - r, 0.0, 1.0), 2.4);',
    '    intensity = glow * 0.28;',
    '  } else if (vType < 2.5) {',
    '    float ax = abs(p.x); float ay = abs(p.y);',
    '    float spikeH = exp(-ay * 17.0) * pow(clamp(1.0 - ax, 0.0, 1.0), 1.55);',
    '    float spikeV = exp(-ax * 17.0) * pow(clamp(1.0 - ay, 0.0, 1.0), 1.55);',
    '    float dx = abs(p.x * 0.7071 - p.y * 0.7071);',
    '    float dy = abs(p.x * 0.7071 + p.y * 0.7071);',
    '    float diag = (exp(-dy * 23.0) * pow(clamp(1.0 - dx * 1.4, 0.0, 1.0), 2.1)',
    '                + exp(-dx * 23.0) * pow(clamp(1.0 - dy * 1.4, 0.0, 1.0), 2.1)) * 0.42;',
    '    float center = exp(-r * r * 19.0);',
    '    intensity = (center * 1.25 + spikeH + spikeV + diag) * 0.95;',
    '    outCol = mix(vCol, vec3(1.0, 0.99, 0.97), clamp(center + 0.38 * (spikeH + spikeV), 0.0, 1.0));',
    '  } else {',
    '    float core = exp(-r * r * 16.0);',
    '    float halo = exp(-r * r * 5.0) * 0.50;',
    '    intensity = (core * 1.15 + halo) * 0.92;',
    '    outCol = mix(vCol, vec3(1.0, 1.0, 1.0), core * 0.58);',
    '  }',
    '  fragColor = vec4(outCol * intensity * vAlpha, intensity * vAlpha);',
    '}'
  ].join('\n');

  var QUAD_VS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 aQuad; out vec2 vUv;',
    'void main(){ vUv = aQuad * 0.5 + 0.5; gl_Position = vec4(aQuad, 0.0, 1.0); }'
  ].join('\n');

  var BRIGHT_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uTex; uniform float uThreshold;',
    'void main(){',
    '  vec3 c = texture(uTex, vUv).rgb;',
    '  float l = max(c.r, max(c.g, c.b));',
    '  float k = max(l - uThreshold, 0.0) / max(l, 1e-4);',
    '  fragColor = vec4(c * k, 1.0); }'
  ].join('\n');

  var BLUR_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uTex; uniform vec2 uDir;',
    'void main(){',
    '  vec3 sum = texture(uTex, vUv).rgb * 0.2270270270;',
    '  sum += texture(uTex, vUv + uDir * 1.3846153846).rgb * 0.3162162162;',
    '  sum += texture(uTex, vUv - uDir * 1.3846153846).rgb * 0.3162162162;',
    '  sum += texture(uTex, vUv + uDir * 3.2307692308).rgb * 0.0702702703;',
    '  sum += texture(uTex, vUv - uDir * 3.2307692308).rgb * 0.0702702703;',
    '  fragColor = vec4(sum, 1.0); }'
  ].join('\n');

  var COMP_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uScene, uBloom;',
    'uniform float uBloomStrength, uFade, uVignette, uBg;',
    'void main(){',
    '  vec3 s = texture(uScene, vUv).rgb;',
    '  vec3 b = texture(uBloom, vUv).rgb;',
    '  vec2 q = vUv - 0.5;',
    '  float rr = length(q);',
    '  vec3 bg = vec3(0.030, 0.010, 0.018) * exp(-rr * 3.1) * uBg;',
    '  vec3 c = s * 0.94 + b * uBloomStrength + bg;',
    '  vec3 over = max(c - 0.8, 0.0);',
    '  c = c - over + 0.2 * (1.0 - exp(-over / 0.2));',
    '  float vig = smoothstep(0.92, 0.28, rr * 1.34);',
    '  c *= mix(1.0, vig, uVignette);',
    '  fragColor = vec4(max(c, 0.0) * uFade, 1.0); }'
  ].join('\n');

  function compile(vsSrc, fsSrc, name) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(name + ' shader: ' + gl.getShaderInfoLog(s));
      }
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
    }
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { prog: p, u: u };
  }

  /* ---------------------------------------------------------------- matrices */
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy * 0.5), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }
  function lookAt(eye, target, up) {
    var zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    var zl = Math.hypot(zx, zy, zz) || 1e-8; zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1e-8; xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1
    ]);
  }
  function mul4(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }
  function rotX(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  }
  function rotY(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  }

  /* ----------------------------------------------------------------- programs */
  var progVelvet = compile(VELVET_VS, VELVET_FS, 'velvet');
  var progPart = compile(PART_VS, PART_FS, 'particle');
  var progBright = compile(QUAD_VS, BRIGHT_FS, 'bright');
  var progBlur = compile(QUAD_VS, BLUR_FS, 'blur');
  var progComp = compile(QUAD_VS, COMP_FS, 'composite');

  /* ------------------------------------------------------------------ state */
  var pointCount = 0, meshVerts = 0;
  var vaoPart = null, vaoMesh = null, vaoQuad = null;
  var bufPart = null, bufMesh = null, bufQuad = null;
  var fitV = 5.55, fitH = 3.45;
  var mode = 'rose';
  var maxPointSize = Math.min(108, (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 108])[1] || 108);

  var sceneFBO = null, sceneTex = null, sceneDepth = null;
  var bloomA = null, bloomB = null, fboA = null, fboB = null;
  var fbW = 0, fbH = 0, bloomW = 0, bloomH = 0;
  var floatOK = false;

  var startTime = 0;
  var userYaw = 0, userPitch = 0, zoomMul = 1;
  var velYaw = 0, velPitch = 0;
  var dragging = false, lastX = 0, lastY = 0;
  var pointers = {}, pinchDist = 0;
  var renderScale = 1, frameAcc = 0, frameN = 0, adapted = false;
  var lastTap = 0;

  var REVEAL_SEC = 8.0;
  var FOV = 48 * Math.PI / 180;

  /* ------------------------------------------------------------------ meshes */
  function uploadGeometry(sc) {
    pointCount = sc.pointCount;
    meshVerts = sc.triCount * 3;

    /* auto-frame from the point cloud so both rose and bouquet fit nicely */
    var pts = sc.particles, maxY = 0, maxXZ = 0;
    for (var b = 0; b < pts.length; b += 11) {
      var ay = Math.abs(pts[b + 1]);
      var axz = Math.max(Math.abs(pts[b]), Math.abs(pts[b + 2]));
      if (ay > maxY) maxY = ay;
      if (axz > maxXZ) maxXZ = axz;
    }
    fitV = Math.max(1.0, maxY + 0.55);
    fitH = Math.max(1.0, maxXZ + 0.55);

    if (vaoPart) gl.deleteVertexArray(vaoPart);
    if (vaoMesh) gl.deleteVertexArray(vaoMesh);
    if (bufPart) gl.deleteBuffer(bufPart);
    if (bufMesh) gl.deleteBuffer(bufMesh);

    vaoPart = gl.createVertexArray();
    gl.bindVertexArray(vaoPart);
    bufPart = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPart);
    gl.bufferData(gl.ARRAY_BUFFER, sc.particles, gl.STATIC_DRAW);
    var strideP = 11 * 4;
    var layout = [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 1, 28], [4, 1, 32], [5, 1, 36], [6, 1, 40]];
    for (var i = 0; i < layout.length; i++) {
      gl.enableVertexAttribArray(layout[i][0]);
      gl.vertexAttribPointer(layout[i][0], layout[i][1], gl.FLOAT, false, strideP, layout[i][2]);
    }

    vaoMesh = gl.createVertexArray();
    gl.bindVertexArray(vaoMesh);
    bufMesh = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMesh);
    gl.bufferData(gl.ARRAY_BUFFER, sc.mesh, gl.STATIC_DRAW);
    var strideM = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideM, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, strideM, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, strideM, 24);

    vaoQuad = gl.createVertexArray();
    gl.bindVertexArray(vaoQuad);
    bufQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /* --------------------------------------------------------------- framebufs */
  function makeTex(w, h, useFloat) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (useFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function buildTargets(w, h) {
    fbW = w; fbH = h;
    bloomW = Math.max(2, Math.floor(w / 3));
    bloomH = Math.max(2, Math.floor(h / 3));

    if (!floatOK) {
      floatOK = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    }

    if (sceneTex) gl.deleteTexture(sceneTex);
    if (sceneDepth) gl.deleteRenderbuffer(sceneDepth);
    if (sceneFBO) gl.deleteFramebuffer(sceneFBO);
    if (bloomA) gl.deleteTexture(bloomA);
    if (bloomB) gl.deleteTexture(bloomB);
    if (fboA) gl.deleteFramebuffer(fboA);
    if (fboB) gl.deleteFramebuffer(fboB);

    sceneTex = makeTex(fbW, fbH, floatOK);
    sceneFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    sceneDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, fbW, fbH);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sceneDepth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && floatOK) {
      floatOK = false;
      gl.deleteTexture(sceneTex);
      sceneTex = makeTex(fbW, fbH, false);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    }

    bloomA = makeTex(bloomW, bloomH, floatOK);
    bloomB = makeTex(bloomW, bloomH, floatOK);
    fboA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomA, 0);
    fboB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomB, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function resize() {
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var cssW = canvas.clientWidth || global.innerWidth;
    var cssH = canvas.clientHeight || global.innerHeight;
    var w = Math.max(2, Math.round(cssW * dpr * renderScale));
    var h = Math.max(2, Math.round(cssH * dpr * renderScale));
    if (w !== fbW || h !== fbH) {
      canvas.width = w; canvas.height = h;
      buildTargets(w, h);
    }
  }

  /* ------------------------------------------------------------------- input */
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function sstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function replay() {
    startTime = performance.now();
    userYaw = 0; userPitch = 0; velYaw = 0; velPitch = 0; zoomMul = 1;
    if (hintEl) hintEl.classList.remove('hidden');
  }

  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers);
    if (ids.length === 1) {
      dragging = true; lastX = e.clientX; lastY = e.clientY; velYaw = 0; velPitch = 0;
    } else if (ids.length === 2) {
      dragging = false;
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers);
    if (ids.length >= 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      var d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      if (pinchDist > 0) zoomMul = clamp(zoomMul * (pinchDist / d), 0.62, 1.7);
      pinchDist = d;
      return;
    }
    if (!dragging) return;
    var dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    userYaw += dx * 0.0085;
    userPitch = clamp(userPitch + dy * 0.006, -0.55, 0.55);
    velYaw = dx * 0.0085;
    velPitch = dy * 0.006;
    if (hintEl) hintEl.classList.add('hidden');
  });

  function endPointer(e) {
    delete pointers[e.pointerId];
    if (Object.keys(pointers).length === 0) {
      dragging = false; pinchDist = 0;
      var now = performance.now();
      if (now - lastTap < 320) replay();
      lastTap = now;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    zoomMul = clamp(zoomMul * Math.exp(e.deltaY * 0.0011), 0.62, 1.7);
  }, { passive: false });

  canvas.addEventListener('dblclick', replay);

  global.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') replay();
  });

  var replayBtn = document.getElementById('replay');
  if (replayBtn) replayBtn.addEventListener('click', replay);

  global.addEventListener('resize', resize);
  if (global.ResizeObserver) new ResizeObserver(resize).observe(canvas);

  /* ------------------------------------------------------------------ render */
  function drawQuad() {
    gl.bindVertexArray(vaoQuad);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    var dt = now - (frame.prev || now);
    frame.prev = now;
    var t = (now - startTime) / 1000;

    if (!adapted) {
      frameAcc += dt; frameN++;
      if (frameN >= 70) {
        if (frameAcc / frameN > 26) { renderScale = 0.72; adapted = true; resize(); }
        frameAcc = 0; frameN = 0;
      }
    }

    resize();

    if (!dragging) {
      userYaw += velYaw; userPitch = clamp(userPitch + velPitch, -0.55, 0.55);
      velYaw *= 0.92; velPitch *= 0.92;
    }

    var aspect = fbW / fbH;
    var tanHalf = Math.tan(FOV * 0.5);
    var needV = fitV / tanHalf;
    var needH = fitH / (tanHalf * aspect);
    var fit = Math.max(needV, needH) * 0.98;
    var zoomProg = sstep(0, 13, t);
    var dist = clamp(fit * (1 - 0.10 * zoomProg) * zoomMul, 4, 60);

    var proj = perspective(FOV, aspect, 0.2, 90);
    var view = lookAt([0, 0.02, dist], [0, 0.02, 0], [0, 1, 0]);

    var autoYaw = Math.sin(t * 0.45) * 0.30;
    var autoPitch = Math.sin(t * 0.30) * 0.065;
    var model = mul4(rotX(autoPitch + userPitch), rotY(autoYaw + userYaw));

    var reveal = sstep(0, REVEAL_SEC, t) * 1.15;
    var fade = sstep(0, 0.45, t);
    var pointScale = (fbH / 960) * 1.42;

    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
    gl.viewport(0, 0, fbW, fbH);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(progVelvet.prog);
    gl.uniformMatrix4fv(progVelvet.u.uProj, false, proj);
    gl.uniformMatrix4fv(progVelvet.u.uView, false, view);
    gl.uniformMatrix4fv(progVelvet.u.uModel, false, model);
    gl.uniform1f(progVelvet.u.uReveal, reveal);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.5, 2.5);
    gl.bindVertexArray(vaoMesh);
    gl.drawArrays(gl.TRIANGLES, 0, meshVerts);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.useProgram(progPart.prog);
    gl.uniformMatrix4fv(progPart.u.uProj, false, proj);
    gl.uniformMatrix4fv(progPart.u.uView, false, view);
    gl.uniformMatrix4fv(progPart.u.uModel, false, model);
    gl.uniform1f(progPart.u.uTime, t);
    gl.uniform1f(progPart.u.uReveal, reveal);
    gl.uniform1f(progPart.u.uPointScale, pointScale);
    gl.uniform1f(progPart.u.uMaxPoint, maxPointSize);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(vaoPart);
    gl.drawArrays(gl.POINTS, 0, pointCount);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
    gl.viewport(0, 0, bloomW, bloomH);
    gl.useProgram(progBright.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(progBright.u.uTex, 0);
    gl.uniform1f(progBright.u.uThreshold, 0.78);
    drawQuad();

    gl.useProgram(progBlur.prog);
    gl.uniform1i(progBlur.u.uTex, 0);
    for (var i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
      gl.bindTexture(gl.TEXTURE_2D, bloomA);
      gl.uniform2f(progBlur.u.uDir, (1.0 + i) / bloomW, 0);
      drawQuad();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
      gl.bindTexture(gl.TEXTURE_2D, bloomB);
      gl.uniform2f(progBlur.u.uDir, 0, (1.0 + i) / bloomH);
      drawQuad();
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, fbW, fbH);
    gl.useProgram(progComp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(progComp.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bloomA);
    gl.uniform1i(progComp.u.uBloom, 1);
    gl.uniform1f(progComp.u.uBloomStrength, 0.50);
    gl.uniform1f(progComp.u.uFade, fade);
    gl.uniform1f(progComp.u.uVignette, 0.45);
    gl.uniform1f(progComp.u.uBg, 1.0);
    drawQuad();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);

    if (!frame.started) {
      frame.started = true;
      if (statusEl) statusEl.classList.add('hidden');
      global.__sceneReady = true;
    }
    requestAnimationFrame(frame);
  }

  var running = false;
  function setSceneMode(next) {
    mode = (next === 'bouquet') ? 'bouquet' : 'rose';
    REVEAL_SEC = (mode === 'bouquet') ? 9.5 : 8.0;
    resize();
    var sc;
    try {
      sc = (mode === 'bouquet') ? global.buildBouquetScene() : global.buildRoseScene();
    } catch (err) {
      showError('Could not build the ' + mode + ': ' + err.message);
      return null;
    }
    uploadGeometry(sc);
    global.__sceneStats = {
      mode: mode, points: sc.pointCount, triangles: sc.triCount,
      floatFBO: floatOK, maxPointSize: maxPointSize
    };
    if (global.console) console.log('[' + mode + '] points=' + sc.pointCount + ' tris=' + sc.triCount);
    userYaw = 0; userPitch = 0; velYaw = 0; velPitch = 0; zoomMul = 1;
    startTime = performance.now();
    frame.started = false;
    if (statusEl) statusEl.classList.remove('hidden');
    if (hintEl) hintEl.classList.remove('hidden');
    document.body.dataset.mode = mode;
    return sc;
  }
  global.setSceneMode = setSceneMode;

  function boot() {
    var params = new URLSearchParams(global.location.search);
    setSceneMode(params.get('view') === 'bouquet' ? 'bouquet' : 'rose');
    if (!running) { running = true; requestAnimationFrame(frame); }
  }

  gl.canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    showError('The graphics context was lost. Reload the page to bring the scene back.');
  });

  if (statusEl) statusEl.classList.remove('hidden');
  setTimeout(boot, 40);
})(window);
