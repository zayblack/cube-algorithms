// Engine sanity tests: group-theoretic identities + sticker orientation checks.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/js/engine.js');

let pass = 0, fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; }
  else { fail++; console.log('  FAIL:', label, extra ?? ''); }
}

// --- basic structure ---------------------------------------------------------
const c = new E.Cube();
ok(c.cubies.length === 26, '26 cubies');
ok(c.isSolved(), 'fresh cube is solved');

const s = c.stickers();
ok(s.U.flat().every(x => x === 'Y'), 'U face is yellow');
ok(s.F.flat().every(x => x === 'G'), 'F face is green');
ok(s.R.flat().every(x => x === 'R'), 'R face is red');
ok(s.D.flat().every(x => x === 'W'), 'D face is white');
ok(s.L.flat().every(x => x === 'O'), 'L face is orange');
ok(s.B.flat().every(x => x === 'B'), 'B face is blue');

// --- single turn direction checks -------------------------------------------
// R takes the UFR corner to UBR.
{
  const k = new E.Cube(); k.applyMove('R');
  const corner = k.findByColors(['Y', 'G', 'R']);
  ok(corner.pos.join() === '1,1,-1', 'R moves UFR -> UBR', corner.pos);
}
// U takes UFR to UFL.
{
  const k = new E.Cube(); k.applyMove('U');
  const corner = k.findByColors(['Y', 'G', 'R']);
  ok(corner.pos.join() === '-1,1,1', 'U moves UFR -> UFL', corner.pos);
}
// F takes UF edge to FR edge.
{
  const k = new E.Cube(); k.applyMove('F');
  const edge = k.findByColors(['Y', 'G']);
  ok(edge.pos.join() === '1,0,1', 'F moves UF -> FR', edge.pos);
}

// --- identities --------------------------------------------------------------
function order(alg, max = 1300) {
  const k = new E.Cube();
  for (let i = 1; i <= max; i++) {
    k.applyAlg(alg);
    if (k.isSolved()) return i;
  }
  return -1;
}
ok(order("R") === 4, 'R has order 4', order("R"));
ok(order("U") === 4, 'U has order 4');
ok(order("R U R' U'") === 6, "sexy move order 6", order("R U R' U'"));
ok(order("R U") === 105, "R U order 105", order("R U"));
ok(order("R U2 D' B D'") === 1260, "R U2 D' B D' order 1260", order("R U2 D' B D'"));
ok(order("M") === 4, 'M order 4');
ok(order("x") === 4, 'x order 4');
ok(order("R U R' U R U2 R'") === 6, 'sune order 6', order("R U R' U R U2 R'"));
ok(order("R U R' U' R' F R2 U' R' U' R U R' F'") === 2, 'T-perm is an involution');
ok(order("M2 U M2 U2 M2 U M2") === 2, 'H-perm order 2');

// --- solved-state invariants after a long random walk -----------------------
{
  const k = new E.Cube();
  k.applyAlg("R U2 D' B D'");
  ok(!k.isSolved(), 'non-trivial state');
  ok(k.stickers().U.flat().filter(x => x === 'Y').length > 0, 'yellow stickers exist');
  // Total sticker counts are conserved.
  const counts = {};
  for (const f of E.FACE_ORDER) for (const row of k.stickers()[f]) for (const v of row) counts[v] = (counts[v] || 0) + 1;
  ok(Object.values(counts).every(v => v === 9), 'nine stickers per colour', JSON.stringify(counts));
}

// --- parser ------------------------------------------------------------------
ok(E.parseMove("R'").q === 1, "R' is +1 quarter");
ok(E.parseMove("R2").q === -2, "R2 is a double");
ok(E.parseMove("Rw") !== null && E.parseMove("Rw").face === 'r', 'Rw parses as wide');
ok(E.parseMove("Q") === null, 'invalid move rejected');
ok(E.validateAlg("R U R' U'").ok, 'valid alg validates');
ok(!E.validateAlg("R U Q").ok, 'invalid alg fails');

// --- inversion ---------------------------------------------------------------
{
  const alg = "R U R' U' F2 D M'";
  const k = new E.Cube();
  k.applyAlg(alg);
  k.applyAlg(E.invertAlg(alg));
  ok(k.isSolved(), 'alg followed by its inverse solves', E.invertAlg(alg));
}

// --- scramble ----------------------------------------------------------------
{
  const sc = E.randomScramble(E.seededRandom(42));
  ok(E.validateAlg(sc).ok, 'scramble parses');
  ok(sc.split(' ').length === 20, 'scramble length 20');
  const k = new E.Cube(); k.applyAlg(sc);
  ok(!k.isSolved(), 'scramble scrambles');
}

// --- f2l / ll helpers --------------------------------------------------------
{
  const k = new E.Cube();
  k.applyAlg("R U R' U'");           // only last layer + FR pair affected
  ok(!k.f2lIntact(), 'sexy move breaks f2l (expected)');
  const k2 = new E.Cube();
  k2.applyAlg("R U R' U' R' F R F'"); // OLL-ish, should keep f2l
  ok(k2.f2lIntact(), 'F2L preserved by an LL alg');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
