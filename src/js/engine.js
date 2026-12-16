/*!
 * CubeEngine — 3x3x3 Rubik's cube model, move parser, scramble + analysis helpers.
 * Works both in the browser (global CubeEngine) and in Node (module.exports).
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Colour scheme (Western / "BOY"): yellow up, green front, red right.
  // ---------------------------------------------------------------------------
  var COLORS = { U: 'Y', R: 'R', F: 'G', D: 'W', L: 'O', B: 'B' };
  var COLOR_NAME = {
    W: 'White', R: 'Red', G: 'Green', Y: 'Yellow', O: 'Orange', B: 'Blue'
  };

  // Face normals
  var NORMAL = {
    U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
    D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1]
  };

  // Unfolded-net axes for each face: "right" and "down" in net space.
  var NET_AXES = {
    U: { right: [1, 0, 0], down: [0, 0, 1] },
    R: { right: [0, 0, -1], down: [0, -1, 0] },
    F: { right: [1, 0, 0], down: [0, -1, 0] },
    D: { right: [1, 0, 0], down: [0, 0, -1] },
    L: { right: [0, 0, 1], down: [0, -1, 0] },
    B: { right: [-1, 0, 0], down: [0, -1, 0] }
  };

  var FACE_ORDER = ['U', 'R', 'F', 'D', 'L', 'B'];

  // ---------------------------------------------------------------------------
  // Small 3x3 matrix helpers (row-major arrays of 3 rows)
  // ---------------------------------------------------------------------------
  function identity() {
    return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  }

  function mmul(a, b) {
    var out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 3; j++) {
        out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
      }
    }
    return out;
  }

  function mvec(m, v) {
    return [
      m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
      m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
      m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]
    ];
  }

  // Rotation matrix for `q` quarter turns about `axis` (0=x, 1=y, 2=z).
  function rotMat(axis, q) {
    q = ((q % 4) + 4) % 4;
    var c = [1, 0, -1, 0][q];
    var s = [0, 1, 0, -1][q];
    if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function eqVec(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }
  function eqMat(a, b) {
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if (a[i][j] !== b[i][j]) return false;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Move table.
  // `q` is the quarter-turn count about the POSITIVE axis. The sign is chosen so
  // that the named turn is clockwise when looking straight at that face.
  // ---------------------------------------------------------------------------
  var MOVES = {
    R: { axis: 0, layers: [1], q: -1 },
    L: { axis: 0, layers: [-1], q: 1 },
    U: { axis: 1, layers: [1], q: -1 },
    D: { axis: 1, layers: [-1], q: 1 },
    F: { axis: 2, layers: [1], q: -1 },
    B: { axis: 2, layers: [-1], q: 1 },
    // slices (follow the same direction as the matching face)
    M: { axis: 0, layers: [0], q: 1 },
    E: { axis: 1, layers: [0], q: 1 },
    S: { axis: 2, layers: [0], q: -1 },
    // wide turns
    r: { axis: 0, layers: [1, 0], q: -1 },
    l: { axis: 0, layers: [-1, 0], q: 1 },
    u: { axis: 1, layers: [1, 0], q: -1 },
    d: { axis: 1, layers: [-1, 0], q: 1 },
    f: { axis: 2, layers: [1, 0], q: -1 },
    b: { axis: 2, layers: [-1, 0], q: 1 },
    // whole-cube rotations
    x: { axis: 0, layers: [1, 0, -1], q: -1 },
    y: { axis: 1, layers: [1, 0, -1], q: -1 },
    z: { axis: 2, layers: [1, 0, -1], q: -1 }
  };

  var WIDE_OF = { R: 'r', L: 'l', U: 'u', D: 'd', F: 'f', B: 'b' };
  var TOKEN_RE = /^([RLUDFBMESrludfbxyz])(w|2|2'|'2|')?$/;

  var _parseMemo = Object.create(null);

  /** Parse one move token, e.g. "R", "R'", "R2", "Rw2", "M'". */
  function parseMove(token) {
    if (_parseMemo[token] !== undefined) return _parseMemo[token];
    var t = String(token).trim();
    if (!t) { _parseMemo[token] = null; return null; }

    // Normalise "Rw" -> "r", "Rw'" -> "r'"
    var m = TOKEN_RE.exec(t);
    if (!m) { _parseMemo[token] = null; return null; }

    var face = m[1];
    var suffix = m[2] || '';
    if (suffix[0] === 'w') {
      if (!WIDE_OF[face]) { _parseMemo[token] = null; return null; }
      face = WIDE_OF[face];
      suffix = suffix.slice(1);
    }

    var base = MOVES[face];
    if (!base) { _parseMemo[token] = null; return null; }

    var mult = 1;
    // "2", "2'" and "'2" are all half turns: direction is irrelevant at 180°.
    if (suffix.indexOf('2') !== -1) mult = 2;
    else if (suffix === "'") mult = -1;
    else if (suffix !== '') { _parseMemo[token] = null; return null; }

    var parsed = {
      face: face,
      axis: base.axis,
      layers: base.layers,
      q: base.q * mult,
      turns: mult,
      token: t
    };
    _parseMemo[token] = parsed;
    return parsed;
  }

  /** Split an algorithm string into move tokens. */
  function parseAlg(alg) {
    if (!alg) return [];
    return String(alg)
      .replace(/[()[\]]/g, ' ')
      .replace(/[’′]/g, "'")
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
  }

  /** Validate an alg string, returning { ok, bad, moves }. */
  function validateAlg(alg) {
    var tokens = parseAlg(alg);
    var bad = [];
    var moves = [];
    for (var i = 0; i < tokens.length; i++) {
      var p = parseMove(tokens[i]);
      if (!p) bad.push(tokens[i]);
      else moves.push(p);
    }
    return { ok: bad.length === 0, bad: bad, moves: moves, tokens: tokens };
  }

  /** Invert an algorithm string: reverse order, flip each turn. */
  function invertAlg(alg) {
    var tokens = parseAlg(alg);
    var out = [];
    for (var i = tokens.length - 1; i >= 0; i--) {
      var t = tokens[i];
      if (t.slice(-1) === "'") out.push(t.slice(0, -1));
      else if (t.slice(-1) === '2') out.push(t);
      else if (t.slice(-1) === '2' && t.slice(-2) === "2'") out.push(t);
      else out.push(t + "'");
    }
    return out.join(' ');
  }

  /** Human-friendly display of an alg: "R U R' U'" -> chips. */
  function algToChips(alg) {
    return parseAlg(alg).map(function (t) {
      var p = parseMove(t);
      return {
        token: t,
        face: p ? p.face : t,
        prime: /'$/.test(t) || /'/.test(t),
        double: /2/.test(t),
        valid: !!p
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Cube
  // ---------------------------------------------------------------------------
  function makeSolved() {
    var cubies = [];
    for (var x = -1; x <= 1; x++) {
      for (var y = -1; y <= 1; y++) {
        for (var z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          var pos = [x, y, z];
          var faces = [];
          FACE_ORDER.forEach(function (f) {
            var n = NORMAL[f];
            // A cubie carries a sticker for face f when it sits on that face:
            // for the axis of the normal, the position matches the normal's sign.
            for (var a = 0; a < 3; a++) {
              if (n[a] !== 0) {
                if (pos[a] === n[a]) faces.push({ n: n.slice(), c: COLORS[f] });
                return;
              }
            }
          });
          cubies.push({
            home: [x, y, z],
            pos: [x, y, z],
            m: identity(),
            faces: faces
          });
        }
      }
    }
    return cubies;
  }

  function Cube(state) {
    this.cubies = state ? cloneCubies(state) : makeSolved();
  }

  function cloneCubies(cubies) {
    return cubies.map(function (c) {
      return {
        home: c.home.slice(),
        pos: c.pos.slice(),
        m: [c.m[0].slice(), c.m[1].slice(), c.m[2].slice()],
        faces: c.faces
      };
    });
  }

  Cube.prototype.clone = function () { return new Cube(this.cubies); };

  Cube.prototype.applyMove = function (token) {
    var mv = typeof token === 'string' ? parseMove(token) : token;
    if (!mv) throw new Error('Bad move: ' + token);
    var R = rotMat(mv.axis, mv.q);
    var layers = mv.layers;
    for (var i = 0; i < this.cubies.length; i++) {
      var c = this.cubies[i];
      if (layers.indexOf(c.pos[mv.axis]) === -1) continue;
      c.pos = mvec(R, c.pos);
      c.m = mmul(R, c.m);
    }
    return this;
  };

  Cube.prototype.applyAlg = function (alg) {
    var tokens = Array.isArray(alg) ? alg : parseAlg(alg);
    for (var i = 0; i < tokens.length; i++) this.applyMove(tokens[i]);
    return this;
  };

  Cube.prototype.isSolved = function () {
    // Compare the sticker grid rather than cubie matrices: centre pieces spin
    // in place on a real cube and that is invisible, so orientation of a
    // one-sticker cubie must not count.
    return this.key() === getSolvedKey();
  };

  /** Sticker grid: { U: [[c,c,c]...], ... } as colour letters. */
  Cube.prototype.stickers = function () {
    var out = {};
    FACE_ORDER.forEach(function (f) {
      out[f] = [[null, null, null], [null, null, null], [null, null, null]];
    });
    for (var i = 0; i < this.cubies.length; i++) {
      var c = this.cubies[i];
      for (var k = 0; k < c.faces.length; k++) {
        var face = c.faces[k];
        var n = mvec(c.m, face.n);
        var name = null;
        for (var fi = 0; fi < FACE_ORDER.length; fi++) {
          if (eqVec(n, NORMAL[FACE_ORDER[fi]])) { name = FACE_ORDER[fi]; break; }
        }
        if (!name) continue;
        var axes = NET_AXES[name];
        var col = dot(c.pos, axes.right) + 1;
        var row = dot(c.pos, axes.down) + 1;
        out[name][row][col] = face.c;
      }
    }
    return out;
  };

  /** 54-character sticker string (U R F D L B, row-major). */
  Cube.prototype.key = function () {
    var s = this.stickers();
    var out = '';
    for (var fi = 0; fi < FACE_ORDER.length; fi++) {
      var f = FACE_ORDER[fi];
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) out += s[f][r][c];
    }
    return out;
  };

  /**
   * Undo any net whole-cube rotation so the yellow centre is up and the green
   * centre is front. Wide turns and slices move the side centres, so an
   * algorithm like "d ..." or "x ..." leaves the frame rotated; normalising
   * makes the result comparable with a plain solved cube.
   */
  Cube.prototype.reorient = function () {
    return this.applyAlg(orientationFixMoves(this));
  };

  /**
   * The rotation moves that would put the centres back home, without applying
   * them. Used to normalise an algorithm: appending these makes its net frame
   * rotation zero, so it can be compared and inverted exactly.
   */
  function orientationFixMoves(cube) {
    var c = cube.clone();
    var moves = [];
    function centerPos(color) {
      for (var i = 0; i < c.cubies.length; i++) {
        var k = c.cubies[i];
        if (k.faces.length === 1 && k.faces[0].c === color) return k.pos;
      }
      return null;
    }
    for (var guard = 0; guard < 6; guard++) {
      var w = centerPos('Y');
      if (w[1] === 1) break;
      // Directions worked out from rotMat(): x takes front->up, z' takes right->up.
      var mv = null;
      if (w[2] === 1) mv = 'x';
      else if (w[2] === -1) mv = "x'";
      else if (w[1] === -1) mv = 'x2';
      else if (w[0] === 1) mv = "z'";
      else if (w[0] === -1) mv = 'z';
      else break;
      moves.push(mv);
      c.applyMove(mv);
    }
    for (var g = 0; g < 4; g++) {
      if (centerPos('G')[2] === 1) break;
      moves.push('y');
      c.applyMove('y');
    }
    return moves;
  }

  /** Key normalised over the four whole-cube y rotations (AUF). */
  Cube.prototype.canonicalKey = function () {
    var best = null;
    var c = this.clone();
    for (var i = 0; i < 4; i++) {
      var k = c.key();
      if (best === null || k < best) best = k;
      c.applyMove('y');
    }
    return best;
  };

  // --- piece queries --------------------------------------------------------

  Cube.prototype.cubieAt = function (pos) {
    for (var i = 0; i < this.cubies.length; i++) {
      if (eqVec(this.cubies[i].pos, pos)) return this.cubies[i];
    }
    return null;
  };

  /** Find the cubie that carries a given set of colours (e.g. ['W','G','R']). */
  Cube.prototype.findByColors = function (colors) {
    var want = colors.slice().sort().join('');
    for (var i = 0; i < this.cubies.length; i++) {
      var c = this.cubies[i];
      var have = c.faces.map(function (f) { return f.c; }).sort().join('');
      if (have === want) return c;
    }
    return null;
  };

  /** Which way does a cubie's given face colour point right now? */
  Cube.prototype.normalOfColor = function (cubie, color) {
    for (var i = 0; i < cubie.faces.length; i++) {
      if (cubie.faces[i].c === color) return mvec(cubie.m, cubie.faces[i].n);
    }
    return null;
  };

  /**
   * The colour of the sticker at a surface position facing `normal`, or null.
   * `normal` is an axis direction such as [0,1,0] for the top face.
   */
  Cube.prototype.stickerAt = function (pos, normal) {
    var cubie = this.cubieAt(pos);
    if (!cubie) return null;
    for (var i = 0; i < cubie.faces.length; i++) {
      var w = mvec(cubie.m, cubie.faces[i].n);
      if (w[0] === normal[0] && w[1] === normal[1] && w[2] === normal[2]) {
        return cubie.faces[i].c;
      }
    }
    return null;
  };

  Cube.prototype.isPairSolved = function (cornerColors, edgeColors) {
    var corner = this.findByColors(cornerColors);
    var edge = this.findByColors(edgeColors);
    if (!corner || !edge) return false;
    return eqVec(corner.pos, corner.home) && eqMat(corner.m, identity()) &&
           eqVec(edge.pos, edge.home) && eqMat(edge.m, identity());
  };

  /** Is every piece that does not touch the U face in its solved position? */
  Cube.prototype.f2lIntact = function () {
    for (var i = 0; i < this.cubies.length; i++) {
      var c = this.cubies[i];
      if (c.faces.length === 1) continue; // centres never count
      if (c.home[1] === 1) continue;      // skip the last layer
      if (!eqVec(c.pos, c.home)) return false;
      if (!eqMat(c.m, identity())) return false;
    }
    return true;
  };

  /**
   * Like f2lIntact, but allows the front-right slot (the pair being learned) to
   * be scrambled. Everything else in the first two layers must still be solved.
   */
  Cube.prototype.f2lIntactExceptFR = function () {
    var I = identity();
    for (var i = 0; i < this.cubies.length; i++) {
      var c = this.cubies[i];
      if (c.faces.length === 1) continue;
      if (c.home[1] === 1) continue;
      var isDFR = c.faces.length === 3 && c.home[0] === 1 && c.home[1] === -1 && c.home[2] === 1;
      var isFR = c.faces.length === 2 && c.home[0] === 1 && c.home[1] === 0 && c.home[2] === 1;
      if (isDFR || isFR) continue;
      if (!eqVec(c.pos, c.home) || !eqMat(c.m, I)) return false;
    }
    return true;
  };

  /** Are all four U-layer stickers facing up? */
  Cube.prototype.llOriented = function () {
    var s = this.stickers();
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      if (s.U[r][c] !== COLORS.U) return false;
    }
    // A U-layer piece is oriented iff its U-coloured sticker faces up; checking
    // the whole U face covers that. Side stickers are checked implicitly by
    // f2lIntact + the fact that orientations sum to zero.
    return true;
  };

  // --- misc -----------------------------------------------------------------

  var _solvedKey = null;
  function getSolvedKey() {
    if (_solvedKey === null) _solvedKey = new Cube().key();
    return _solvedKey;
  }

  /** Random-move scramble, avoiding consecutive turns on the same axis. */
  function randomScramble(rng) {
    var rnd = rng || Math.random;
    var faces = ['R', 'L', 'U', 'D', 'F', 'B'];
    var axisOf = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 };
    var suffixes = ['', "'", '2'];
    var out = [];
    var lastAxis = -1;
    var len = 20;
    while (out.length < len) {
      var f = faces[Math.floor(rnd() * 6)];
      var ax = axisOf[f];
      if (ax === lastAxis) continue;
      lastAxis = ax;
      out.push(f + suffixes[Math.floor(rnd() * 3)]);
    }
    return out.join(' ');
  }

  /**
   * Append the regrip that cancels an algorithm's net whole-cube rotation.
   * "d ..." becomes "d ... y'", "x ..." becomes "x ... x'". The result acts on
   * a fixed frame, so it can be inverted and compared exactly.
   */
  function normalizeAlg(alg) {
    var tokens = parseAlg(alg);
    var c = new Cube();
    c.applyAlg(tokens);
    var fix = orientationFixMoves(c);
    return fix.length ? tokens.concat(fix).join(' ') : tokens.join(' ');
  }

  /** Seeded PRNG (mulberry32) so a scramble can be reproduced from a seed. */
  function seededRandom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var api = {
    COLORS: COLORS,
    COLOR_NAME: COLOR_NAME,
    NORMAL: NORMAL,
    FACE_ORDER: FACE_ORDER,
    MOVES: MOVES,
    Cube: Cube,
    makeSolved: makeSolved,
    parseMove: parseMove,
    parseAlg: parseAlg,
    validateAlg: validateAlg,
    invertAlg: invertAlg,
    algToChips: algToChips,
    randomScramble: randomScramble,
    seededRandom: seededRandom,
    normalizeAlg: normalizeAlg,
    orientationFixMoves: orientationFixMoves,
    rotMat: rotMat,
    mmul: mmul,
    mvec: mvec,
    identity: identity,
    eqVec: eqVec,
    eqMat: eqMat,
    NET_AXES: NET_AXES
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.CubeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
