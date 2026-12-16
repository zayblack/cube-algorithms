/**
 * verify.mjs — checks every algorithm in src/data/algs.js against the simulator.
 *
 * The point: an algorithm list is only as good as its weakest entry, and a single
 * wrong move in a 119-entry table is nearly invisible to a human proofreader.
 * The simulator makes it visible.
 *
 * Checks performed
 *   syntax      every move token parses
 *   class       the algorithm does what its set requires (see below)
 *   distinct    no two cases in a set describe the same cube state
 *   naming      PLL letter names match the permutation structure they produce
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/js/engine.js');
const DATA = require('../src/data/algs.js');

const I = E.identity();
const U_CORNERS = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1]];
const U_EDGES = [[1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1]];

let failures = [];
let warnings = [];
let checked = 0;

function fail(set, id, reason, extra = '') {
  failures.push({ set, id, reason, extra });
}
function warn(set, id, reason, extra = '') {
  warnings.push({ set, id, reason, extra });
}
function samePos(a, b) { return E.eqVec(a, b); }
function sameMat(a, b) { return E.eqMat(a, b); }

/** Cross + the three F2L pairs not in the front-right slot must be solved. */
function f2lOtherIntact(cube) {
  for (const c of cube.cubies) {
    if (c.faces.length === 1) continue;              // centres
    if (c.home[1] === 1) continue;                   // last layer
    const isDFR = c.faces.length === 3 && c.home[0] === 1 && c.home[1] === -1 && c.home[2] === 1;
    const isFR = c.faces.length === 2 && c.home[0] === 1 && c.home[1] === 0 && c.home[2] === 1;
    if (isDFR || isFR) continue;                     // the slot being learned
    if (!samePos(c.pos, c.home) || !sameMat(c.m, I)) return false;
  }
  return true;
}

/** Is the front-right pair (DFR corner + FR edge) solved? */
function frPairSolved(cube) {
  return cube.isPairSolved(['W', 'G', 'R'], ['G', 'R']);
}

function isIdentity(cube) { return cube.isSolved(); }

// --- OLL helpers -------------------------------------------------------------
function ollProfile(cube) {
  const s = cube.stickers();
  const edgeSpots = [[0, 1], [1, 0], [1, 2], [2, 1]];
  const cornerSpots = [[0, 0], [0, 2], [2, 0], [2, 2]];
  const edges = edgeSpots.map(([r, c]) => s.U[r][c] === 'Y');
  const corners = cornerSpots.map(([r, c]) => s.U[r][c] === 'Y');
  const nEdges = edges.filter(Boolean).length;
  const nCorners = corners.filter(Boolean).length;
  let edgesShape;
  if (nEdges === 0) edgesShape = 'Dot';
  else if (nEdges === 4) edgesShape = 'Cross';
  else if (nEdges === 2) {
    // Line: the two oriented edges are opposite each other; L: they touch.
    const idx = edges.map((v, i) => (v ? i : -1)).filter(i => i >= 0);
    const opposite = (idx[0] + 2) % 4 === idx[1];
    edgesShape = opposite ? 'Line' : 'L';
  } else edgesShape = '?';
  return { edges, corners, nEdges, nCorners, edgesShape };
}

// --- PLL helpers -------------------------------------------------------------
function permutationOf(cube, positions) {
  // result[i] = home index of the piece currently standing at positions[i]
  return positions.map(pos => {
    const c = cube.cubieAt(pos);
    if (!c) return -1;
    return positions.findIndex(p => samePos(p, c.home));
  });
}

function cycleType(perm) {
  const seen = new Array(perm.length).fill(false);
  const cycles = [];
  for (let i = 0; i < perm.length; i++) {
    if (seen[i] || perm[i] === i) { seen[i] = true; continue; }
    let len = 0, j = i;
    while (!seen[j]) { seen[j] = true; j = perm[j]; len++; }
    cycles.push(len);
  }
  cycles.sort((a, b) => b - a);
  if (cycles.length === 0) return 'identity';
  return cycles.join('+');
}

function pllProfile(cube) {
  const corners = permutationOf(cube, U_CORNERS);
  const edges = permutationOf(cube, U_EDGES);
  return { corners, edges, cornerType: cycleType(corners), edgeType: cycleType(edges) };
}

