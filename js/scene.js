/* ============================================================================
   Rose & Bouquet - combined scene geometry
   Two self-contained builders: buildRoseScene() and buildBouquetScene().
   (c) 2026 r9nar. All rights reserved.
   ========================================================================== */

/* ---------------------------- SINGLE ROSE ------------------------------- */
/* ============================================================================
   Sparkling Rose - scene geometry
   One sculptural crystal-beaded rose on a golden stem with filigree leaves,
   sepals, drifting snowflakes and a spiralling light trail.
   Same point-splat + velvet occlusion format consumed by engine.js.
   ========================================================================== */
(function (global) {
  'use strict';

  var GOLDEN_ANGLE = Math.PI * (3.0 - Math.sqrt(5.0));

  /* ---- deterministic random (seeded, so every load looks the same) ------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rnd = mulberry32(2026);
  function uniform(a, b) { return a + (b - a) * rnd(); }
  function normal(mu, sigma) {
    var u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function randInt(a, b) { return a + Math.floor(rnd() * (b - a)); }

  /* ---- small math helpers ---------------------------------------------- */
  function clip(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function mix(a, b, t) { return a * (1 - t) + b * t; }
  function smoothstep(e0, e1, x) {
    var t = clip((x - e0) / (e1 - e0 + 1e-8), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  function scale3(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function norm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1e-8;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  /* orthonormal basis whose +Y points along dir */
  function rotationBasis(dir) {
    var y = norm(dir);
    var ref = [0, 0, 1];
    if (Math.abs(dot(y, ref)) > 0.94) ref = [1, 0, 0];
    var x = norm(cross(ref, y));
    var z = cross(x, y);
    return [x, y, z];
  }

  /* Catmull-Rom spline through every control point */
  function catmullRom(ctrl, sps) {
    var n = ctrl.length;
    var pStart = [2 * ctrl[0][0] - ctrl[1][0], 2 * ctrl[0][1] - ctrl[1][1], 2 * ctrl[0][2] - ctrl[1][2]];
    var pEnd = [2 * ctrl[n - 1][0] - ctrl[n - 2][0], 2 * ctrl[n - 1][1] - ctrl[n - 2][1], 2 * ctrl[n - 1][2] - ctrl[n - 2][2]];
    var ext = [pStart].concat(ctrl, [pEnd]);
    var out = [];
    var nSeg = n - 1;
    for (var i = 0; i < nSeg; i++) {
      var p0 = ext[i], p1 = ext[i + 1], p2 = ext[i + 2], p3 = ext[i + 3];
      for (var j = 0; j < sps; j++) {
        var t = (i === nSeg - 1) ? j / (sps - 1) : j / sps;
        var t2 = t * t, t3 = t2 * t;
        var r = [0, 0, 0];
        for (var c = 0; c < 3; c++) {
          r[c] = 0.5 * (2 * p1[c]
            + (-p0[c] + p2[c]) * t
            + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
            + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        }
        out.push(r);
      }
    }
    return out;
  }

  /* ---- growable float buffers ------------------------------------------ */
  function FloatBuf(cap) { this.d = new Float32Array(cap || 65536); this.n = 0; }
  FloatBuf.prototype.reserve = function (k) {
    if (this.n + k <= this.d.length) return;
    var cap = this.d.length;
    while (cap < this.n + k) cap *= 2;
    var nd = new Float32Array(cap);
    nd.set(this.d.subarray(0, this.n));
    this.d = nd;
  };
  FloatBuf.prototype.out = function () { return this.d.subarray(0, this.n); };

  /* ---- palette --------------------------------------------------------- */
  var C = {
    BURG_VELVET: [0.11, 0.014, 0.035],
    BURG_DARK: [0.46, 0.08, 0.17],
    BURG_MID: [0.78, 0.24, 0.36],
    BURG_BRIGHT: [0.96, 0.52, 0.62],
    BURG_RIM: [1.00, 0.90, 0.93],
    CHAMP_VELVET: [0.11, 0.08, 0.05],
    CHAMP_DARK: [0.52, 0.41, 0.30],
    CHAMP_MID: [0.84, 0.75, 0.64],
    CHAMP_BRIGHT: [0.98, 0.93, 0.85],
    CHAMP_RIM: [1.00, 0.99, 0.96],
    GOLD_DEEP: [0.62, 0.44, 0.24],
    GOLD_WARM: [0.98, 0.77, 0.50],
    GOLD_BRIGHT: [1.00, 0.91, 0.74],
    PEARL_WHITE: [1.00, 0.97, 0.92],
    LEAF_VELVET: [0.07, 0.05, 0.02],
    SNOW_WHITE: [1.00, 0.96, 0.90],
    TRAIL_PEACH: [1.00, 0.74, 0.52],
    STEM_GREEN: [0.16, 0.26, 0.13]
  };

  /* ---- scene builder --------------------------------------------------- */
  function Scene() {
    this.p = new FloatBuf(1 << 21);   // 11 floats per point
    this.m = new FloatBuf(1 << 20);   // 7 floats per mesh vertex
    this.points = 0;
    this.tris = 0;
  }

  /* one additive point: pos, colour, pixel size, reveal order, sprite type,
     twinkle phase, position along the light trail (-1 = not on the trail) */
  Scene.prototype.point = function (x, y, z, col, size, order, type, phase, trail) {
    var p = this.p;
    p.reserve(11);
    var d = p.d, n = p.n;
    d[n] = x; d[n + 1] = y; d[n + 2] = z;
    d[n + 3] = col[0]; d[n + 4] = col[1]; d[n + 5] = col[2];
    d[n + 6] = size;
    d[n + 7] = order;
    d[n + 8] = (phase === undefined || phase === null) ? uniform(0, 2 * Math.PI) : phase;
    d[n + 9] = (type === undefined) ? 0 : type;
    d[n + 10] = (trail === undefined) ? -1 : trail;
    p.n = n + 11;
    this.points++;
  };

  /* dark occlusion mesh vertex (colour + reveal order only) */
  Scene.prototype.vert = function (x, y, z, col, order) {
    var m = this.m;
    m.reserve(7);
    var d = m.d, n = m.n;
    d[n] = x; d[n + 1] = y; d[n + 2] = z;
    d[n + 3] = col[0]; d[n + 4] = col[1]; d[n + 5] = col[2];
    d[n + 6] = order;
    m.n = n + 7;
  };

  /* grid of points -> triangles, so the surface hides what is behind it */
  function Grid(n1, n2) {
    this.n1 = n1; this.n2 = n2;
    this.pos = new Float32Array(n1 * n2 * 3);
    this.col = new Float32Array(n1 * n2 * 3);
    this.ord = new Float32Array(n1 * n2);
  }
  Grid.prototype.set = function (i, j, x, y, z, col, o) {
    var k = i * this.n2 + j;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.col[k * 3] = col[0]; this.col[k * 3 + 1] = col[1]; this.col[k * 3 + 2] = col[2];
    this.ord[k] = o;
  };

  Scene.prototype.grid = function (g) {
    var n2 = g.n2;
    for (var i = 0; i < g.n1 - 1; i++) {
      for (var j = 0; j < n2 - 1; j++) {
        var a = i * n2 + j, b = (i + 1) * n2 + j, c = (i + 1) * n2 + j + 1, d = i * n2 + j + 1;
        this.vert(g.pos[a * 3], g.pos[a * 3 + 1], g.pos[a * 3 + 2], [g.col[a * 3], g.col[a * 3 + 1], g.col[a * 3 + 2]], g.ord[a]);
        this.vert(g.pos[b * 3], g.pos[b * 3 + 1], g.pos[b * 3 + 2], [g.col[b * 3], g.col[b * 3 + 1], g.col[b * 3 + 2]], g.ord[b]);
        this.vert(g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2], [g.col[c * 3], g.col[c * 3 + 1], g.col[c * 3 + 2]], g.ord[c]);
        this.vert(g.pos[a * 3], g.pos[a * 3 + 1], g.pos[a * 3 + 2], [g.col[a * 3], g.col[a * 3 + 1], g.col[a * 3 + 2]], g.ord[a]);
        this.vert(g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2], [g.col[c * 3], g.col[c * 3 + 1], g.col[c * 3 + 2]], g.ord[c]);
        this.vert(g.pos[d * 3], g.pos[d * 3 + 1], g.pos[d * 3 + 2], [g.col[d * 3], g.col[d * 3 + 1], g.col[d * 3 + 2]], g.ord[d]);
        this.tris += 2;
      }
    }
  };

  /* ==========================================================================
     1. The single hero rose: champagne heart -> burgundy outer petals,
        beaded crystal rims, curled reflexed edges and rhinestone stars.
     ========================================================================== */
  function addHeroRose(S, center, direction, scale) {
    var B = rotationBasis(direction);
    var bx = B[0], by = B[1], bz = B[2];
    var petals = 48;

    function world(lx, ly, lz, out) {
      out[0] = center[0] + lx * bx[0] + ly * by[0] + lz * bz[0];
      out[1] = center[1] + lx * bx[1] + ly * by[1] + lz * bz[1];
      out[2] = center[2] + lx * bx[2] + ly * by[2] + lz * bz[2];
      return out;
    }
    var tmp = [0, 0, 0];

    /* luminous swirling heart deep inside the bloom */
    for (var c = 0; c < 150; c++) {
      var ct = c / 149;
      var ca = ct * Math.PI * 8.5;
      var cr = scale * (0.015 + 0.17 * Math.pow(ct, 0.82));
      var ch = scale * (0.25 - 0.13 * ct);
      world(cr * Math.cos(ca), ch, cr * Math.sin(ca), tmp);
      S.point(tmp[0], tmp[1], tmp[2], mix3(C.CHAMP_BRIGHT, C.PEARL_WHITE, ct),
        (2.4 + 2.6 * ct) * (0.8 + 0.12 * scale), 0.34 + 0.04 * ct, c % 13 === 0 ? 2 : 0);
    }
    world(0, scale * 0.22, 0, tmp);
    S.point(tmp[0], tmp[1], tmp[2], C.GOLD_BRIGHT, 9.5 * scale, 0.34, 1);
    S.point(tmp[0], tmp[1], tmp[2], C.PEARL_WHITE, 7.5 * scale, 0.345, 2);

    for (var k = 0; k < petals; k++) {
      var q = k / (petals - 1);
      var reach = scale * (0.22 + 0.94 * Math.pow(q, 0.86));
      var leanDeg = 6 + 76 * Math.pow(q, 1.08);
      var curlAmt = 0.26 + 0.66 * Math.pow(q, 1.22);
      var span = 1.06 + 0.46 * q;
      var nsP = q < 0.35 ? 14 : (q < 0.72 ? 17 : 21);
      var nuP = q < 0.35 ? 19 : (q < 0.72 ? 24 : 29);
      var lean = leanDeg * Math.PI / 180;
      var sinL = Math.sin(lean), cosL = Math.cos(lean);
      var ordP = 0.36 + 0.30 * q;

      /* ombre: champagne/ivory heart blending into deep burgundy outer petals */
      var omb = smoothstep(0.14, 0.84, q);
      var cVel = mix3(C.CHAMP_VELVET, C.BURG_VELVET, omb);
      var cDark = mix3(C.CHAMP_DARK, C.BURG_DARK, omb);
      var cMid = mix3(C.CHAMP_MID, C.BURG_MID, omb);
      var cHi = mix3(C.CHAMP_BRIGHT, C.BURG_BRIGHT, omb);
      var cRim = mix3(C.CHAMP_RIM, C.BURG_RIM, omb);

      var gp = new Grid(nsP, nuP);
      var wpos = new Float32Array(nsP * nuP * 3);
      for (var i = 0; i < nsP; i++) {
        var s = mix(0.06, 1.0, i / (nsP - 1));
        var curl = curlAmt * smoothstep(0.48, 1.0, s);
        for (var j = 0; j < nuP; j++) {
          var u = mix(-1, 1, j / (nuP - 1));
          var tip = 0.17 * Math.exp(-Math.pow(u / 0.36, 2)) * smoothstep(0.56, 1.0, s);
          var edgeShape = 1 - 0.30 * Math.pow(Math.abs(u), 2.2) + tip;
          var ruffle = 0.044 * Math.sin(u * 4.6 + k * 1.7) * smoothstep(0.60, 1.0, s);
          var cupR = reach * (0.10 + 0.90 * s) * (edgeShape * sinL + 0.24 * curl + ruffle);
          var cupH = reach * (0.03 + (s * edgeShape) * cosL - 0.26 * curl * (0.65 + 0.35 * (1 - Math.abs(u))));
          var ang = GOLDEN_ANGLE * k + u * span * 0.56;
          var lx = cupR * Math.cos(ang), lz = cupR * Math.sin(ang);
          world(lx, cupH, lz, tmp);
          var kk = (i * nuP + j) * 3;
          wpos[kk] = tmp[0]; wpos[kk + 1] = tmp[1]; wpos[kk + 2] = tmp[2];

          /* dark velvet surface just under the petals, for depth */
          var velR = cupR * 0.955, velH = cupH - 0.045 * scale;
          world(velR * Math.cos(ang), velH, velR * Math.sin(ang), tmp);
          gp.set(i, j, tmp[0], tmp[1], tmp[2], mix3(scale3(cVel, 0.65), scale3(cVel, 1.55), s), ordP);

          /* beaded petal surface */
          var rimTop = smoothstep(0.80, 1.0, s);
          var rimSide = smoothstep(0.85, 1.0, Math.abs(u)) * smoothstep(0.25, 0.72, s);
          var rim = clip(rimTop + 0.85 * rimSide, 0, 1);
          var shade = clip(0.12 + 0.52 * s + 0.24 * q - 0.09 * u * u, 0, 1);
          var col = mix3(cDark, cMid, shade);
          col = mix3(col, cHi, smoothstep(0.50, 0.95, s) * 0.62);
          col = mix3(col, cRim, rim * 0.95);
          S.point(tmp[0], tmp[1], tmp[2], col, (2.45 + 2.0 * rim) * (0.75 + 0.22 * scale), ordP + 0.02 * s, 0);

          /* occasional crystal dew bead on the petal face */
          if (s > 0.45 && j % 5 === 2 && i % 3 === 1) {
            S.point(tmp[0], tmp[1], tmp[2], mix3(cRim, C.GOLD_BRIGHT, 0.45),
              5.2 * (0.8 + 0.12 * scale), ordP + 0.025, 1);
          }
        }
      }
      S.grid(gp);

      /* subtle beaded spine to separate the outer petals */
      if (q > 0.35) {
        var jMid = Math.floor(nuP / 2);
        for (var sp = 3; sp < nsP; sp += 2) {
          var midK = (sp * nuP + jMid) * 3;
          S.point(wpos[midK], wpos[midK + 1], wpos[midK + 2],
            mix3(cMid, cRim, 0.55), 2.5 + 1.2 * q, ordP + 0.024, 0);
        }
      }

      /* bright beaded rim along the petal edge */
      var rimSz = (3.4 + 1.1 * q) * (0.75 + 0.18 * scale);
      var last = (nsP - 1) * nuP;
      for (j = 0; j < nuP; j++) {
        var e = (last + j) * 3;
        S.point(wpos[e], wpos[e + 1], wpos[e + 2], cRim, rimSz, ordP + 0.028, 0);
        if (j < nuP - 1) {
          var e2 = (last + j + 1) * 3;
          S.point((wpos[e] + wpos[e2]) * 0.5, (wpos[e + 1] + wpos[e2 + 1]) * 0.5,
            (wpos[e + 2] + wpos[e2 + 2]) * 0.5, cRim, rimSz, ordP + 0.028, 0);
        }
        if (j % 3 === 0) {
          S.point(wpos[e], wpos[e + 1], wpos[e + 2], mix3(cRim, C.PEARL_WHITE, 0.5),
            (6.5 + 2.0 * q) * (0.8 + 0.1 * scale), ordP + 0.032, 1);
        }
      }
      for (i = 2; i < nsP; i++) {
        var el = (i * nuP) * 3, er = (i * nuP + nuP - 1) * 3;
        S.point(wpos[el], wpos[el + 1], wpos[el + 2], cRim, rimSz, ordP + 0.028, 0);
        S.point(wpos[er], wpos[er + 1], wpos[er + 2], cRim, rimSz, ordP + 0.028, 0);
      }

      /* starburst rhinestones on the outer petals */
      if (k >= petals - 18 && k % 3 === 0) {
        var gidx = (last + Math.floor(nuP / 2)) * 3;
        S.point(wpos[gidx], wpos[gidx + 1], wpos[gidx + 2], cRim, 15 * scale * 0.55, ordP + 0.04, 2);
      }
    }
  }

  /* ==========================================================================
     2. Calyx (sepals) beneath the bloom and a single golden beaded stem
     ========================================================================== */
  function addCalyx(S, base, direction, scale) {
    var B = rotationBasis(direction);
    var bx = B[0], by = B[1], bz = B[2];
    var nSep = 6;
    for (var k = 0; k < nSep; k++) {
      var ang = k / nSep * Math.PI * 2 + 0.3;
      for (var i = 0; i <= 26; i++) {
        var s = i / 26;
        var rr = scale * (0.06 + 0.62 * s);
        var hh = -scale * (0.02 + 0.55 * Math.pow(s, 1.3));
        var w = scale * 0.13 * Math.sin(s * Math.PI) * (1 - 0.3 * s);
        for (var j = -2; j <= 2; j++) {
          var u = j / 2;
          var a2 = ang + u * w / Math.max(rr, 0.01);
          var px = base[0] + rr * Math.cos(a2) * bx[0] + hh * by[0] + rr * Math.sin(a2) * bz[0];
          var py = base[1] + rr * Math.cos(a2) * bx[1] + hh * by[1] + rr * Math.sin(a2) * bz[1];
          var pz = base[2] + rr * Math.cos(a2) * bx[2] + hh * by[2] + rr * Math.sin(a2) * bz[2];
          var rim = smoothstep(0.75, 1.0, Math.abs(u)) + smoothstep(0.82, 1.0, s);
          var col = mix3(scale3(C.STEM_GREEN, 0.9), C.GOLD_WARM, clip(0.32 * s + rim * 0.55, 0, 1));
          col = mix3(col, C.GOLD_BRIGHT, smoothstep(0.92, 1.0, s) * 0.8);
          S.point(px, py, pz, col, 2.4 + 1.4 * clip(rim, 0, 1), 0.28 + 0.06 * s, 0);
        }
      }
    }
  }

  function addStem(S) {
    var p0 = [0.02, -4.35, -0.10];
    var p1 = [0.28, -2.30, -0.02];
    var p2 = [0.00, -0.22, 0.00];
    var n = 130, across = 6;
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), it = 1 - t;
      var cx = it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0];
      var cy = it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1];
      var cz = it * it * p0[2] + 2 * it * t * p1[2] + t * t * p2[2];
      var tx = 2 * it * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
      var ty = 2 * it * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
      var tz = 2 * it * (p1[2] - p0[2]) + 2 * t * (p2[2] - p1[2]);
      var sideN = norm(cross(norm([tx, ty, tz]), [0, 0, 1]));
      var rad = mix(0.085, 0.055, t);
      for (var j = 0; j < across; j++) {
        var u = mix(-1, 1, j / (across - 1));
        var px = cx + sideN[0] * u * rad;
        var py = cy + sideN[1] * u * rad;
        var pz = cz + 0.06 * (1 - u * u);
        var edge = smoothstep(0.55, 1.0, Math.abs(u));
        var col = mix3(scale3(C.STEM_GREEN, 0.95), C.GOLD_WARM, 0.42 + 0.38 * edge);
        col = mix3(col, C.GOLD_BRIGHT, edge * 0.65);
        S.point(px, py, pz, col, 2.3 + 1.0 * edge, 0.10 + 0.20 * t, 0);
      }
      if (i % 22 === 12) {
        S.point(cx + sideN[0] * rad, cy, cz, C.GOLD_BRIGHT, 3.6, 0.16 + 0.14 * t, 0);
      }
    }
    /* golden bead at the cut end of the stem */
    S.point(p0[0], p0[1], p0[2], C.GOLD_WARM, 7.0, 0.10, 1);
  }

  /* ==========================================================================
     3. Filigree gold leaves branching off the stem
     ========================================================================== */
  function addLeaf(S, base, direction, length, width, order) {
    var B = rotationBasis(direction);
    var bx = B[0], by = B[1], bz = B[2];

    function profile(s) { return Math.pow(Math.sin(s * Math.PI), 0.78) * (1 - 0.18 * s); }
    function at(s, u, out) {
      var lx = u * width * profile(s);
      var ly = s * length;
      var lz = -0.16 * length * Math.pow(s, 1.8) + 0.06 * width * (1 - Math.abs(u));
      out[0] = base[0] + lx * bx[0] + ly * by[0] + lz * bz[0];
      out[1] = base[1] + lx * bx[1] + ly * by[1] + lz * bz[1];
      out[2] = base[2] + lx * bx[2] + ly * by[2] + lz * bz[2];
      return out;
    }

    var p = [0, 0, 0], n = 30;
    for (var i = 0; i <= n; i++) {
      var s = i / n;
      var taper = 0.35 + 0.65 * Math.sin(s * Math.PI);
      at(s, -1, p);
      S.point(p[0], p[1], p[2], C.GOLD_BRIGHT, 2.3 + 1.2 * taper, order + 0.03, 0);
      at(s, 1, p);
      S.point(p[0], p[1], p[2], C.GOLD_BRIGHT, 2.3 + 1.2 * taper, order + 0.03, 0);
    }
    for (i = 0; i <= n; i++) {
      at(i / n, 0, p);
      S.point(p[0], p[1], p[2], C.GOLD_WARM, 2.7, order + 0.02, 0);
    }
    var stations = [0.16, 0.34, 0.52, 0.70, 0.86];
    for (var k = 0; k < stations.length; k++) {
      for (var side = -1; side <= 1; side += 2) {
        var s0 = stations[k];
        var reach = (1.0 - Math.abs(s0 - 0.45) * 0.55);
        for (var v = 1; v <= 7; v++) {
          var f = v / 7;
          var sv = s0 + f * 0.09 * reach;
          var uv = side * f * 0.92 * reach;
          at(sv, uv, p);
          var col = mix3(C.GOLD_DEEP, C.GOLD_BRIGHT, 0.35 + 0.6 * f);
          S.point(p[0], p[1], p[2], col, 2.0 + 0.8 * f, order + 0.02, 0);
        }
      }
    }
    at(0, 0, p);
    S.point(p[0], p[1], p[2], C.GOLD_BRIGHT, 4.4, order + 0.03, 0);
  }

  /* ==========================================================================
     4. Six-pointed crystalline snowflakes
     ========================================================================== */
  function addSnowflake(S, center, radius, order, tiltZ, tiltY) {
    var cz = Math.cos(tiltZ), sz2 = Math.sin(tiltZ);
    var cy = Math.cos(tiltY), sy2 = Math.sin(tiltY);
    var R = [
      [cz * cy, -sz2, cz * sy2],
      [sz2 * cy, cz, sz2 * sy2],
      [-sy2, 0, cy]
    ];
    function put(x, y, size) {
      var wx = R[0][0] * x + R[0][1] * y + center[0];
      var wy = R[1][0] * x + R[1][1] * y + center[1];
      var wz = R[2][0] * x + R[2][1] * y + center[2];
      S.point(wx, wy, wz, C.SNOW_WHITE, size, order, 3);
    }
    for (var k = 0; k < 6; k++) {
      var ang = k * Math.PI / 3;
      var dx = Math.cos(ang), dy = Math.sin(ang);
      for (var r = 0; r < 15; r++) {
        var rr = radius * r / 14;
        put(rr * dx, rr * dy, mix(3.4, 2.4, r / 14));
      }
      var barbs = [[0.30, 0.18], [0.56, 0.34], [0.79, 0.22]];
      for (var bi = 0; bi < 3; bi++) {
        var frac = barbs[bi][0], blen = barbs[bi][1];
        var bxp = radius * frac * dx, byp = radius * frac * dy;
        for (var sg = -1; sg <= 1; sg += 2) {
          var bAng = ang + sg * 0.92;
          for (var br = 0; br < 7; br++) {
            var bl = radius * blen * br / 6;
            put(bxp + bl * Math.cos(bAng), byp + bl * Math.sin(bAng), 2.55);
          }
        }
      }
      var nextAng = (k + 1) * Math.PI / 3;
      var hr = radius * 0.24;
      var pax = hr * dx, pay = hr * dy;
      var pbx = hr * Math.cos(nextAng), pby = hr * Math.sin(nextAng);
      for (var h = 0; h < 6; h++) {
        var ht = h / 5;
        put(mix(pax, pbx, ht), mix(pay, pby, ht), 2.2);
      }
    }
    S.point(center[0], center[1], center[2], C.GOLD_BRIGHT, 30 * radius, order, 1);
    S.point(center[0], center[1], center[2], C.PEARL_WHITE, 28 * radius, order + 0.01, 2);
  }

  /* ==========================================================================
     5. Spiralling light trail around the rose, snowflakes and stardust
     ========================================================================== */
  function addSparkleAura(S) {
    var ctrl = [
      [-0.25, -4.45, 0.35], [0.75, -3.85, 0.72], [1.32, -2.85, 0.35], [0.92, -1.80, -0.55],
      [-0.25, -1.05, -0.95], [-1.55, -0.35, -0.45], [-2.15, 0.85, 0.45], [-1.55, 2.20, 1.05],
      [-0.15, 3.05, 0.90], [1.35, 3.10, 0.15], [2.25, 2.20, -0.70], [2.05, 0.85, -0.85],
      [1.05, 0.10, 0.25], [-0.25, 0.45, 1.25], [-1.15, 1.65, 1.35], [-0.85, 2.95, 0.65],
      [0.35, 3.75, -0.15], [1.60, 3.80, 0.35], [2.25, 4.25, 0.15], [1.25, 4.75, -0.20],
      [0.00, 4.65, 0.05]
    ];
    var curve = catmullRom(ctrl, 44);
    var n = curve.length;
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var ord = 0.62 + 0.32 * t;
      S.point(curve[i][0], curve[i][1], curve[i][2], C.TRAIL_PEACH, 3.3, ord, 0, null, t);
      if (i % 4 === 0) S.point(curve[i][0], curve[i][1], curve[i][2], C.GOLD_WARM, 14.0, ord, 1, null, t);
      if (i % 18 === 0) S.point(curve[i][0], curve[i][1], curve[i][2], C.PEARL_WHITE, 5.4, ord, 0, null, t);
      if (i % 32 === 6) S.point(curve[i][0], curve[i][1], curve[i][2], C.PEARL_WHITE, 20.0, ord + 0.01, 2, null, t);
    }
    for (var d = 0; d < 460; d++) {
      var idx = randInt(0, n);
      var c = curve[idx];
      S.point(c[0] + normal(0, 0.16), c[1] + normal(0, 0.16), c[2] + normal(0, 0.16),
        mix3(C.TRAIL_PEACH, C.PEARL_WHITE, rnd()), uniform(1.7, 3.8),
        0.62 + 0.32 * (idx / (n - 1)), 0, null, idx / (n - 1));
    }

    var snow = [
      [1.95, 4.35, 0.25, 0.46, 0.86, 0.12, -0.12],
      [-2.05, 3.65, 0.35, 0.42, 0.88, -0.15, 0.14],
      [2.45, 1.75, 0.65, 0.34, 0.78, 0.25, -0.18],
      [-2.55, 0.55, 0.55, 0.32, 0.74, -0.10, -0.22],
      [1.55, -1.95, 0.85, 0.28, 0.70, 0.18, 0.04],
      [-1.45, -2.85, 0.60, 0.26, 0.68, -0.22, 0.18]
    ];
    for (i = 0; i < snow.length; i++) {
      var q = snow[i];
      addSnowflake(S, [q[0], q[1], q[2]], q[3], q[4], q[5], q[6]);
    }

    var stars = [
      [-2.55, 2.85, 0.35, 19.0], [-2.85, 1.35, 0.30, 17.0], [-1.35, 4.15, 0.20, 18.0],
      [2.75, 2.75, -0.15, 18.0], [2.35, -0.65, 0.65, 20.0], [-1.95, -1.35, 0.70, 19.0],
      [0.85, -2.65, 0.55, 17.0], [0.00, 4.95, 0.20, 22.0], [-2.95, -0.25, 0.45, 18.0]
    ];
    for (i = 0; i < stars.length; i++) {
      S.point(stars[i][0], stars[i][1], stars[i][2], C.PEARL_WHITE, stars[i][3], uniform(0.68, 0.96), 2);
    }

    for (i = 0; i < 340; i++) {
      S.point(uniform(-3.6, 3.6), uniform(-5.0, 5.2), uniform(-2.2, 2.2), C.GOLD_BRIGHT,
        uniform(1.6, 3.8), uniform(0.20, 0.98), 0);
    }
  }

  /* ==========================================================================
     Assemble the single rose
     ========================================================================== */
  function build() {
    var S = new Scene();

    addStem(S);
    addCalyx(S, [-0.02, -0.18, 0.02], [0, 1, 0.14], 1.45);

    /* three filigree leaves along the stem */
    var leaves = [
      [[0.18, -1.55, 0.02], [-0.92, 0.34, 0.16], 1.45, 0.46],
      [[0.24, -2.45, 0.00], [0.94, 0.30, 0.14], 1.30, 0.42],
      [[0.16, -3.25, -0.04], [-0.88, 0.42, 0.12], 1.00, 0.32]
    ];
    for (var i = 0; i < leaves.length; i++) {
      addLeaf(S, leaves[i][0], leaves[i][1], leaves[i][2], leaves[i][3], 0.22 + 0.06 * i);
    }

    /* one large hero bloom */
    addHeroRose(S, [0.00, 1.10, 0.12], [0.00, 0.42, 0.91], 2.28);

    addSparkleAura(S);

    return {
      particles: S.p.out(),
      mesh: S.m.out(),
      pointCount: S.points,
      triCount: S.tris
    };
  }

  global.buildRoseScene = build;
})(window);

