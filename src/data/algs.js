/*!
 * Algorithm library for the 3x3x3 cube.
 * Every entry is checked by tools/verify.mjs before it ships.
 */
(function (global) {
  'use strict';

  var DATA = {
    meta: {
      title: 'Cube Algorithms',
      scheme: 'Yellow top, Green front, Red right',
      note: 'Algorithms follow standard Singmaster notation.'
    },

    // -----------------------------------------------------------------------
    // Notation reference
    // -----------------------------------------------------------------------
    notation: {
      faces: [
        { token: 'U', name: 'Up', desc: 'Top face, clockwise looking from above' },
        { token: 'D', name: 'Down', desc: 'Bottom face, clockwise looking from below' },
        { token: 'R', name: 'Right', desc: 'Right face, clockwise looking from the right' },
        { token: 'L', name: 'Left', desc: 'Left face, clockwise looking from the left' },
        { token: 'F', name: 'Front', desc: 'Front face, clockwise looking from the front' },
        { token: 'B', name: 'Back', desc: 'Back face, clockwise looking from behind' }
      ],
      wide: [
        { token: 'r', name: 'Right wide', desc: 'R plus the middle slice (same direction as R)' },
        { token: 'l', name: 'Left wide', desc: 'L plus the middle slice' },
        { token: 'u', name: 'Up wide', desc: 'U plus the middle slice' },
        { token: 'd', name: 'Down wide', desc: 'D plus the middle slice' },
        { token: 'f', name: 'Front wide', desc: 'F plus the middle slice' },
        { token: 'b', name: 'Back wide', desc: 'B plus the middle slice' }
      ],
      slices: [
        { token: 'M', name: 'Middle', desc: 'Slice between R and L, follows the L direction' },
        { token: 'E', name: 'Equator', desc: 'Slice between U and D, follows the D direction' },
        { token: 'S', name: 'Standing', desc: 'Slice between F and B, follows the F direction' }
      ],
      rotations: [
        { token: 'x', name: 'x rotation', desc: 'Tilt the whole cube like an R turn' },
        { token: 'y', name: 'y rotation', desc: 'Spin the whole cube like a U turn' },
        { token: 'z', name: 'z rotation', desc: 'Roll the whole cube like an F turn' }
      ],
      modifiers: [
        { token: "'", name: 'Prime', desc: 'Counter-clockwise: R\u2032 is the reverse of R' },
        { token: '2', name: 'Double', desc: 'Half turn: R2 is two R turns' },
        { token: 'w', name: 'Wide', desc: 'Rw is the same as r (two layers)' }
      ]
    },

    // -----------------------------------------------------------------------
    // Beginner method (layer by layer)
    // -----------------------------------------------------------------------
    beginner: {
      title: 'Beginner Method',
      intro: 'Solve the cube in seven layers-first steps. Learn these and you can solve any cube — then move on to F2L.',
      steps: [
        {
          id: 'cross',
          title: 'White cross',
          summary: 'Build a white plus sign on the bottom, with the side colours matching their centres.',
          body: [
            'Start with the white centre on the bottom and the yellow centre on top.',
            'Easiest route: build a white "daisy" around the yellow centre on top, then turn each petal F2 to drop it into the bottom layer.',
            'When an edge is stuck in the middle layer, turn it into the top layer first, then slot it home.',
            'Check every edge against its side centre before moving on — a cross with mismatched sides will fail later.'
          ],
          cases: [
            { name: 'White edge on the top layer, white facing up', alg: 'F2', hint: 'Line the side colour up with its centre, then turn that face twice to drop the edge into the bottom layer.' }
          ]
        },
        {
          id: 'corners',
          title: 'White corners',
          summary: 'Drop the four white corners in, one at a time.',
          body: [
            'Hold the white cross on the bottom, yellow on top. Find a white corner and bring it to the top layer directly above its slot.',
            'Repeat R\u2032 D\u2032 R D until the corner sits correctly with white facing down. It takes 1, 3 or 5 repetitions — never more.',
            'Do not rotate the cube between repetitions; only the top layer may move to reach the next corner.'
          ],
          cases: [
            { name: 'Repeat until solved', alg: "R' D' R D", hint: 'Repeat up to 5 times, keeping the same corner in the front-right slot.' }
          ]
        },
        {
          id: 'middle',
          title: 'Middle layer edges',
          summary: 'Insert the four middle-layer edges using two mirror-image algorithms.',
          body: [
            'Keep the solved white layer on the bottom, with the yellow centre on top.',
            'Find a U-layer edge with no yellow. Line its side colour up with the matching centre to form an inverted T.',
            'If the edge must go into the front-right slot use the right insert; for the front-left slot use the left insert.',
            'If an edge is already in a middle slot but wrong, use either algorithm to pop it out to the top layer first.'
          ],
          cases: [
            { name: 'Insert to the right', alg: "U R U' R' U' F' U F", hint: 'Edge needs to go into the front-right slot.' },
            { name: 'Insert to the left', alg: "U' L' U L U F U' F'", hint: 'Edge needs to go into the front-left slot.' }
          ]
        },
        {
          id: 'yellow-cross',
          title: 'Yellow cross',
          summary: 'Orient the last-layer edges until the top face shows a yellow cross.',
          body: [
            'You will see a dot, an L-shape, or a line. Use the algorithm, then check again.',
            'Dot needs it twice; an L-shape needs it once if you hold the L in the top-left; a line needs it once held horizontally.',
            'Each run strictly reduces the number of unsolved edges, so you can never loop forever.'
          ],
          cases: [
            { name: 'Make the cross', alg: "F R U R' U' F'", hint: 'Repeat up to three times, re-checking the shape each time.' }
          ]
        },
        {
          id: 'yellow-face',
          title: 'Yellow face',
          summary: 'Twist the last-layer corners so the whole top face is yellow.',
          body: [
            'Hold the cube with an unsolved corner in the front-right, yellow facing towards you or to the right.',
            'Run the Sune algorithm, then re-check. There are 7 possible patterns; repeating Sune always finishes them.',
            'If a corner is already yellow but another is not, turn only the U layer to bring the next unsolved corner to the front-right.'
          ],
          cases: [
            { name: 'Sune', alg: "R U R' U R U2 R'", hint: 'One corner already yellow, held front-left.' },
            { name: 'Anti-Sune', alg: "R U2 R' U' R U' R'", hint: 'Mirror of Sune.' }
          ]
        },
        {
          id: 'corner-perm',
          title: 'Position yellow corners',
          summary: 'Move the corners into their final places, ignoring the edges.',
          body: [
            'Look for a corner that is already in the right place (its three colours match the surrounding centres) even if twisted.',
            'Hold that corner at the front-right and run the algorithm. If no corner is correct, run it once to create one.',
            'Only the corners change — the yellow face stays solved.'
          ],
          cases: [
            { name: 'Cycle three corners', alg: "U R U' L' U R' U' L", hint: 'Hold a correct corner at the front-right.' }
          ]
        },
        {
          id: 'edge-perm',
          title: 'Position yellow edges',
          summary: 'Finish the cube by cycling the last four edges.',
          body: [
            'One edge is usually already correct. Hold it at the back and run the algorithm.',
            'If no edge is correct, run it once and one will be.',
            'When only two edges are swapped you have an impossible state — a corner was twisted or an edge flipped during the solve.'
          ],
          cases: [
            { name: 'Cycle three edges', alg: "F2 U L R' F2 L' R U F2", hint: 'Hold the solved edge at the back.' }
          ]
        }
      ]
    },

    // -----------------------------------------------------------------------
    // F2L — 41 last-slot cases (numbering follows the common Speedsolving set)
    // -----------------------------------------------------------------------
    f2l: {
      title: 'F2L',
      intro: 'First two layers: pair a corner with its edge, then insert them together. 41 cases for one slot; the other slots are the same shapes rotated.',
      groups: [
        { id: 'basic', name: 'Basic inserts', range: [1, 4], hint: 'The pair is already together — just insert it.' },
        { id: 'reposition', name: 'Reposition edge', range: [5, 8], hint: 'Corner is home; the edge must be brought round.' },
        { id: 'flip-corner', name: 'Reposition edge and flip corner', range: [9, 14], hint: 'Both pieces need work before the insert.' },
        { id: 'split', name: 'Split pair', range: [15, 18], hint: 'Separate the joined pair, then rebuild it correctly.' },
        { id: 'side', name: 'Pair made on the side', range: [19, 22], hint: 'Build the pair on the side face.' },
        { id: 'weird', name: 'Awkward cases', range: [23, 24], hint: 'Unusual shapes that need a longer algorithm.' },
        { id: 'corner-home', name: 'Corner home, edge in U', range: [25, 30], hint: 'Corner is already in its slot.' },
        { id: 'edge-home', name: 'Edge home, corner in U', range: [31, 36], hint: 'Edge is already in its slot.' },
        { id: 'both-home', name: 'Both pieces home but wrong', range: [38, 42], hint: 'Take the pair out, then reinsert.' }
      ],
      cases: [
        { n: 1, alg: "U R U' R'" },
        { n: 2, alg: "U' F' U F" },
        { n: 3, alg: "F' U' F" },
        { n: 4, alg: "R U R'" },
        { n: 5, alg: "U' R U R' U2 R U' R'" },
        { n: 6, alg: "d R' U' R U2 R' U R" },
        { n: 7, alg: "U' R U2 R' U2 R U' R'" },
        { n: 8, alg: "d R' U2 R U2 R' U R" },
        { n: 9, alg: "U' R U' R' U F' U' F" },
        { n: 10, alg: "U' R U R' U R U R'" },
        { n: 11, alg: "U' R U2 R' U F' U' F" },
        { n: 12, alg: "R U' R' U R U' R' U2 R U' R'" },
        { n: 13, alg: "d R' U R U' R' U' R" },
        { n: 14, alg: "U' R U' R' U R U R'" },
        { n: 15, alg: "F' U F U2 R U R'" },
        { n: 16, alg: "R U' R' U2 F' U' F" },
        { n: 17, alg: "R U2 R' U' R U R'" },
        { n: 18, alg: "R U R' U' R U R' U' F R' F' R" },
        { n: 19, alg: "U R U2 R' U R U' R'" },
        { n: 20, alg: "y' U' R' U2 R U' R' U R" },
        { n: 21, alg: "R U' R' U2 R U R'" },
        { n: 22, alg: "y' R' U R U2 R' U' R" },
        { n: 23, alg: "U2 R2 U2 R' U' R U' R2" },
        { n: 24, alg: "R U R' d R' U R U' R' U R" },
        { n: 25, alg: "U' R' F R F' R U R'" },
        { n: 26, alg: "U R U' R' U' F' U F" },
        { n: 27, alg: "R U' R' U R U' R'" },
        { n: 28, alg: "R U R' U' F R' F' R" },
        { n: 29, alg: "R' F R F' U R U' R'" },
        { n: 30, alg: "R U R' U' R U R'" },
        { n: 31, alg: "R U' R' U F' U F" },
        { n: 32, alg: "R U R' U' R U R' U' R U R'" },
        { n: 33, alg: "U' R U' R' U2 R U' R'" },
        { n: 34, alg: "U F' U F U2 F' U F" },
        { n: 35, alg: "U' R U R' U F' U' F" },
        { n: 36, alg: "U F' U' F U' R U R'" },
        { n: 38, alg: "R' F R F' R U' R' U R U' R' U2 R U' R'" },
        { n: 39, alg: "R U' R' U' R U R' U2 R U' R'" },
        { n: 40, alg: "R U' R' U R U2 R' U R U' R'" },
        { n: 41, alg: "r U' r' U2 r U r' R U R'" },
        { n: 42, alg: "R U' R' r U' r' U2 r U r'" }
      ]
    },

    // -----------------------------------------------------------------------
    // OLL — 57 cases
    // -----------------------------------------------------------------------
    oll: {
      title: 'OLL',
      intro: 'Orient last layer: make the whole top face one colour while keeping the first two layers intact. 57 cases.',
      cases: [
        { n: 1, name: 'Runway', alg: "R U2 R2 F R F' U2 R' F R F'" },
        { n: 2, name: 'Z', alg: "F R U R' U' F' f R U R' U' f'" },
        { n: 3, name: 'S', alg: "f R U R' U' f' U' F R U R' U' F'" },
        { n: 4, name: 'C', alg: "f R U R' U' f' U F R U R' U' F'" },
        { n: 5, name: 'Shape', alg: "r' U2 R U R' U r" },
        { n: 6, name: 'Shape', alg: "r U2 R' U' R U' r'" },
        { n: 7, name: 'Shape', alg: "r U R' U R U2 r'" },
        { n: 8, name: 'Shape', alg: "r' U' R U' R' U2 r" },
        { n: 9, name: 'Fish', alg: "R U R' U' R' F R2 U R' U' F'" },
        { n: 10, name: 'Fish', alg: "R U R' U R' F R F' R U2 R'" },
        { n: 11, name: 'Fish', alg: "r U R' U R' F R F' R U2 r'" },
        { n: 12, name: 'Fish', alg: "F R U R' U' F' U F R U R' U' F'" },
        { n: 13, name: 'Knight', alg: "F U R U' R2 F' R U R U' R'" },
        { n: 14, name: 'Knight', alg: "R' F R U R' F' R F U' F'" },
        { n: 15, name: 'Knight', alg: "r' U' r R' U' R U r' U r" },
        { n: 16, name: 'Knight', alg: "r U r' R U R' U' r U' r'" },
        { n: 17, name: 'Dot', alg: "R U R' U R' F R F' U2 R' F R F'" },
        { n: 18, name: 'Dot', alg: "R U2 R2 F R F' U2 M' U R U' r'" },
        { n: 19, name: 'Dot', alg: "M U R U R' U' M' R' F R F'" },
        { n: 20, name: 'Dot', alg: "M U R U R' U' M2 U R U' r'" },
        { n: 21, name: 'H', alg: "R U2 R' U' R U R' U' R U' R'" },
        { n: 22, name: 'Pi', alg: "R U2 R2 U' R2 U' R2 U2 R" },
        { n: 23, name: 'Headlights', alg: "R2 D' R U2 R' D R U2 R" },
        { n: 24, name: 'T', alg: "r U R' U' r' F R F'" },
        { n: 25, name: 'Bowtie', alg: "F' r U R' U' r' F R" },
        { n: 26, name: 'Anti-Sune', alg: "R U2 R' U' R U' R'" },
        { n: 27, name: 'Sune', alg: "R U R' U R U2 R'" },
        { n: 28, name: 'Square', alg: "r U R' U' r' R U R U' R'" },
        { n: 29, name: 'Awkward', alg: "R U R' U' R U' R' F' U' F R U R'" },
        { n: 30, name: 'Awkward', alg: "F R' F R2 U' R' U' R U R' F2" },
        { n: 31, name: 'P', alg: "R' U' F U R U' R' F' R" },
        { n: 32, name: 'P', alg: "R U B' U' R' U R B R'" },
        { n: 33, name: 'T', alg: "R U R' U' R' F R F'" },
        { n: 34, name: 'C', alg: "R U R2 U' R' F R U R U' F'" },
        { n: 35, name: 'Fish', alg: "R U2 R2 F R F' R U2 R'" },
        { n: 36, name: 'W', alg: "L' U' L U' L' U L U L F' L' F" },
        { n: 37, name: 'Fish', alg: "F R' F' R U R U' R'" },
        { n: 38, name: 'W', alg: "R U R' U R U' R' U' R' F R F'" },
        { n: 39, name: 'Big Lightning', alg: "L F' L' U' L U F U' L'" },
        { n: 40, name: 'Big Lightning', alg: "R' F R U R' U' F' U R" },
        { n: 41, name: 'Awkward', alg: "R U R' U R U2 R' F R U R' U' F'" },
        { n: 42, name: 'Awkward', alg: "R' U' R U' R' U2 R F R U R' U' F'" },
        { n: 43, name: 'P', alg: "F' U' L' U L F" },
        { n: 44, name: 'P', alg: "F U R U' R' F'" },
        { n: 45, name: 'T', alg: "F R U R' U' F'" },
        { n: 46, name: 'C', alg: "R' U' R' F R F' U R" },
        { n: 47, name: 'L', alg: "R' U' R' F R F' R' F R F' U R" },
        { n: 48, name: 'L', alg: "F R U R' U' R U R' U' F'" },
        { n: 49, name: 'Small Lightning', alg: "r U' r2 U r2 U r2 U' r" },
        { n: 50, name: 'Small Lightning', alg: "r' U r2 U' r2 U' r2 U r'" },
        { n: 51, name: 'I', alg: "f R U R' U' R U R' U' f'" },
        { n: 52, name: 'I', alg: "R U R' U R U' B U' B' R'" },
        { n: 53, name: 'L', alg: "r' U' R U' R' U R U' R' U2 r" },
        { n: 54, name: 'L', alg: "r U R' U R U' R' U R U2 r'" },
        { n: 55, name: 'I', alg: "R U2 R2 U' R U' R' U2 F R F'" },
        { n: 56, name: 'I', alg: "r U r' U R U' R' U R U' R' r U' r'" },
        { n: 57, name: 'H', alg: "R U R' U' M' U R U' r'" }
      ]
    },

    // -----------------------------------------------------------------------
    // PLL — 21 cases
    // -----------------------------------------------------------------------
    pll: {
      title: 'PLL',
      intro: 'Permute last layer: move the solved-orientation pieces into place. 21 cases, all with the top face already one colour.',
      cases: [
        { name: 'Aa', alg: "x R' U R' D2 R U' R' D2 R2" },
        { name: 'Ab', alg: "x R2 D2 R U R' D2 R U' R" },
        { name: 'E', alg: "x' R U' R' D R U R' D' R U R' D R U' R' D'" },
        { name: 'F', alg: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R" },
        { name: 'Ga', alg: "R2 U R' U R' U' R U' R2 U' D R' U R D'" },
        { name: 'Gb', alg: "R' U' R U D' R2 U R' U R U' R U' R2 D" },
        { name: 'Gc', alg: "R2 U' R U' R U R' U R2 U D' R U' R' D" },
        { name: 'Gd', alg: "R U R' U' D R2 U' R U' R' U R' U R2 D'" },
        { name: 'H', alg: "M2 U M2 U2 M2 U M2" },
        { name: 'Ja', alg: "x R2 F R F' R U2 r' U r U2" },
        { name: 'Jb', alg: "R U R' F' R U R' U' R' F R2 U' R'" },
        { name: 'Na', alg: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'" },
        { name: 'Nb', alg: "R' U R U' R' F' U' F R U R' F R' F' R U' R" },
        { name: 'Ra', alg: "R U' R' U' R U R D R' U' R D' R' U2 R'" },
        { name: 'Rb', alg: "R2 F R U R U' R' F' R U2 R' U2 R" },
        { name: 'T', alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
        { name: 'Ua', alg: "M2 U M U2 M' U M2" },
        { name: 'Ub', alg: "M2 U' M U2 M' U' M2" },
        { name: 'V', alg: "R' U R' U' y R' F' R2 U' R' U R' F R F" },
        { name: 'Y', alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
        { name: 'Z', alg: "M2 U M2 U M' U2 M2 U2 M' U2" }
      ]
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else global.ALG_DATA = DATA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