/**
 * An algorithm may finish with a last-layer offset (an AUF). That conjugates the
 * permutation, e.g. a 2+2 swap becomes a 3-cycle. Collect the structure over all
 * four AUF positions so naming checks are not fooled by that.
 */
function structureVariants(cube) {
  const out = [];
  const c = cube.clone();
  for (let i = 0; i < 4; i++) {
    const p = pllProfile(c);
    out.push({ cornerType: p.cornerType, edgeType: p.edgeType });
    c.applyMove('U');
  }
  return out;
}

// Expected permutation structure per PLL letter name.
const PLL_EXPECT = {
  Aa: { cornerType: '3', edgeType: 'identity' },
  Ab: { cornerType: '3', edgeType: 'identity' },
  E: { cornerType: '2+2', edgeType: 'identity' },
  Ua: { cornerType: 'identity', edgeType: '3' },
  Ub: { cornerType: 'identity', edgeType: '3' },
  H: { cornerType: 'identity', edgeType: '2+2' },
  Z: { cornerType: 'identity', edgeType: '2+2' },
  T: { cornerType: '2', edgeType: '2' },
  Ja: { cornerType: '2', edgeType: '2' },
  Jb: { cornerType: '2', edgeType: '2' },
  Ra: { cornerType: '2', edgeType: '2' },
  Rb: { cornerType: '2', edgeType: '2' },
  F: { cornerType: '2', edgeType: '2' },
  V: { cornerType: '2', edgeType: '2' },
  Y: { cornerType: '2', edgeType: '2' },
  Na: { cornerType: '2', edgeType: '2' },
  Nb: { cornerType: '2', edgeType: '2' },
  Ga: { cornerType: '3', edgeType: '3' },
  Gb: { cornerType: '3', edgeType: '3' },
  Gc: { cornerType: '3', edgeType: '3' },
  Gd: { cornerType: '3', edgeType: '3' }
};

// --- run ---------------------------------------------------------------------
// Algorithms containing wide turns ("d", "r") or whole-cube rotations leave the
// frame rotated by a net x/y/z. Appending the matching regrip makes each
// algorithm act on a fixed frame, so forward and inverse states are comparable.
function net(alg) { return E.normalizeAlg(alg); }

function runAlg(alg) {
  const c = new E.Cube();
  c.applyAlg(net(alg));
  return c;
}

function checkSyntax(set, id, alg) {
  checked++;
  const v = E.validateAlg(alg);
  if (!v.ok) {
    fail(set, id, 'invalid move token(s)', v.bad.join(' '));
    return null;
  }
  if (v.tokens.length === 0) {
    fail(set, id, 'empty algorithm');
    return null;
  }
  return v;
}

// beginner ---------------------------------------------------------------------
for (const step of DATA.beginner.steps) {
  for (const k of step.cases) {
    const v = checkSyntax('beginner', `${step.id} / ${k.name}`, k.alg);
    if (!v) continue;
    const c = runAlg(k.alg);
    if (isIdentity(c)) warn('beginner', k.name, 'algorithm is the identity (does nothing)');
  }
}

// F2L --------------------------------------------------------------------------
{
  const seen = new Map();
  for (const k of DATA.f2l.cases) {
    const v = checkSyntax('F2L', `#${k.n}`, k.alg);
    if (!v) continue;
    const c = runAlg(k.alg);
    if (!f2lOtherIntact(c)) {
      fail('F2L', `#${k.n}`, 'breaks the cross or another F2L pair', k.alg);
      continue;
    }
    if (frPairSolved(c)) {
      warn('F2L', `#${k.n}`, 'leaves the front-right pair solved (not a real case)', k.alg);
    }
    // The case state is the inverse; it must not be reachable from another entry.
    const caseState = new E.Cube();
    caseState.applyAlg(E.invertAlg(net(k.alg)));
    if (!f2lOtherIntact(caseState)) {
      fail('F2L', `#${k.n}`, 'case state breaks the cross or another pair');
      continue;
    }
    const key = caseState.canonicalKey();
    if (seen.has(key)) warn('F2L', `#${k.n}`, `duplicate of #${seen.get(key)} (same case)`);
    else seen.set(key, k.n);
  }
  console.log(`F2L: ${DATA.f2l.cases.length} entries, ${seen.size} distinct cases`);
}