/* ------------------------------ BOUQUET -------------------------------- */
/* ============================================================================
   Sparkling Bouquet - scene geometry
   Roses, petals, leaves, sprigs, rhinestones and the heart light trail,
   built as beaded surfaces with a dark velvet occlusion mesh.
   (c) 2026 r9nar. All rights reserved.
   ========================================================================== */
(function (global) {
  'use strict';

  var GOLDEN_ANGLE = Math.PI * (3.0 - Math.sqrt(5.0));

  /* ---- deterministic random (seeded, so every load looks the same) ------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rnd = mulberry32(2026);
  function uniform(a, b) { return a + (b - a) * rnd(); }
  function normal(mu, sigma) {
    var u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function randInt(a, b) { return a + Math.floor(rnd() * (b - a)); }

  /* ---- small math helpers ---------------------------------------------- */
  function clip(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function mix(a, b, t) { return a * (1 - t) + b * t; }
  function smoothstep(e0, e1, x) {
    var t = clip((x - e0) / (e1 - e0 + 1e-8), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  function scale3(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function norm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1e-8;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  /* orthonormal basis whose +Y points along dir */
  function rotationBasis(dir) {
    var y = norm(dir);
    var ref = [0, 0, 1];
    if (Math.abs(dot(y, ref)) > 0.94) ref = [1, 0, 0];
    var x = norm(cross(ref, y));
    var z = cross(x, y);
    return [x, y, z];
  }

  /* Catmull-Rom spline through every control point */
  function catmullRom(ctrl, sps) {
    var n = ctrl.length;
    var pStart = [2 * ctrl[0][0] - ctrl[1][0], 2 * ctrl[0][1] - ctrl[1][1], 2 * ctrl[0][2] - ctrl[1][2]];
    var pEnd = [2 * ctrl[n - 1][0] - ctrl[n - 2][0], 2 * ctrl[n - 1][1] - ctrl[n - 2][1], 2 * ctrl[n - 1][2] - ctrl[n - 2][2]];
    var ext = [pStart].concat(ctrl, [pEnd]);
    var out = [];
    var nSeg = n - 1;
    for (var i = 0; i < nSeg; i++) {
      var p0 = ext[i], p1 = ext[i + 1], p2 = ext[i + 2], p3 = ext[i + 3];
      for (var j = 0; j < sps; j++) {
        var t = (i === nSeg - 1) ? j / (sps - 1) : j / sps;
        var t2 = t * t, t3 = t2 * t;
        var r = [0, 0, 0];
        for (var c = 0; c < 3; c++) {
          r[c] = 0.5 * (2 * p1[c]
            + (-p0[c] + p2[c]) * t
            + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
            + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        }
        out.push(r);
      }
    }
    return out;
  }

  /* ---- growable float buffers ------------------------------------------ */
  function FloatBuf(cap) { this.d = new Float32Array(cap || 65536); this.n = 0; }
  FloatBuf.prototype.reserve = function (k) {
    if (this.n + k <= this.d.length) return;
    var cap = this.d.length;
    while (cap < this.n + k) cap *= 2;
    var nd = new Float32Array(cap);
    nd.set(this.d.subarray(0, this.n));
    this.d = nd;
  };
  FloatBuf.prototype.out = function () { return this.d.subarray(0, this.n); };

  /* ---- palette --------------------------------------------------------- */
  var C = {
    BURG_VELVET: [0.11, 0.014, 0.035],
    BURG_DARK: [0.46, 0.08, 0.17],
    BURG_MID: [0.78, 0.24, 0.36],
    BURG_BRIGHT: [0.96, 0.52, 0.62],
    BURG_RIM: [1.00, 0.90, 0.93],
    CHAMP_VELVET: [0.11, 0.08, 0.05],
    CHAMP_DARK: [0.52, 0.41, 0.30],
    CHAMP_MID: [0.84, 0.75, 0.64],
    CHAMP_BRIGHT: [0.98, 0.93, 0.85],
    CHAMP_RIM: [1.00, 0.99, 0.96],
    WRAP_VELVET: [0.075, 0.010, 0.024],
    WRAP_DARK: [0.36, 0.045, 0.11],
    WRAP_MID: [0.74, 0.18, 0.30],
    WRAP_RIM: [1.00, 0.78, 0.84],
    GOLD_DEEP: [0.62, 0.44, 0.24],
    GOLD_WARM: [0.98, 0.77, 0.50],
    GOLD_BRIGHT: [1.00, 0.91, 0.74],
    PEARL_WHITE: [1.00, 0.97, 0.92],
    LEAF_VELVET: [0.07, 0.05, 0.02],
    SNOW_WHITE: [1.00, 0.96, 0.90],
    TRAIL_PEACH: [1.00, 0.74, 0.52]
  };

  /* ---- scene builder --------------------------------------------------- */
  function Scene() {
    this.p = new FloatBuf(1 << 21);   // 11 floats per point
    this.m = new FloatBuf(1 << 20);   // 7 floats per mesh vertex
    this.points = 0;
    this.tris = 0;
  }

  /* one additive point: pos, colour, pixel size, reveal order, sprite type,
     twinkle phase, position along the light trail (-1 = not on the trail) */
  Scene.prototype.point = function (x, y, z, col, size, order, type, phase, trail) {
    var p = this.p;
    p.reserve(11);
    var d = p.d, n = p.n;
    d[n] = x; d[n + 1] = y; d[n + 2] = z;
    d[n + 3] = col[0]; d[n + 4] = col[1]; d[n + 5] = col[2];
    d[n + 6] = size;
    d[n + 7] = order;
    d[n + 8] = (phase === undefined || phase === null) ? uniform(0, 2 * Math.PI) : phase;
    d[n + 9] = (type === undefined) ? 0 : type;
    d[n + 10] = (trail === undefined) ? -1 : trail;
    p.n = n + 11;
    this.points++;
  };

  /* dark occlusion mesh vertex (colour + reveal order only) */
  Scene.prototype.vert = function (x, y, z, col, order) {
    var m = this.m;
    m.reserve(7);
    var d = m.d, n = m.n;
    d[n] = x; d[n + 1] = y; d[n + 2] = z;
    d[n + 3] = col[0]; d[n + 4] = col[1]; d[n + 5] = col[2];
    d[n + 6] = order;
    m.n = n + 7;
  };

  /* grid of points -> triangles, so the surface hides what is behind it */
  function Grid(n1, n2) {
    this.n1 = n1; this.n2 = n2;
    this.pos = new Float32Array(n1 * n2 * 3);
    this.col = new Float32Array(n1 * n2 * 3);
    this.ord = new Float32Array(n1 * n2);
  }
  Grid.prototype.set = function (i, j, x, y, z, col, o) {
    var k = i * this.n2 + j;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.col[k * 3] = col[0]; this.col[k * 3 + 1] = col[1]; this.col[k * 3 + 2] = col[2];
    this.ord[k] = o;
  };

  Scene.prototype.grid = function (g) {
    var n2 = g.n2;
    for (var i = 0; i < g.n1 - 1; i++) {
      for (var j = 0; j < n2 - 1; j++) {
        var a = i * n2 + j, b = (i + 1) * n2 + j, c = (i + 1) * n2 + j + 1, d = i * n2 + j + 1;
        this.vert(g.pos[a * 3], g.pos[a * 3 + 1], g.pos[a * 3 + 2], [g.col[a * 3], g.col[a * 3 + 1], g.col[a * 3 + 2]], g.ord[a]);
        this.vert(g.pos[b * 3], g.pos[b * 3 + 1], g.pos[b * 3 + 2], [g.col[b * 3], g.col[b * 3 + 1], g.col[b * 3 + 2]], g.ord[b]);
        this.vert(g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2], [g.col[c * 3], g.col[c * 3 + 1], g.col[c * 3 + 2]], g.ord[c]);
        this.vert(g.pos[a * 3], g.pos[a * 3 + 1], g.pos[a * 3 + 2], [g.col[a * 3], g.col[a * 3 + 1], g.col[a * 3 + 2]], g.ord[a]);
        this.vert(g.pos[c * 3], g.pos[c * 3 + 1], g.pos[c * 3 + 2], [g.col[c * 3], g.col[c * 3 + 1], g.col[c * 3 + 2]], g.ord[c]);
        this.vert(g.pos[d * 3], g.pos[d * 3 + 1], g.pos[d * 3 + 2], [g.col[d * 3], g.col[d * 3 + 1], g.col[d * 3 + 2]], g.ord[d]);
        this.tris += 2;
      }
    }
  };

  /* ==========================================================================
     1. Pleated wrapping paper: skirt cone, rear fan collar, two V-flaps
     ========================================================================== */
  function addWrap(S) {
    var yWaist = -2.12;

    /* --- lower pleated skirt ------------------------------------------- */
    var nt = 64, ns = 34;
    var g = new Grid(nt, ns);
    var hem = new Float32Array(nt);
    for (var i = 0; i < nt; i++) {
      var a = i / nt * 2 * Math.PI;
      hem[i] = -4.88 + 0.34 * Math.pow(Math.sin(a), 2) + 0.04 * Math.cos(a * 12);
    }
    var skirtPos = new Float32Array(nt * ns * 3);
    var skirtPleat = new Float32Array(nt * ns);
    for (i = 0; i < nt; i++) {
      var ang = i / nt * 2 * Math.PI;
      for (var j = 0; j < ns; j++) {
        var s = j / (ns - 1);
        var y = mix(hem[i], yWaist, s);
        var rb = mix(1.06, 0.34, Math.pow(s, 0.72));
        var pl = 0.055 * Math.sin(ang * 16) * (1 - 0.65 * s);
        var r = rb + pl;
        var x = r * Math.sin(ang), z = r * Math.cos(ang) * 0.78;
        var k = i * ns + j;
        skirtPos[k * 3] = x; skirtPos[k * 3 + 1] = y; skirtPos[k * 3 + 2] = z;
        skirtPleat[k] = 0.5 + 0.5 * Math.sin(ang * 16);
        var vc = mix3(scale3(C.WRAP_VELVET, 0.85), scale3(C.WRAP_VELVET, 1.45), s);
        g.set(i, j, x * 0.96, y, z * 0.96, vc, 0.02 + 0.24 * s);
      }
    }
    S.grid(g);
    for (i = 0; i < nt; i++) {
      for (j = 0; j < ns; j++) {
        var kk = i * ns + j;
        var sf = j / (ns - 1);
        var edgeBot = smoothstep(0.08, 0.0, sf);
        var c = mix3(C.WRAP_DARK, C.WRAP_MID, clip(0.28 + 0.55 * skirtPleat[kk] + 0.18 * (1 - sf), 0, 1));
        c = mix3(c, C.WRAP_RIM, edgeBot * 0.82);
        var sz = 2.6 + 1.8 * edgeBot + 0.8 * skirtPleat[kk];
        S.point(skirtPos[kk * 3], skirtPos[kk * 3 + 1], skirtPos[kk * 3 + 2], c, sz, 0.02 + 0.24 * sf, 0);
      }
    }
    /* bright hem edge */
    for (i = 0; i < 180; i++) {
      var ha = i / 180 * 2 * Math.PI;
      var hy = -4.88 + 0.34 * Math.pow(Math.sin(ha), 2) + 0.04 * Math.cos(ha * 12);
      var hr = 1.06 + 0.055 * Math.sin(ha * 16);
      S.point(hr * Math.sin(ha), hy, hr * Math.cos(ha) * 0.78, C.WRAP_RIM, 3.8, 0.03, 0);
    }

    /* --- rear fan collar ----------------------------------------------- */
    var nt2 = 58, ns2 = 30;
    var g2 = new Grid(nt2, ns2);
    var backPos = new Float32Array(nt2 * ns2 * 3);
    var backStripe = new Float32Array(nt2 * ns2);
    for (i = 0; i < nt2; i++) {
      var u = -1 + 2 * i / (nt2 - 1);
      var fan = u * 1.48;
      for (j = 0; j < ns2; j++) {
        var s2 = j / (ns2 - 1);
        var rb2 = mix(0.36, 2.68, Math.pow(s2, 0.86)) + 0.06 * Math.sin(u * 26) * s2;
        var yb = mix(yWaist, 0.92 - 0.18 * u * u, s2);
        var xb = rb2 * Math.sin(fan);
        var zb = -Math.abs(rb2 * Math.cos(fan) * 0.42) - 0.12 - 0.32 * s2;
        var kb = i * ns2 + j;
        backPos[kb * 3] = xb; backPos[kb * 3 + 1] = yb; backPos[kb * 3 + 2] = zb;
        backStripe[kb] = 0.5 + 0.5 * Math.sin(u * 36);
        g2.set(i, j, xb * 0.99, yb, zb - 0.06, scale3(C.WRAP_VELVET, 0.95), 0.14 + 0.16 * s2);
      }
    }
    S.grid(g2);
    for (i = 0; i < nt2; i++) {
      for (j = 0; j < ns2; j++) {
        var k2 = i * ns2 + j;
        var s2f = j / (ns2 - 1);
        var rimB = smoothstep(0.88, 1.0, s2f);
        var cb = mix3(scale3(C.WRAP_DARK, 0.9), C.WRAP_MID, 0.35 + 0.5 * backStripe[k2]);
        cb = mix3(cb, C.WRAP_RIM, rimB * 0.85);
        S.point(backPos[k2 * 3], backPos[k2 * 3 + 1], backPos[k2 * 3 + 2], cb,
          2.5 + 2.0 * rimB, 0.14 + 0.16 * s2f, 0);
      }
    }

    /* --- two overlapping front diagonal V-flaps ------------------------- */
    var sides = [[-1, 0.08], [1, 0.0]];
    for (var si = 0; si < 2; si++) {
      var side = sides[si][0], zBias = sides[si][1];
      var nu = 54, nsf = 34;
      var gf = new Grid(nu, nsf);
      var fp = new Float32Array(nu * nsf * 3);
      var fU = new Float32Array(nu * nsf), fS = new Float32Array(nu * nsf);
      for (i = 0; i < nu; i++) {
        var uf = i / (nu - 1);
        var topX = side * mix(2.74, -0.35, uf);
        var topY = mix(side < 0 ? 0.68 : 0.78, -0.82, Math.pow(uf, 1.15));
        var botX = side * mix(0.36, -0.18, uf);
        var botY = yWaist + 0.02;
        for (j = 0; j < nsf; j++) {
          var sf2 = j / (nsf - 1);
          var xf = mix(botX, topX, sf2);
          var yf = mix(botY, topY, sf2) + 0.05 * Math.sin(uf * 22) * sf2;
          var bowCurve = 0.52 + 0.55 * (1 - Math.pow(uf - 0.55, 2) * 1.8);
          var zf = bowCurve * mix(0.62, 0.96, sf2) + zBias - 0.55 * Math.pow(1 - uf, 1.8) * sf2;
          zf += 0.03 * Math.sin(uf * 30) * sf2;
          var kf = i * nsf + j;
          fp[kf * 3] = xf; fp[kf * 3 + 1] = yf; fp[kf * 3 + 2] = zf;
          fU[kf] = uf; fS[kf] = sf2;
          gf.set(i, j, xf * 0.985, yf, zf - 0.045, scale3(C.WRAP_VELVET, side < 0 ? 1.15 : 1.0), 0.18 + 0.14 * sf2);
        }
      }
      S.grid(gf);
      for (i = 0; i < nu; i++) {
        for (j = 0; j < nsf; j++) {
          var kf2 = i * nsf + j;
          var uF = fU[kf2], sF = fS[kf2];
          var pleatF = 0.5 + 0.5 * Math.sin(uF * 42);
          var rimTop = smoothstep(0.90, 1.0, sF);
          var rimInner = smoothstep(0.92, 1.0, uF);
          var rimOuter = smoothstep(0.06, 0.0, uF);
          var rimAll = clip(rimTop + rimInner * 0.9 + rimOuter * 0.85, 0, 1);
          var cf = mix3(C.WRAP_DARK, C.WRAP_MID, clip(0.25 + 0.58 * pleatF + 0.15 * sF, 0, 1));
          cf = mix3(cf, C.WRAP_RIM, rimAll * 0.92);
          S.point(fp[kf2 * 3], fp[kf2 * 3 + 1], fp[kf2 * 3 + 2], cf, 2.6 + 2.2 * rimAll + 0.7 * pleatF, 0.18 + 0.14 * sF, 0);
        }
      }
      /* crisp top and side edges of each flap */
      for (i = 0; i < nu; i++) {
        var e = (i * nsf + (nsf - 1)) * 3;
        S.point(fp[e], fp[e + 1], fp[e + 2], C.BURG_RIM, 4.1, 0.31, 0);
      }
      for (j = 0; j < nsf; j++) {
        var e1 = ((nu - 1) * nsf + j) * 3, e2 = (0 * nsf + j) * 3;
        S.point(fp[e1], fp[e1 + 1], fp[e1 + 2], C.WRAP_RIM, 3.6, 0.28, 0);
        S.point(fp[e2], fp[e2 + 1], fp[e2 + 2], C.WRAP_RIM, 3.8, 0.28, 0);
      }
    }
  }

  /* ==========================================================================
     2. Couture champagne-gold ribbon bow with swallowtail ends
     ========================================================================== */
  function addRibbon(S) {
    var yC = -2.12, zF = 0.58, ordBase = 0.29;

    /* band around the waist */
    var nt = 90, nv = 7;
    for (var i = 0; i < nt; i++) {
      var t = mix(-Math.PI * 0.65, Math.PI * 0.65, i / (nt - 1));
      for (var j = 0; j < nv; j++) {
        var yb = mix(-0.14, 0.14, j / (nv - 1));
        S.point(0.44 * Math.sin(t), yC + yb, 0.42 * Math.cos(t) + 0.16, C.GOLD_BRIGHT, 3.2, ordBase, 0);
      }
    }

    /* knot */
    var nu = 18, nvv = 14;
    for (i = 0; i < nu; i++) {
      var uk = mix(-1, 1, i / (nu - 1));
      for (j = 0; j < nvv; j++) {
        var vk = mix(-1, 1, j / (nvv - 1));
        S.point(0.21 * uk, yC + 0.16 * vk * (1 - 0.16 * uk * uk),
          zF + 0.18 * Math.cos(uk * 1.15) * Math.cos(vk * 0.75) + 0.05, C.PEARL_WHITE, 3.6, ordBase + 0.02, 0);
      }
    }
    /* two rhinestones in the middle of the knot */
    S.point(0, yC, zF + 0.28, C.GOLD_WARM, 22.0, ordBase + 0.03, 1);
    S.point(0, yC, zF + 0.30, C.PEARL_WHITE, 16.0, ordBase + 0.04, 2);

    /* bow loops */
    var loops = [[1.42, 0.56, 0.26, 0.36, 0.10, 0.02], [1.18, 0.28, 0.20, 0.26, -0.22, 0.04]];
    var sides = [-1, 1];
    for (var si = 0; si < 2; si++) {
      var side = sides[si];
      for (var li = 0; li < loops.length; li++) {
        var xr = loops[li][0], ya = loops[li][1], wd = loops[li][2],
          zb = loops[li][3], yt = loops[li][4], oo = loops[li][5];
        var uN = 72, vN = 11;
        for (i = 0; i < uN; i++) {
          var u = i / (uN - 1) * Math.PI;
          var su = Math.sin(u);
          for (j = 0; j < vN; j++) {
            var v = mix(-1, 1, j / (vN - 1));
            var lx = side * (0.14 + xr * Math.pow(su, 0.78));
            var ly = yC + ya * Math.sin(u * 2) * 0.58 + yt * su + v * wd * (0.45 + 0.75 * su);
            var lz = zF + zb * su + 0.12 * Math.cos(v * 1.4) * su + 0.05;
            var edge = smoothstep(0.68, 1.0, Math.abs(v));
            var col = mix3(C.GOLD_WARM, C.PEARL_WHITE, edge * 0.85);
            S.point(lx, ly, lz, col, 2.6 + 2.1 * edge, ordBase + oo, 0);
            if (j === 0 || j === vN - 1) S.point(lx, ly, lz, C.PEARL_WHITE, 4.0, ordBase + oo, 0);
          }
        }
      }
    }

    /* swallowtail ribbon ends */
    function tail(ctrl, wStart, wEnd, ordStart) {
      var ctr = catmullRom(ctrl, 34);
      var n = ctr.length;
      var across = 12;
      for (var a = 0; a < n; a++) {
        var t0 = ctr[Math.max(0, a - 1)], t1 = ctr[Math.min(n - 1, a + 1)];
        var tan = norm([t1[0] - t0[0], t1[1] - t0[1], t1[2] - t0[2]]);
        var sideV = norm(cross(tan, [0, 0, 1]));
        var uu = a / (n - 1);
        var width = mix(wStart, wEnd, Math.pow(uu, 0.7));
        for (var b = 0; b < across; b++) {
          var vv = mix(-1, 1, b / (across - 1));
          var back = -(1 - Math.abs(vv)) * 0.28 * smoothstep(0.84, 1.0, uu);
          var px = ctr[a][0] + sideV[0] * vv * width + tan[0] * back;
          var py = ctr[a][1] + sideV[1] * vv * width + tan[1] * back;
          var pz = ctr[a][2] + sideV[2] * vv * width + tan[2] * back;
          var edge = smoothstep(0.68, 1.0, Math.abs(vv));
          var endRim = smoothstep(0.92, 1.0, uu);
          var rim = clip(edge + endRim * 0.8, 0, 1);
          S.point(px, py, pz, mix3(C.GOLD_WARM, C.PEARL_WHITE, rim * 0.85),
            2.7 + 2.0 * rim, ordStart + 0.09 * uu, 0);
          if (b === 0 || b === across - 1) S.point(px, py, pz, C.PEARL_WHITE, 3.8, ordStart + 0.03, 0);
        }
      }
    }
    tail([[-0.10, yC - 0.08, zF + 0.14], [-0.68, yC - 0.62, zF + 0.34], [-1.32, yC - 1.48, zF + 0.36],
      [-1.42, yC - 2.15, zF + 0.22], [-1.08, yC - 2.42, zF + 0.10]], 0.13, 0.22, ordBase + 0.03);
    tail([[0.10, yC - 0.08, zF + 0.12], [0.65, yC - 0.58, zF + 0.30], [0.98, yC - 1.18, zF + 0.22],
      [0.72, yC - 1.72, zF + 0.06], [0.42, yC - 1.98, zF - 0.08]], 0.13, 0.21, ordBase + 0.04);
  }

  /* ==========================================================================
     3. Sculptural jewel-beaded roses and buds
     ========================================================================== */
  function addRose(S, center, direction, scale, isChampagne, petals, isBud, orderBase) {
    var B = rotationBasis(direction);
    var bx = B[0], by = B[1], bz = B[2];
    var cVel = isChampagne ? C.CHAMP_VELVET : C.BURG_VELVET;
    var cDark = isChampagne ? C.CHAMP_DARK : C.BURG_DARK;
    var cMid = isChampagne ? C.CHAMP_MID : C.BURG_MID;
    var cHi = isChampagne ? C.CHAMP_BRIGHT : C.BURG_BRIGHT;
    var cRim = isChampagne ? C.CHAMP_RIM : C.BURG_RIM;

    /* luminous core deep inside the bloom */
    if (!isBud) {
      var cs = 0.14 * scale;
      S.point(center[0] + by[0] * cs, center[1] + by[1] * cs, center[2] + by[2] * cs, cHi, 13 * scale, orderBase, 1);
    }

    for (var k = 0; k < petals; k++) {
      var q = k / Math.max(1, petals - 1);
      var reach, leanDeg, curlAmt, span, nsP, nuP;
      if (isBud) {
        reach = scale * (0.42 + 0.58 * q);
        leanDeg = 6 + 30 * Math.pow(q, 1.1);
        curlAmt = 0.22 * Math.pow(q, 1.3);
        span = 1.45 - 0.15 * q;
        nsP = 10; nuP = 12;
      } else {
        reach = scale * (0.28 + 0.78 * Math.pow(q, 0.92));
        leanDeg = 8 + 68 * Math.pow(q, 1.08);
        curlAmt = 0.58 * Math.pow(q, 1.15);
        span = 1.18 + 0.34 * q;
        nsP = q < 0.45 ? 12 : 14;
        nuP = q < 0.4 ? 14 : (q < 0.75 ? 18 : 22);
      }
      var lean = leanDeg * Math.PI / 180;
      var sinL = Math.sin(lean), cosL = Math.cos(lean);
      var ordP = orderBase + 0.14 * q;

      var gp = new Grid(nsP, nuP);
      var world = new Float32Array(nsP * nuP * 3);
      for (var i = 0; i < nsP; i++) {
        var s = mix(0.08, 1.0, i / (nsP - 1));
        var curl = curlAmt * smoothstep(0.56, 1.0, s);
        for (var j = 0; j < nuP; j++) {
          var u = mix(-1, 1, j / (nuP - 1));
          var tip = 0.13 * Math.exp(-Math.pow(u / 0.38, 2)) * smoothstep(0.62, 1.0, s);
          var edgeShape = 1 - 0.28 * Math.pow(Math.abs(u), 2.35) + tip;
          var ruffle = 0.032 * Math.sin(u * 4.2 + k * 1.9) * smoothstep(0.65, 1.0, s);
          var cupR = reach * (0.14 + 0.86 * s) * (edgeShape * sinL + 0.22 * curl + ruffle);
          var cupH = reach * (0.04 + (s * edgeShape) * cosL - 0.24 * curl * (0.7 + 0.3 * (1 - Math.abs(u))));
          var ang = GOLDEN_ANGLE * k + u * span * 0.58;
          var lx = cupR * Math.cos(ang), lz = cupR * Math.sin(ang);
          var wx = center[0] + lx * bx[0] + cupH * by[0] + lz * bz[0];
          var wy = center[1] + lx * bx[1] + cupH * by[1] + lz * bz[1];
          var wz = center[2] + lx * bx[2] + cupH * by[2] + lz * bz[2];
          var kk = (i * nuP + j) * 3;
          world[kk] = wx; world[kk + 1] = wy; world[kk + 2] = wz;

          /* dark velvet surface just under the petals, for depth */
          var velR = cupR * 0.96, velH = cupH - 0.035 * scale;
          var vx = center[0] + velR * Math.cos(ang) * bx[0] + velH * by[0] + velR * Math.sin(ang) * bz[0];
          var vy = center[1] + velR * Math.cos(ang) * bx[1] + velH * by[1] + velR * Math.sin(ang) * bz[1];
          var vz = center[2] + velR * Math.cos(ang) * bx[2] + velH * by[2] + velR * Math.sin(ang) * bz[2];
          gp.set(i, j, vx, vy, vz, mix3(scale3(cVel, 0.65), scale3(cVel, 1.55), s), ordP);

          /* beaded petal surface */
          var rimTop = smoothstep(0.82, 1.0, s);
          var rimSide = smoothstep(0.86, 1.0, Math.abs(u)) * smoothstep(0.28, 0.72, s);
          var rim = clip(rimTop + 0.85 * rimSide, 0, 1);
          var shade = clip(0.14 + 0.56 * s + 0.24 * q - 0.08 * u * u, 0, 1);
          var col = mix3(cDark, cMid, shade);
          col = mix3(col, cHi, smoothstep(0.55, 0.95, s) * 0.55);
          col = mix3(col, cRim, rim * 0.95);
          S.point(wx, wy, wz, col, (2.35 + 1.9 * rim) * (0.85 + 0.28 * scale), ordP + 0.02 * s, 0);
        }
      }
      S.grid(gp);

      /* bright beaded rim along the petal edge */
      var rimSz = (3.4 + 1.0 * q) * (0.85 + 0.2 * scale);
      var last = (nsP - 1) * nuP;
      for (j = 0; j < nuP; j++) {
        var e = (last + j) * 3;
        S.point(world[e], world[e + 1], world[e + 2], cRim, rimSz, ordP + 0.025, 0);
        if (j < nuP - 1) {
          var e2 = (last + j + 1) * 3;
          S.point((world[e] + world[e2]) * 0.5, (world[e + 1] + world[e2 + 1]) * 0.5,
            (world[e + 2] + world[e2 + 2]) * 0.5, cRim, rimSz, ordP + 0.025, 0);
        }
      }
      for (i = 2; i < nsP; i++) {
        var el = (i * nuP) * 3, er = (i * nuP + nuP - 1) * 3;
        S.point(world[el], world[el + 1], world[el + 2], cRim, rimSz, ordP + 0.025, 0);
        S.point(world[er], world[er + 1], world[er + 2], cRim, rimSz, ordP + 0.025, 0);
      }

      /* starburst rhinestones on the outer petals */
      if (!isBud && k >= petals - 7 && k % 2 === 0) {
        var gidx = (last + Math.floor(nuP / 2)) * 3;
        S.point(world[gidx], world[gidx + 1], world[gidx + 2], cRim, 14 * scale, ordP + 0.04, 2);
      }
    }
  }

  function addStem(S, p0, p2, order) {
    var mid = [0.5 * (p0[0] + p2[0]) + uniform(-0.18, 0.18),
      0.5 * (p0[1] + p2[1]) + 0.1,
      0.5 * (p0[2] + p2[2]) - 0.10];
    var n = 32;
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), it = 1 - t;
      S.point(it * it * p0[0] + 2 * it * t * mid[0] + t * t * p2[0],
        it * it * p0[1] + 2 * it * t * mid[1] + t * t * p2[1],
        it * it * p0[2] + 2 * it * t * mid[2] + t * t * p2[2],
        scale3(C.GOLD_DEEP, 1.15), 2.5, order, 0);
    }
  }

  /* ==========================================================================
     4. Filigree gold leaves and baby's breath sprigs
     ========================================================================== */
  /* A delicate gold filigree leaf: bright outline, midrib and curved side
     veins. No solid backing, so the bouquet shows through the openwork. */
  function addLeaf(S, base, direction, length, width, order) {
    var B = rotationBasis(direction);
    var bx = B[0], by = B[1], bz = B[2];

    function profile(s) { return Math.pow(Math.sin(s * Math.PI), 0.78) * (1 - 0.18 * s); }
    function at(s, u, out) {
      var lx = u * width * profile(s);
      var ly = s * length;
      var lz = -0.16 * length * Math.pow(s, 1.8) + 0.06 * width * (1 - Math.abs(u));
      out[0] = base[0] + lx * bx[0] + ly * by[0] + lz * bz[0];
      out[1] = base[1] + lx * bx[1] + ly * by[1] + lz * bz[1];
      out[2] = base[2] + lx * bx[2] + ly * by[2] + lz * bz[2];
      return out;
    }

    var p = [0, 0, 0], n = 26;
    /* both edges, brightest along the outer rim */
    for (var i = 0; i <= n; i++) {
      var s = i / n;
      var taper = 0.35 + 0.65 * Math.sin(s * Math.PI);
      at(s, -1, p);
      S.point(p[0], p[1], p[2], C.GOLD_BRIGHT, 2.2 + 1.1 * taper, order + 0.03, 0);
      at(s, 1, p);
      S.point(p[0], p[1], p[2], C.GOLD_BRIGHT, 2.2 + 1.1 * taper, order + 0.03, 0);
    }
    /* midrib */
    for (i = 0; i <= n; i++) {
      at(i / n, 0, p);
      S.point(p[0], p[1], p[2], C.GOLD_WARM, 2.6, order + 0.02, 0);
    }
    /* curved side veins, thinning towards the tip */
    var stations = [0.16, 0.34, 0.52, 0.70, 0.86];
    for (var k = 0; k < stations.length; k++) {
      for (var side = -1; side <= 1; side += 2) {
        var s0 = stations[k];
        var reach = (1.0 - Math.abs(s0 - 0.45) * 0.55);
        for (var v = 1; v <= 7; v++) {
          var f = v / 7;
          var sv = s0 + f * 0.09 * reach;
          var uv = side * f * 0.92 * reach;
          at(sv, uv, p);
          var col = mix3(C.GOLD_DEEP, C.GOLD_BRIGHT, 0.35 + 0.6 * f);
          S.point(p[0], p[1], p[2], col, 1.9 + 0.8 * f, order + 0.02, 0);
        }
      }
    }
    /* a bead where the leaf meets the stem */
    at(0, 0, p);
    S.point(p[0], p[1], p[2], C.GOLD_BRIGHT, 4.0, order + 0.03, 0);
  }

  function addSprig(S, base, direction, height, spread, order) {
    var B = rotationBasis(direction);
    var bx = B[0], by = B[1], bz = B[2];

    function cluster(tip, ordT) {
      var nBuds = randInt(4, 7);
      for (var b = 0; b < nBuds; b++) {
        var ox = normal(0, 0.068), oy = normal(0, 0.068), oz = normal(0, 0.068);
        var px = tip[0] + ox, py = tip[1] + oy, pz = tip[2] + oz;
        for (var r = 0; r < 5; r++) {
          var a = r / 5 * 2 * Math.PI;
          var cx = 0.032 * Math.cos(a), cy = 0.032 * Math.sin(a);
          S.point(px + cx * bx[0] + cy * by[0], py + cx * bx[1] + cy * by[1], pz + cx * bx[2] + cy * by[2],
            C.PEARL_WHITE, 2.7, ordT, 0);
        }
        S.point(px, py, pz, C.GOLD_BRIGHT, 3.8, ordT, 0);
      }
      if (rnd() < 0.35) S.point(tip[0], tip[1], tip[2], C.PEARL_WHITE, 10.5, ordT + 0.02, 2);
    }

    var nBranches = 6;
    for (var i = 0; i < nBranches; i++) {
      var t0 = 0.25 + 0.65 * (i / (nBranches - 1));
      var phi = i * 2.15 + uniform(-0.35, 0.35);
      var sLocal = [0, height * t0 * 0.65, 0];
      var eLocal = [spread * (0.45 + 0.55 * (i % 2)) * Math.cos(phi),
        height * (0.55 + 0.50 * (i / (nBranches - 1))),
        spread * 0.45 * Math.sin(phi)];
      var sW = [base[0] + sLocal[1] * by[0], base[1] + sLocal[1] * by[1], base[2] + sLocal[1] * by[2]];
      var eW = [base[0] + eLocal[0] * bx[0] + eLocal[1] * by[0] + eLocal[2] * bz[0],
        base[1] + eLocal[0] * bx[1] + eLocal[1] * by[1] + eLocal[2] * bz[1],
        base[2] + eLocal[0] * bx[2] + eLocal[1] * by[2] + eLocal[2] * bz[2]];
      var twig = scale3(C.GOLD_WARM, 0.82);
      for (var t = 0; t < 16; t++) {
        var tt = t / 15;
        S.point(mix(sW[0], eW[0], tt), mix(sW[1], eW[1], tt), mix(sW[2], eW[2], tt), twig, 2.0, order, 0);
      }
      cluster(eW, order + 0.03);
    }
    var topW = [base[0] + height * by[0], base[1] + height * by[1], base[2] + height * by[2]];
    var stemCol = scale3(C.GOLD_WARM, 0.85);
    for (var k = 0; k < 20; k++) {
      var tk = k / 19;
      S.point(mix(base[0], topW[0], tk), mix(base[1], topW[1], tk), mix(base[2], topW[2], tk), stemCol, 2.1, order, 0);
    }
    cluster(topW, order + 0.04);
  }

  /* ==========================================================================
     5. Six-pointed crystalline snowflakes
     ========================================================================== */
  function addSnowflake(S, center, radius, order, tiltZ, tiltY) {
    var cz = Math.cos(tiltZ), sz2 = Math.sin(tiltZ);
    var cy = Math.cos(tiltY), sy2 = Math.sin(tiltY);
    /* rot = Rz(tiltZ) * Ry(tiltY) */
    var R = [
      [cz * cy, -sz2, cz * sy2],
      [sz2 * cy, cz, sz2 * sy2],
      [-sy2, 0, cy]
    ];
    function put(x, y, size) {
      var wx = R[0][0] * x + R[0][1] * y + center[0];
      var wy = R[1][0] * x + R[1][1] * y + center[1];
      var wz = R[2][0] * x + R[2][1] * y + center[2];
      S.point(wx, wy, wz, C.SNOW_WHITE, size, order, 3);
    }
    for (var k = 0; k < 6; k++) {
      var ang = k * Math.PI / 3;
      var dx = Math.cos(ang), dy = Math.sin(ang);
      for (var r = 0; r < 15; r++) {
        var rr = radius * r / 14;
        put(rr * dx, rr * dy, mix(3.4, 2.4, r / 14));
      }
      var barbs = [[0.30, 0.18], [0.56, 0.34], [0.79, 0.22]];
      for (var bi = 0; bi < 3; bi++) {
        var frac = barbs[bi][0], blen = barbs[bi][1];
        var bxp = radius * frac * dx, byp = radius * frac * dy;
        for (var sg = -1; sg <= 1; sg += 2) {
          var bAng = ang + sg * 0.92;
          for (var br = 0; br < 7; br++) {
            var bl = radius * blen * br / 6;
            put(bxp + bl * Math.cos(bAng), byp + bl * Math.sin(bAng), 2.55);
          }
        }
      }
      var nextAng = (k + 1) * Math.PI / 3;
      var hr = radius * 0.24;
      var pax = hr * dx, pay = hr * dy;
      var pbx = hr * Math.cos(nextAng), pby = hr * Math.sin(nextAng);
      for (var h = 0; h < 6; h++) {
        var ht = h / 5;
        put(mix(pax, pbx, ht), mix(pay, pby, ht), 2.2);
      }
    }
    /* brilliant centre */
    S.point(center[0], center[1], center[2], C.GOLD_BRIGHT, 30 * radius, order, 1);
    S.point(center[0], center[1], center[2], C.PEARL_WHITE, 28 * radius, order + 0.01, 2);
  }

  /* ==========================================================================
     6. Spiral light trail that curls up into a heart
     ========================================================================== */
  function addTrail(S) {
    var ctrl = [
      [-0.55, -5.22, 0.55], [0.35, -4.80, 0.96], [1.32, -4.28, 0.76], [1.85, -3.65, 0.10],
      [1.15, -3.02, -0.95], [-0.78, -3.28, -1.08], [-2.02, -3.22, -0.25], [-2.62, -2.42, 0.65],
      [-1.92, -1.55, 1.26], [-0.18, -0.82, 1.50], [1.52, -0.68, 1.22], [2.68, -0.45, 0.62],
      [3.08, 0.62, -0.02], [2.55, 1.96, -0.62], [2.95, 3.18, -0.32], [2.38, 4.46, -0.05],
      [1.18, 4.86, 0.14], [0.12, 4.22, -0.18], [-0.95, 4.48, 0.12], [-2.18, 3.96, 0.26],
      [-2.92, 2.88, 0.02], [-2.58, 1.95, -0.35]
    ];
    var curve = catmullRom(ctrl, 48);
    var n = curve.length;
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var ord = 0.60 + 0.34 * t;
      S.point(curve[i][0], curve[i][1], curve[i][2], C.TRAIL_PEACH, 3.4, ord, 0, null, t);
      if (i % 4 === 0) S.point(curve[i][0], curve[i][1], curve[i][2], C.GOLD_WARM, 15.0, ord, 1, null, t);
      if (i % 18 === 0) S.point(curve[i][0], curve[i][1], curve[i][2], C.PEARL_WHITE, 5.6, ord, 0, null, t);
      if (i % 32 === 6) S.point(curve[i][0], curve[i][1], curve[i][2], C.PEARL_WHITE, 21.5, ord + 0.01, 2, null, t);
    }
    /* sparkling dust drifting along the trail */
    for (var d = 0; d < 520; d++) {
      var idx = randInt(0, n);
      var c = curve[idx];
      S.point(c[0] + normal(0, 0.15), c[1] + normal(0, 0.15), c[2] + normal(0, 0.15),
        mix3(C.TRAIL_PEACH, C.PEARL_WHITE, rnd()), uniform(1.7, 3.8),
        0.60 + 0.34 * (idx / (n - 1)), 0, null, idx / (n - 1));
    }

    /* small arc of light closing the heart */
    var arcCtrl = [[0.12, 4.22, -0.18], [-0.38, 3.52, -0.35], [-1.08, 3.92, 0.18],
      [-1.85, 4.28, 0.22], [-2.75, 3.60, 0.10]];
    var arc = catmullRom(arcCtrl, 30);
    for (i = 0; i < arc.length; i++) {
      var ta = mix(0.75, 1.0, i / (arc.length - 1));
      S.point(arc[i][0], arc[i][1], arc[i][2], C.GOLD_WARM, 2.8, 0.78 + 0.14 * (i / (arc.length - 1)), 0, null, ta);
      if (i % 16 === 0) S.point(arc[i][0], arc[i][1], arc[i][2], C.PEARL_WHITE, 15.0, 0.85, 2, null, ta);
    }

    /* crystalline snowflakes floating around the bouquet */
    var snow = [
      [1.55, 4.78, 0.18, 0.58, 0.88, 0.12, -0.12], [-1.82, 4.06, 0.28, 0.50, 0.90, -0.15, 0.14],
      [1.78, 0.96, 0.88, 0.42, 0.78, 0.25, -0.18], [2.52, -0.52, 0.76, 0.44, 0.74, -0.10, -0.22],
      [0.20, -0.82, 1.48, 0.38, 0.72, 0.18, 0.04], [-1.68, -1.66, 1.12, 0.26, 0.70, -0.22, 0.18],
      [-1.78, -3.28, 0.65, 0.30, 0.68, 0.14, 0.20], [1.08, -4.18, 0.80, 0.29, 0.64, -0.12, -0.15]
    ];
    for (i = 0; i < snow.length; i++) {
      var q = snow[i];
      addSnowflake(S, [q[0], q[1], q[2]], q[3], q[4], q[5], q[6]);
    }

    /* ambient starbursts */
    var stars = [
      [-2.55, 2.72, 0.30, 20.0], [-2.82, 1.75, 0.25, 18.0], [-1.42, 4.48, 0.10, 19.0],
      [2.85, 2.22, -0.20, 18.0], [-2.52, -0.88, 0.65, 21.0], [1.98, -1.78, 0.55, 20.0],
      [-0.88, -1.95, 1.25, 17.0], [2.28, -2.55, 0.35, 18.0], [0.00, 5.35, 0.20, 22.0],
      [-3.20, 0.40, 0.40, 19.0]
    ];
    for (i = 0; i < stars.length; i++) {
      S.point(stars[i][0], stars[i][1], stars[i][2], C.PEARL_WHITE, stars[i][3], uniform(0.68, 0.96), 2);
    }

    /* faint dust field in the air */
    for (i = 0; i < 340; i++) {
      S.point(uniform(-3.6, 3.6), uniform(-5.6, 5.6), uniform(-2.0, 2.0), C.GOLD_BRIGHT,
        uniform(1.6, 3.8), uniform(0.20, 0.98), 0);
    }
  }

  /* ==========================================================================
     Assemble the whole bouquet
     ========================================================================== */
  function build() {
    var S = new Scene();
    addWrap(S);
    addRibbon(S);

    var roses = [
      [[0.00, 0.18, 0.82], [0.00, 0.44, 0.90], 1.18, true, 28, false, 0.34],
      [[-1.48, 0.94, 0.32], [-0.40, 0.48, 0.78], 1.05, false, 26, false, 0.38],
      [[0.82, 1.38, 0.26], [0.24, 0.50, 0.83], 1.06, false, 26, false, 0.40],
      [[-0.78, 2.26, -0.06], [-0.22, 0.58, 0.78], 1.04, true, 26, false, 0.42],
      [[0.58, 2.86, -0.34], [0.14, 0.62, 0.77], 0.96, false, 24, false, 0.45],
      [[1.68, 2.14, -0.10], [0.56, 0.46, 0.69], 0.84, true, 22, false, 0.46],
      [[1.40, 0.36, 0.64], [0.46, 0.42, 0.78], 0.70, false, 20, false, 0.44],
      [[-0.62, 3.56, -0.28], [-0.18, 0.88, 0.44], 0.46, false, 14, true, 0.50],
      [[-2.08, 2.66, 0.04], [-0.68, 0.66, 0.32], 0.38, false, 13, true, 0.51],
      [[2.34, 1.56, 0.08], [0.76, 0.56, 0.32], 0.38, false, 13, true, 0.52]
    ];
    for (var i = 0; i < roses.length; i++) {
      var r = roses[i];
      addRose(S, r[0], r[1], r[2], r[3], r[4], r[5], r[6]);
      addStem(S, [r[0][0] * 0.18, -1.65, r[0][2] * 0.15 - 0.1], r[0], 0.33);
    }

    var leaves = [
      [[-1.95, 1.10, 0.22], [-0.96, 0.26, 0.10], 1.12, 0.34],
      [[-2.05, 1.52, 0.06], [-0.88, 0.46, 0.02], 0.74, 0.24],
      [[1.98, 0.96, 0.26], [0.96, 0.20, 0.12], 1.04, 0.32],
      [[1.16, 3.06, -0.35], [0.38, 0.92, -0.08], 0.92, 0.26],
      [[1.24, 2.98, -0.36], [0.86, 0.50, -0.05], 0.68, 0.20],
      [[1.06, 3.00, -0.32], [-0.28, 0.95, -0.04], 0.60, 0.18],
      [[0.80, 0.06, 0.70], [0.78, -0.35, 0.48], 0.56, 0.18]
    ];
    for (i = 0; i < leaves.length; i++) {
      addLeaf(S, leaves[i][0], leaves[i][1], leaves[i][2], leaves[i][3], 0.52);
    }

    var sprigs = [
      [[0.00, 0.90, 0.42], [-0.18, 0.94, 0.26], 1.35, 0.55],
      [[0.22, 0.86, 0.34], [0.24, 0.94, 0.22], 1.48, 0.52],
      [[-0.55, 1.25, 0.25], [-0.42, 0.88, 0.20], 1.15, 0.45],
      [[-1.42, 1.45, 0.28], [-0.65, 0.72, 0.24], 1.12, 0.44],
      [[-1.15, 2.10, -0.05], [-0.52, 0.84, 0.12], 1.02, 0.42],
      [[-0.12, 2.42, -0.22], [0.05, 0.98, 0.05], 1.38, 0.46],
      [[0.98, 2.05, -0.08], [0.46, 0.88, 0.12], 1.08, 0.42],
      [[1.56, 1.50, 0.24], [0.68, 0.70, 0.22], 1.05, 0.40],
      [[1.85, 2.22, -0.08], [0.78, 0.60, 0.15], 0.95, 0.36],
      [[-0.82, 0.02, 0.65], [-0.68, 0.55, 0.46], 0.78, 0.34],
      [[0.72, -0.02, 0.68], [0.68, 0.52, 0.48], 0.76, 0.34],
      [[-1.82, 1.95, 0.14], [-0.82, 0.55, 0.12], 0.88, 0.35],
      [[0.38, 3.12, -0.35], [-0.18, 0.96, 0.06], 0.95, 0.34],
      [[1.18, 2.95, -0.28], [0.58, 0.80, 0.06], 0.90, 0.34]
    ];
    for (i = 0; i < sprigs.length; i++) {
      addSprig(S, sprigs[i][0], sprigs[i][1], sprigs[i][2], sprigs[i][3], 0.56);
    }

    addTrail(S);

    return {
      particles: S.p.out(),
      mesh: S.m.out(),
      pointCount: S.points,
      triCount: S.tris
    };
  }

  global.buildBouquetScene = build;
})(window);
