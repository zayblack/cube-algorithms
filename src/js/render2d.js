/*!
 * Net2D — SVG diagrams.
 *
 *   render(cube)      full unfolded net (detail sheet)
 *   renderLL(cube)    last-layer cross: top face plus the four adjacent rows
 *   renderF2L(cube)   isometric cube with the target corner and edge lit up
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
  var NEUTRAL = '#46566a';   // context stickers that are not the case being learned
  var TOP = 'Y';             // yellow-up colour scheme

  // Full net layout: U on top, then L F R B in a strip, D underneath.
  var OFFSET = {
    U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6]
  };

  function esc(s) { return String(s); }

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
          parts.push(rect(x + pad, y + pad, cell - pad * 2,
            on ? (COLORS[s[r][c]] || EMPTY) : NEUTRAL, 1, 1.6));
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

  /**
   * Last-layer cross: the 3x3 top face in the middle with the three adjacent
   * stickers of each side face around it, laid out on a flat 5x5 grid with the
   * corners left out. mode 'oll' greys everything that is not the top colour,
   * so the orientation pattern is what stands out; 'pll' shows real colours.
   */
  function renderLL(cube, opts) {
    opts = opts || {};
    var mode = opts.mode || 'pll';
    var cell = 18.4;
    var pad = 0.85;
    var radius = 2.4;
    var off = (100 - cell * 5) / 2;
    var parts = ['<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Last layer diagram: top face with the adjacent side stickers around it">'];

    function cellAt(col, row) {
      var pos, normal;
      if (col >= 1 && col <= 3 && row >= 1 && row <= 3) {
        pos = [col - 2, 1, row - 2]; normal = [0, 1, 0];
      } else if (row === 4) {
        pos = [col - 2, 1, 1]; normal = [0, 0, 1];
      } else if (row === 0) {
        pos = [col - 2, 1, -1]; normal = [0, 0, -1];
      } else if (col === 0) {
        pos = [-1, 1, row - 2]; normal = [-1, 0, 0];
      } else {
        pos = [1, 1, row - 2]; normal = [1, 0, 0];
      }
      var raw = cube.stickerAt(pos, normal);
      var fill = !raw ? EMPTY
        : (mode === 'oll' && raw !== TOP) ? NEUTRAL
        : (COLORS[raw] || EMPTY);
      return rect(off + col * cell + pad, off + row * cell + pad,
        cell - pad * 2, fill, 1, radius);
    }

    for (var r = 0; r < 5; r++) {
      for (var c = 0; c < 5; c++) {
        if ((c === 0 || c === 4) && (r === 0 || r === 4)) continue; // cut corners
        parts.push(cellAt(c, r));
      }
    }
    parts.push('</svg>');
    return parts.join('');
  }

  /**
   * F2L view: an isometric cube showing the top, front and right faces. The
   * corner and edge being paired stay in full colour; the rest of the cube is
   * neutral context.
   */
  function renderF2L(cube) {
    var corner = cube.findByColors(['W', 'G', 'R']);
    var edge = cube.findByColors(['G', 'R']);
    var cell = 10;
    var pad = 0.75;
    var radius = 2;
    var parts = ['<svg viewBox="0 0 140 128" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="F2L diagram: target corner and edge highlighted on a cube">'];

    // Silhouette of the cube, so the gaps between stickers read as dark edges.
    parts.push('<polygon points="70,4 134,32 134,96 70,124 6,96 6,32" fill="#070c12" stroke="#1c2a3a" stroke-width="1.2" stroke-linejoin="round"/>');

    function isPair(pos) {
      var c = cube.cubieAt(pos);
      if (!c) return false;
      if (corner && E.eqVec(c.home, corner.home)) return true;
      if (edge && E.eqVec(c.home, edge.home)) return true;
      return false;
    }

    function face(matrix, posOf) {
      var g = '<g transform="matrix(' + matrix + ')">';
      for (var r = 0; r < 3; r++) {
        for (var c = 0; c < 3; c++) {
          var pair = posOf(c, r);
          var raw = cube.stickerAt(pair[0], pair[1]);
          var col = isPair(pair[0]) ? (COLORS[raw] || EMPTY) : NEUTRAL;
          g += rect(c * cell + pad, r * cell + pad, cell - pad * 2, col, 1, radius);
        }
      }
      return g + '</g>';
    }

    // Affine matrices map each face's local 3x3 grid (30x30) onto the cube:
    // top face, front face, right face.
    parts.push(face('2.1333 0.9333 -2.1333 0.9333 70 4', function (c, r) {
      return [[c - 1, 1, r - 1], [0, 1, 0]];
    }));
    parts.push(face('2.1333 0.9333 0 2.1333 6 32', function (c, r) {
      return [[c - 1, 1 - r, 1], [0, 0, 1]];
    }));
    parts.push(face('2.1333 -0.9333 0 2.1333 70 60', function (c, r) {
      return [[1, 1 - r, 1 - c], [1, 0, 0]];
    }));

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