// OLL --------------------------------------------------------------------------
{
  const seen = new Map();
  const nums = new Set();
  for (const k of DATA.oll.cases) {
    const v = checkSyntax('OLL', `#${k.n}`, k.alg);
    if (!v) continue;
    if (nums.has(k.n)) fail('OLL', `#${k.n}`, 'duplicate case number');
    nums.add(k.n);
    const c = runAlg(k.alg);
    if (!c.f2lIntact()) {
      fail('OLL', `#${k.n}`, 'F2L is not preserved', k.alg);
      continue;
    }
    const p = ollProfile(c);
    if (p.nEdges === 4 && p.nCorners === 4) warn('OLL', `#${k.n}`, 'already oriented (algorithm is a no-op for OLL)');
    const key = c.canonicalKey();
    if (seen.has(key)) fail('OLL', `#${k.n}`, `same resulting case as #${seen.get(key)}`);
    else seen.set(key, k.n);
    // The state the app will draw is the inverse of the algorithm.
    const caseState = new E.Cube();
    caseState.applyAlg(E.invertAlg(net(k.alg)));
    if (!caseState.f2lIntact()) fail('OLL', `#${k.n}`, 'derived case state breaks F2L');
  }
  const missing = [];
  for (let i = 1; i <= 57; i++) if (!nums.has(i)) missing.push(i);
  console.log(`OLL: ${DATA.oll.cases.length} entries, ${seen.size} distinct orientation patterns`);
  if (missing.length) fail('OLL', 'coverage', 'missing case numbers', missing.join(', '));
  if (seen.size !== 57) fail('OLL', 'coverage', `expected 57 distinct patterns, got ${seen.size}`);
}

// PLL --------------------------------------------------------------------------
{
  const seen = new Map();
  for (const k of DATA.pll.cases) {
    const v = checkSyntax('PLL', k.name, k.alg);
    if (!v) continue;
    const c = runAlg(k.alg);
    if (!c.f2lIntact()) {
      fail('PLL', k.name, 'F2L is not preserved', k.alg);
      continue;
    }
    if (!c.llOriented()) {
      fail('PLL', k.name, 'last layer is not fully oriented', k.alg);
      continue;
    }
    const p = pllProfile(c);
    const exp = PLL_EXPECT[k.name];
    if (exp) {
      const variants = structureVariants(c);
      const matches = variants.some(v => v.cornerType === exp.cornerType && v.edgeType === exp.edgeType);
      if (!matches) {
        warn('PLL', k.name,
          `structure ${p.cornerType}/${p.edgeType} (no AUF variant gives ${exp.cornerType}/${exp.edgeType})`,
          k.alg);
      }
    } else {
      warn('PLL', k.name, 'no expected-structure entry');
    }
    const key = c.canonicalKey();
    if (seen.has(key)) fail('PLL', k.name, `same resulting case as ${seen.get(key)}`);
    else seen.set(key, k.name);
    const caseState = new E.Cube();
    caseState.applyAlg(E.invertAlg(net(k.alg)));
    if (!caseState.f2lIntact()) fail('PLL', k.name, 'derived case state breaks F2L');
    if (!caseState.llOriented()) fail('PLL', k.name, 'derived case state is not fully oriented');
  }
  console.log(`PLL: ${DATA.pll.cases.length} entries, ${seen.size} distinct permutations`);
  if (seen.size !== 21) fail('PLL', 'coverage', `expected 21 distinct permutations, got ${seen.size}`);
}

// --- report ------------------------------------------------------------------
console.log(`\n${checked} algorithms checked`);
if (failures.length) {
  console.log(`\n${failures.length} FAILURE(S):`);
  for (const f of failures) console.log(`  ${f.set} ${f.id}: ${f.reason}${f.extra ? `  [${f.extra}]` : ''}`);
} else {
  console.log('\nAll algorithms verified.');
}
if (warnings.length) {
  console.log(`\n${warnings.length} warning(s):`);
  for (const w of warnings) console.log(`  ${w.set} ${w.id}: ${w.reason}${w.extra ? `  [${w.extra}]` : ''}`);
}
process.exit(failures.length ? 1 : 0);
