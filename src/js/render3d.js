/*!
 * Cube3D — canvas cube renderer with an animation player.
 *
 * Drawn with a small software 3D pipeline rather than CSS transforms: face
 * depth sorting is then exact, so every sticker lands where it belongs in every
 * browser. Geometry: x right, y up, z toward the viewer; a cubie is one unit and
 * the whole cube spans -1.5..1.5.
 */
(function (global) {
  'use strict';

  var E = global.CubeEngine;

  var BODY = {
    W: '#c9d1da', Y: '#c9a900', G: '#0d7a3f', B: '#14509f',
    R: '#a52a2a', O: '#b8560f'
  };
  var STICKER = {
    W: '#f4f7fa', Y: '#ffd60a', G: '#20b862', B: '#1f6ff0',
    R: '#e63c3c', O: '#ff7a1a'
  };
  var PLASTIC = '#0b1119';
  var PLASTIC_EDGE = 'rgba(0,0,0,0.55)';

  var BODY_HALF = 0.458;
  var STICK_HALF = 0.402;
  var STICK_PLANE = 0.459;

  var AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  function rotAxis(axis, a) {
    var c = Math.cos(a), s = Math.sin(a);
    if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }

  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  // Camera distance in cube units; larger is flatter.
  var CAMERA = 12;
  var LIGHT = (function () {
    var v = [-0.42, 0.78, 0.46];
    var l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  })();

  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.round(((n >> 16) & 255) * k));
    var g = Math.min(255, Math.round(((n >> 8) & 255) * k));
    var b = Math.min(255, Math.round((n & 255) * k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function Cube3D(container, opts) {
    opts = opts || {};
    this.container = container;
    this.rotX = opts.rotX === undefined ? -24 : opts.rotX;
    this.rotY = opts.rotY === undefined ? -38 : opts.rotY;
    this.interactive = opts.interactive !== false;
    this.cube = new E.Cube();
    this.turn = null;
    this.bg = opts.bg === false ? null : 'rgba(10,15,22,0.0)';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cube-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Three dimensional cube state');

    this.scene = document.createElement('div');
    this.scene.className = 'scene';
    this.scene.appendChild(this.canvas);
    container.appendChild(this.scene);

    this.ctx = this.canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = window.devicePixelRatio || 1;

    var self = this;
    this._resize = function () { self.resize(); };
    if (global.ResizeObserver) {
      this._ro = new ResizeObserver(this._resize);
      this._ro.observe(container);
    }
    global.addEventListener('resize', this._resize);

    this.resize();
    if (this.interactive) this.enableDrag();
  }

  Cube3D.prototype.resize = function () {
    // Measure the content box (not the border box): the canvas lives inside it,
    // and sizing it from the border box makes the container grow by its border
    // on every ResizeObserver pass, which reads as the cube zooming on its own.
    var cs = global.getComputedStyle(this.container);
    var w = Math.max(40, Math.round(
      (this.container.clientWidth || 300) -
      (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)));
    var h = Math.max(40, Math.round(
      (this.container.clientHeight || 300) -
      (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0)));
    var dpr = window.devicePixelRatio || 1;
    var bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (this.w === w && this.h === h && this.dpr === dpr &&
        this.canvas.width === bw && this.canvas.height === bh) return;
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    this.canvas.width = bw;
    this.canvas.height = bh;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.render();
  };

  /** Push the current cube state to the canvas. */
  Cube3D.prototype.sync = function () {
    this.turn = null;
    this.render();
  };

  /** Draw one frame of a layer turn. */
  Cube3D.prototype.syncTurning = function (axis, layers, angle) {
    this.turn = { axis: axis, layers: layers, angle: angle };
    this.render();
  };

  Cube3D.prototype.applyView = function () {
    this.render();
  };

  Cube3D.prototype.enableDrag = function () {
    var self = this;
    var dragging = false, lx = 0, ly = 0;
    this.scene.addEventListener('pointerdown', function (e) {
      dragging = true; lx = e.clientX; ly = e.clientY;
      self.scene.setPointerCapture(e.pointerId);
    });
    this.scene.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      self.rotY += (e.clientX - lx) * 0.55;
      self.rotX -= (e.clientY - ly) * 0.55;
      self.rotX = Math.max(-84, Math.min(84, self.rotX));
      lx = e.clientX; ly = e.clientY;
      self.render();
    });
    this.scene.addEventListener('pointerup', function () { dragging = false; });
    this.scene.addEventListener('pointercancel', function () { dragging = false; });
  };

  Cube3D.prototype.dispose = function () {
    if (this._ro) this._ro.disconnect();
    global.removeEventListener('resize', this._resize);
    if (this.scene.parentNode) this.scene.parentNode.removeChild(this.scene);
  };

  // ---------------------------------------------------------------------------
  // Projection
  // ---------------------------------------------------------------------------

  Cube3D.prototype.viewMatrix = function () {
    var yaw = this.rotY * Math.PI / 180;
    var pitch = -this.rotX * Math.PI / 180;
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    // R = Rx(pitch) * Ry(yaw): yaw first, then tilt.
    return [
      [cy, 0, sy],
      [sp * sy, cp, -sp * cy],
      [-cp * sy, sp, cp * cy]
    ];
  };

  /** Build the quad list for the current state and draw it. */
  Cube3D.prototype.render = function () {
    var ctx = this.ctx;
    if (!ctx) return;
    var W = this.w, H = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (this.bg) {
      ctx.fillStyle = this.bg;
      ctx.fillRect(0, 0, W, H);
    }

    var R = this.viewMatrix();
    var turnR = null;
    if (this.turn && this.turn.angle) turnR = rotAxis(this.turn.axis, this.turn.angle);

    var focal = Math.min(W, H) * 2.9;
    var cx = W / 2, cy = H / 2;
    var quads = [];

    function project(p) {
      var x = R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2];
      var y = R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2];
      var z = R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2];
      var zc = CAMERA - z;
      if (zc < 0.4) return null;
      var k = focal / zc;
      return [cx + x * k, cy - y * k, zc];
    }

    // Camera-space normal is just the rotated normal (camera looks down -z).
    function toCam(v) {
      return [
        R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
        R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
        R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]
      ];
    }

    for (var i = 0; i < this.cube.cubies.length; i++) {
      var cubie = this.cube.cubies[i];
      var pos = cubie.pos;
      var m = cubie.m;
      var moving = this.turn && this.turn.layers.indexOf(pos[this.turn.axis]) !== -1;
      if (moving) {
        pos = E.mvec(turnR, pos);
        m = E.mmul(turnR, m);
      }

      // Plastic body: six faces, always visible from outside.
      for (var a = 0; a < 3; a++) {
        for (var sgn = -1; sgn <= 1; sgn += 2) {
          var ln = [0, 0, 0];
          ln[a] = sgn;
          var wn = E.mvec(m, ln);
          var camN = toCam(wn);
          if (camN[2] <= 0.001) continue; // back face
          var centre = add(pos, scale(wn, BODY_HALF));
          var t1 = E.mvec(m, AXES[(a + 1) % 3]);
          var t2 = E.mvec(m, AXES[(a + 2) % 3]);
          var pts = faceQuad(centre, t1, t2, BODY_HALF, project);
          if (!pts) continue;
          var light = Math.max(0, dot(wn, LIGHT));
          quads.push({
            z: toCam(centre)[2],
            pts: pts,
            fill: shade(PLASTIC, 0.7 + 0.55 * light),
            stroke: PLASTIC_EDGE
          });
        }
      }

      // Stickers.
      for (var f = 0; f < cubie.faces.length; f++) {
        var face = cubie.faces[f];
        var n = face.n;
        var axis = n[0] !== 0 ? 0 : n[1] !== 0 ? 1 : 2;
        var wsn = E.mvec(m, n);
        var camS = toCam(wsn);
        if (camS[2] <= 0.001) continue;
        var sc = add(pos, scale(wsn, STICK_PLANE));
        var s1 = E.mvec(m, AXES[(axis + 1) % 3]);
        var s2 = E.mvec(m, AXES[(axis + 2) % 3]);
        var sq = faceQuad(sc, s1, s2, STICK_HALF, project);
        if (!sq) continue;
        var lit = 0.78 + 0.34 * Math.max(0, dot(wsn, LIGHT));
        quads.push({
          // Biased toward the viewer so a sticker always beats the plastic
          // face it is painted on.
          z: toCam(sc)[2] + 0.02,
          pts: sq,
          fill: shade(STICKER[face.c] || '#333', lit),
          stroke: 'rgba(0,0,0,0.34)',
          round: 0.16
        });
      }
    }

    // Painter's algorithm: far faces first.
    quads.sort(function (a, b) { return a.z - b.z; });

    for (var q = 0; q < quads.length; q++) {
      var quad = quads[q];
      ctx.beginPath();
      var p0 = quad.pts[0];
      ctx.moveTo(p0[0], p0[1]);
      for (var v = 1; v < 4; v++) ctx.lineTo(quad.pts[v][0], quad.pts[v][1]);
      ctx.closePath();
      ctx.fillStyle = quad.fill;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = quad.stroke;
      ctx.stroke();
    }
  };

  /** Four projected corners of a square face. */
  function faceQuad(centre, t1, t2, half, project) {
    var a = project(add(add(centre, scale(t1, half)), scale(t2, half)));
    var b = project(add(add(centre, scale(t1, half)), scale(t2, -half)));
    var c = project(add(add(centre, scale(t1, -half)), scale(t2, -half)));
    var d = project(add(add(centre, scale(t1, -half)), scale(t2, half)));
    if (!a || !b || !c || !d) return null;
    return [a, b, c, d];
  }

  // ---------------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------------

  function Player(container, opts) {
    opts = opts || {};
    this.view = new Cube3D(container, opts);
    this.cube = this.view.cube;
    this.moves = [];
    this.index = 0;
    this.startCube = null;
    this.speed = opts.speed || 1;
    this.baseDuration = opts.duration || 300;
    this.playing = false;
    this.onChange = null;
    this._raf = null;
    this._timer = null;
  }

  /** Load an algorithm. The cube starts from the case that the algorithm solves. */
  Player.prototype.load = function (alg, startMode, opts) {
    opts = opts || {};
    var normalized = opts.normalize === false
      ? E.parseAlg(alg).join(' ')
      : E.normalizeAlg(alg);
    this.moves = E.parseAlg(normalized);
    this.index = 0;
    this.stop();

    var start = new E.Cube();
    if (startMode !== 'solved') start.applyAlg(E.invertAlg(normalized));
    this.startCube = start;
    this.cube = start.clone();
    this.view.cube = this.cube;
    this.view.sync();
    this.emit();
    return this;
  };

  Player.prototype.emit = function () {
    if (this.onChange) this.onChange(this);
  };

  Player.prototype.current = function () { return this.moves[this.index] || null; };

  Player.prototype.applyOne = function (token) {
    this.cube.applyMove(token);
    this.view.sync();
  };

  Player.prototype.animateNext = function (done) {
    var self = this;
    var token = this.moves[this.index];
    if (!token) { done && done(); return; }
    var mv = E.parseMove(token);
    if (!mv) { this.index++; done && done(); return; }

    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.applyOne(token);
      this.index++;
      this.emit();
      done && done();
      return;
    }

    var total = Math.max(90, this.baseDuration / this.speed);
    var angle = mv.q * Math.PI / 2;
    var start = performance.now();

    function frame(now) {
      var t = Math.min(1, (now - start) / total);
      var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      self.view.syncTurning(mv.axis, mv.layers, angle * eased);
      if (t < 1) {
        self._raf = requestAnimationFrame(frame);
      } else {
        self.cube.applyMove(token);
        self.view.sync();
        self.index++;
        self.emit();
        done && done();
      }
    }
    this._raf = requestAnimationFrame(frame);
  };

  Player.prototype.play = function () {
    var self = this;
    if (this.playing) return;
    if (this.index >= this.moves.length) this.seek(0);
    this.playing = true;
    this.emit();
    var tick = function () {
      if (!self.playing) return;
      if (self.index >= self.moves.length) {
        self.playing = false;
        self.emit();
        return;
      }
      self.animateNext(function () {
        if (!self.playing) return;
        self._timer = setTimeout(tick, 70);
      });
    };
    tick();
  };

  Player.prototype.pause = function () {
    this.playing = false;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    this.emit();
  };

  Player.prototype.toggle = function () {
    if (this.playing) this.pause();
    else this.play();
  };

  Player.prototype.next = function () {
    if (this.index >= this.moves.length || this.playing) return;
    var self = this;
    this.animateNext(function () { self.emit(); });
  };

  Player.prototype.stop = function () {
    this.playing = false;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
  };

  Player.prototype.seek = function (i) {
    this.stop();
    this.index = 0;
    this.cube = this.startCube.clone();
    this.view.cube = this.cube;
    for (var k = 0; k < i && k < this.moves.length; k++) this.cube.applyMove(this.moves[k]);
    this.index = Math.max(0, Math.min(i, this.moves.length));
    this.view.sync();
    this.emit();
  };

  Player.prototype.reset = function () {
    this.seek(0);
  };

  Player.prototype.setSpeed = function (s) {
    this.speed = s;
  };

  global.Cube3D = Cube3D;
  global.Player = Player;
})(typeof globalThis !== 'undefined' ? globalThis : this);
