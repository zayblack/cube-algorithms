/*!
 * Net2D — SVG diagrams.
 *
 *   render(cube)      full unfolded net (detail sheet)
 *   renderLL(cube)    last-layer ring: top face plus the four adjacent rows
 *   renderF2L(cube)   three-face unfold around the front-right slot
 *
 * Every colour is read from the simulated state at a surface position, so a
 * diagram cannot disagree with the algorithm it belongs to.
 */
(function (global) {
  'use strict';

  var E = global.CubeEngine;

  var COLORS = {
    W: '#f2f4f7', Y: '#ffd500', G: '#17b25c', B: '#1d6ff2',
    R: '#e33b3b', O: '#ff7a1a'
  };
  var EMPTY = '#131b25';
  var DIM_OPACITY = 0.22;

  // Full net layout: U on top, then L F R B in a strip, D underneath.
  var OFFSET = {
    U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6]
  };

  function esc(s) { return String(s); }

  function sticker(cube, pos, normal) {
    var c = cube.stickerAt(pos, normal);
    return c ? (COLORS[c] || EMPTY) : EMPTY;
  }

  function rect(x, y, size, color, opacity, radius) {
    return '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size +
      '" rx="' + radius + '" fill="' + color + '" opacity="' + opacity + '"/>';
  }

  /** Full unfolded net, used at large size in the case sheet. */
  function render(cube, opts) {
    opts = opts || {};
    var keep = keepTest(opts.focus);
    var cell = 10;
    var pad = 0.55;
    var all = cube.stickers();
    var parts = [];
    parts.push('<svg viewBox="0 0 120 90" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Unfolded cube diagram">');

    for (var f = 0; f < E.FACE_ORDER.length; f++) {
      var face = E.FACE_ORDER[f];
      var off = OFFSET[face];
      var s = all[face];
      for (var r = 0; r < 3; r++) {
        for (var c = 0; c < 3; c++) {
          var p = posOf(face, r, c);
          var on = keep(p);
          var x = (off[0] + c) * cell;
          var y = (off[1] + r) * cell;
          parts.push(rect(x + pad, y + pad, cell - pad * 2, COLORS[s[r][c]] || EMPTY,
            on ? 1 : DIM_OPACITY, 1.5));
        }
      }
    }
    parts.push('</svg>');
    return parts.join('');
  }

  /** Recover a sticker's 3D position from its place in the net. */
  function posOf(face, row, col) {
    var n = E.NORMAL[face];
    var ax = E.NET_AXES[face];
    return [
      n[0] + ax.right[0] * (col - 1) + ax.down[0] * (row - 1),
      n[1] + ax.right[1] * (col - 1) + ax.down[1] * (row - 1),
      n[2] + ax.right[2] * (col - 1) + ax.down[2] * (row - 1)
    ];
  }

  function keepTest(mode) {
    if (!mode) return function () { return true; };
    if (mode === 'll') return function (p) { return p[1] === 1; };
    if (mode === 'f2l') {
      return function (p) {
        return p[1] === 1 || (p[0] === 1 && p[2] === 1) ||
          (p[0] === 1 && p[1] === -1) || (p[2] === 1 && p[1] === -1);
      };
    }
    return function () { return true; };
  }

  /** SVG path for a closed polygon with softened corners. */
  function roundedPolyPath(pts, rad) {
    var n = pts.length, d = '';
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
      var v1 = [p0[0] - p1[0], p0[1] - p1[1]];
      var v2 = [p2[0] - p1[0], p2[1] - p1[1]];
      var l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1]);
      var r = Math.min(rad, l1 / 2, l2 / 2);
      var a = [p1[0] + v1[0] / l1 * r, p1[1] + v1[1] / l1 * r];
      var b = [p1[0] + v2[0] / l2 * r, p1[1] + v2[1] / l2 * r];
      d += (i ? 'L' : 'M') + a[0].toFixed(2) + ' ' + a[1].toFixed(2) +
        'Q' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2) + ' ' +
        b[0].toFixed(2) + ' ' + b[1].toFixed(2);
    }
    return d + 'Z';
  }

  /**
   * Last-layer ring: the top face as a flat 3x3 in the middle, with the row of
   * each side face drawn as a strip that tilts outward toward its side. Front
   * is at the bottom, so this reads like looking at the top of the cube.
   */
  function renderLL(cube) {
    var mid = 50;
    var cell = 18;
    var half = cell * 1.5;
    var pad = 0.7;
    var parts = ['<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Last layer diagram: top face with the side strips tilted outward">'];

    // Top face, flat 3x3 grid.
    var x0 = mid - half, y0 = mid - half;
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        parts.push(rect(x0 + c * cell + pad, y0 + r * cell + pad, cell - pad * 2,
          sticker(cube, [c - 1, 1, r - 1], [0, 1, 0]), 1, 2.2));
      }
    }

    // Side strips. Each is the three last-layer stickers of one side face,
    // drawn as trapezoids that widen as they move away from the top face so
    // they read as the sides of the cube, not as more of the top layer.
    var gap = 1.8;      // moat between the top face and the strips
    var depth = 12.5;   // radial length of a strip
    var flare = 5.5;    // how much wider the outer edge is than the inner edge
    var tgap = 0.04;    // gap between neighbouring stickers in a strip
    var sides = [
      { deg: 0,   sign: 1,  normal: [0, 0, 1],  pos: function (i) { return [i, 1, 1]; } },
      { deg: -90, sign: -1, normal: [1, 0, 0],  pos: function (i) { return [1, 1, i]; } },
      { deg: 90,  sign: 1,  normal: [-1, 0, 0], pos: function (i) { return [-1, 1, i]; } },
      { deg: 180, sign: -1, normal: [0, 0, -1], pos: function (i) { return [i, 1, -1]; } }
    ];
    function edgePoint(rr, t) {
      var hw = half + flare * (rr - gap) / depth;
      return [mid - hw + 2 * hw * t, mid + half + rr];
    }
    for (var s = 0; s < sides.length; s++) {
      var side = sides[s];
      var g = '<g transform="rotate(' + side.deg + ' ' + mid + ' ' + mid + ')">';
      for (var j = 0; j < 3; j++) {
        var t0 = (j + tgap) / 3, t1 = (j + 1 - tgap) / 3;
        var quad = [
          edgePoint(gap, t0), edgePoint(gap, t1),
          edgePoint(gap + depth, t1), edgePoint(gap + depth, t0)
        ];
        g += '<path d="' + roundedPolyPath(quad, 1.6) + '" fill="' +
          sticker(cube, side.pos(side.sign * (j - 1)), side.normal) + '"/>';
      }
      g += '</g>';
      parts.push(g);
    }

    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * F2L view: the top face, the front face under it, and the right face to the
   * right of the front face. This covers the slot and the pieces above it.
   */
  function renderF2L(cube, opts) {
    opts = opts || {};
    var cell = 17;
    var pad = 0.6;
    // The two pieces being learned: the DFR corner and the FR edge. Everything
    // else is context, so it is drawn faint.
    var corner = cube.findByColors(['W', 'G', 'R']);
    var edge = cube.findByColors(['G', 'R']);
    var dim = opts.dim === false ? 1 : 0.26;

    function isPair(pos) {
      var c = cube.cubieAt(pos);
      if (!c) return false;
      if (corner && E.eqVec(c.home, corner.home)) return true;
      if (edge && E.eqVec(c.home, edge.home)) return true;
      return false;
    }

    var parts = ['<svg viewBox="0 0 102 102" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="F2L diagram">'];

    function put(col, row, pos, normal) {
      parts.push(rect(col * cell + pad, row * cell + pad, cell - pad * 2,
        sticker(cube, pos, normal), isPair(pos) ? 1 : dim, 2.2));
    }

    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        // U face, rows from back to front.
        put(c, r, [c - 1, 1, r - 1], [0, 1, 0]);
        // F face below.
        put(c, 3 + r, [c - 1, 1 - r, 1], [0, 0, 1]);
        // R face to the right, columns from front to back.
        put(3 + c, 3 + r, [1, 1 - r, 1 - c], [1, 0, 0]);
      }
    }

    parts.push('</svg>');
    return parts.join('');
  }

  global.Net2D = {
    render: render,
    renderLL: renderLL,
    renderF2L: renderF2L,
    COLORS: COLORS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
