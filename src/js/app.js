/*!
 * app.js — UI, routing, search, progress, practice timer.
 */
(function () {
  'use strict';

  var E = window.CubeEngine;
  var D = window.ALG_DATA;
  var N = window.Net2D;

  var LS_KEY = 'cube-algs-v1';
  var PERSIST = loadStore();

  var S = {
    view: 'home',
    set: null,
    group: 'all',
    q: '',
    activeCase: null,
    player: null,
    spin: null,
    practice: null,
    diag: null,
    tab: 'cube'
  };

  // ---------------------------------------------------------------------------
  // Storage
  // ---------------------------------------------------------------------------
  function loadStore() {
    var base = { learned: {}, times: [], seenIntro: false };
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return base;
      var obj = JSON.parse(raw);
      return {
        learned: obj.learned || {},
        times: Array.isArray(obj.times) ? obj.times : [],
        seenIntro: !!obj.seenIntro
      };
    } catch (e) { return base; }
  }
  function saveStore() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(PERSIST)); } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // Case model — every case is built from its algorithm, so the picture always
  // matches the algorithm that ships with it.
  // ---------------------------------------------------------------------------
  var CASES = { f2l: [], oll: [], pll: [] };
  var BY_ID = {};

  function groupFor(n, groups) {
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (n >= g.range[0] && n <= g.range[1]) return g;
    }
    return { id: 'other', name: 'Other' };
  }

  function ollCounts(cube) {
    var s = cube.stickers();
    var edges = [[0, 1], [1, 0], [1, 2], [2, 1]].filter(function (p) { return s.U[p[0]][p[1]] === E.COLORS.U; }).length;
    var corners = [[0, 0], [0, 2], [2, 0], [2, 2]].filter(function (p) { return s.U[p[0]][p[1]] === E.COLORS.U; }).length;
    return { edges: edges, corners: corners };
  }

  function cycleType(perm) {
    var seen = [], cycles = [];
    for (var i = 0; i < perm.length; i++) seen[i] = false;
    for (var j = 0; j < perm.length; j++) {
      if (seen[j] || perm[j] === j) { seen[j] = true; continue; }
      var len = 0, k = j;
      while (!seen[k]) { seen[k] = true; k = perm[k]; len++; }
      cycles.push(len);
    }
    cycles.sort(function (a, b) { return b - a; });
    return cycles.length ? cycles.join('+') : 'none';
  }

  function pllCounts(cube) {
    var UC = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1]];
    var UE = [[1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1]];
    function permOf(ps) {
      return ps.map(function (p) {
        var c = cube.cubieAt(p);
        for (var i = 0; i < ps.length; i++) if (E.eqVec(ps[i], c.home)) return i;
        return -1;
      });
    }
    return { corners: cycleType(permOf(UC)), edges: cycleType(permOf(UE)) };
  }

  function describeCycles(t) {
    if (t === 'none') return 'solved';
    if (t === '2') return 'swap';
    if (t === '2+2') return 'double swap';
    if (t === '3') return '3-cycle';
    if (t === '4') return '4-cycle';
    return t;
  }

  function makeCase(spec) {
    var norm = E.normalizeAlg(spec.alg);
    var caseCube = new E.Cube();
    caseCube.applyAlg(E.invertAlg(norm));

    var meta = spec.meta || '';
    if (spec.set === 'oll') {
      var o = ollCounts(caseCube);
      meta = o.corners + '/4 corners · ' + o.edges + '/4 edges oriented';
    } else if (spec.set === 'pll') {
      var p = pllCounts(caseCube);
      meta = 'Corners ' + describeCycles(p.corners) + ' · edges ' + describeCycles(p.edges);
    }

    var c = {
      id: spec.id,
      set: spec.set,
      n: spec.n,
      label: spec.label,
      name: spec.name || '',
      alg: norm,
      orig: spec.alg,
      meta: meta,
      group: spec.group || '',
      net: N.render(caseCube, { focus: spec.focus }),
      caseCube: caseCube
    };
    c.thumb = spec.set === 'f2l' ? N.renderF2L(caseCube) : N.renderLL(caseCube, { mode: spec.set });
    BY_ID[c.id] = c;
    return c;
  }

  function buildCases() {
    D.f2l.cases.forEach(function (k) {
      var g = groupFor(k.n, D.f2l.groups);
      var c = makeCase({
        id: 'f2l-' + k.n, set: 'f2l', n: k.n,
        label: 'F2L ' + k.n, alg: k.alg,
        group: g.id, focus: 'f2l'
      });
      CASES.f2l.push(c);
    });
    D.oll.cases.forEach(function (k) {
      var c = makeCase({
        id: 'oll-' + k.n, set: 'oll', n: k.n,
        label: 'OLL ' + k.n, name: k.name, alg: k.alg,
        group: 'all', focus: 'll'
      });
      CASES.oll.push(c);
    });
    D.pll.cases.forEach(function (k) {
      var c = makeCase({
        id: 'pll-' + k.name, set: 'pll', n: k.name,
        label: k.name, name: k.name + ' perm', alg: k.alg,
        group: 'all', focus: 'll'
      });
      CASES.pll.push(c);
    });
  }

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Announce state changes to screen readers without moving focus.
  var _announceTimer = null;
  function announce(message) {
    var el = document.getElementById('status');
    if (!el) return;
    el.textContent = '';
    clearTimeout(_announceTimer);
    _announceTimer = setTimeout(function () { el.textContent = message; }, 60);
  }

  function algChips(alg) {
    return E.algToChips(alg).map(function (m) {
      var cls = 'mv';
      if (m.prime) cls += ' prime';
      if (m.double) cls += ' double';
      if (/[xyz]/.test(m.face)) cls += ' rot';
      if (/[rludfbMES]/.test(m.face)) cls += ' wide';
      return '<span class="' + cls + '">' + esc(m.token) + '</span>';
    }).join(' ');
  }

  function fmt(ms) {
    if (!ms && ms !== 0) return '\u2014';
    var s = ms / 1000;
    if (s < 60) return s.toFixed(2);
    var m = Math.floor(s / 60);
    return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0');
  }

  function avgOf(list, n) {
    if (list.length < n) return null;
    var slice = list.slice(0, n).map(function (t) { return t.ms; });
    var sorted = slice.slice().sort(function (a, b) { return a - b; });
    var trimmed = sorted.slice(1, sorted.length - 1);
    var sum = trimmed.reduce(function (a, b) { return a + b; }, 0);
    return sum / trimmed.length;
  }

  function learnedCount(set) {
    return CASES[set].filter(function (c) { return PERSIST.learned[c.id]; }).length;
  }

  // ---------------------------------------------------------------------------
  // Icons
  // ---------------------------------------------------------------------------
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5H20z"/>',
    stack: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    prev: '<path d="M18 5v14L8 12z"/><rect x="4" y="5" width="2.5" height="14" rx="1"/>',
    next: '<path d="M6 5v14l10-7z"/><rect x="17.5" y="5" width="2.5" height="14" rx="1"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    cube: '<path d="m12 2 8 4.5v9L12 20l-8-4.5v-9z"/><path d="M4 6.5 12 11l8-4.5M12 11v9"/>',
    quiz: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'
  };
  function icon(name, size) {
    size = size || 17;
    return '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------
  var NAV = [
    { kind: 'label', text: 'Overview' },
    { id: 'home', label: 'Getting started', icon: 'home' },
    { id: 'notation', label: 'Notation', icon: 'book' },
    { kind: 'label', text: 'Methods' },
    { id: 'beginner', label: 'Beginner method', icon: 'layers' },
    { id: 'f2l', label: 'F2L', icon: 'stack', count: 41 },
    { id: 'oll', label: 'OLL', icon: 'grid', count: 57 },
    { id: 'pll', label: 'PLL', icon: 'target', count: 21 },
    { kind: 'label', text: 'Tools' },
    { id: 'practice', label: 'Practice', icon: 'timer' },
    { id: 'quiz', label: 'Quiz', icon: 'quiz' },
    { id: 'diag', label: 'Verify algorithms', icon: 'check' }
  ];

  var _lastNavView = null;

  function renderNav() {
    var html = NAV.map(function (item) {
      if (item.kind === 'label') return '<div class="nav-group-label">' + item.text + '</div>';
      var active = (S.view === item.id) ? ' active' : '';
      var current = active ? ' aria-current="page"' : '';
      var count = item.count !== undefined
        ? '<span class="count">' + learnedCount(item.id) + '/' + item.count + '</span>'
        : '';
      return '<button class="nav-item' + active + '" data-nav="' + item.id + '"' + current + '>' +
        icon(item.icon) + '<span>' + item.label + '</span>' + count + '</button>';
    }).join('');
    var nav = document.getElementById('nav');
    nav.innerHTML = html;

    // On a phone the nav is a horizontal strip; keep the current section visible.
    var activeEl = nav.querySelector('.nav-item.active');
    if (activeEl && _lastNavView !== S.view && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
      _lastNavView = S.view;
      try { activeEl.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
    }
  }

  function go(view, opts) {
    opts = opts || {};
    closeSheet();
    S.view = view;
    S.q = '';
    document.getElementById('search').value = '';
    if (opts.set) S.set = opts.set;
    if (opts.group) S.group = opts.group;
    S.group = S.group || 'all';
    render();
    document.getElementById('main').scrollTop = 0;
    announce(VIEW_LABEL[view] || view);
    var want = '#/' + view;
    if (location.hash !== want) {
      try { history.replaceState(null, '', want); } catch (e) { location.hash = want; }
    }
  }

  var ROUTES = { home: 1, notation: 1, beginner: 1, f2l: 1, oll: 1, pll: 1, practice: 1, quiz: 1, diag: 1 };
  var VIEW_LABEL = {
    home: 'Getting started', notation: 'Notation', beginner: 'Beginner method',
    f2l: 'F2L', oll: 'OLL', pll: 'PLL', practice: 'Practice', quiz: 'Quiz', diag: 'Verify algorithms',
    search: 'Search'
  };

  // ---------------------------------------------------------------------------
  // Views
  // ---------------------------------------------------------------------------
  function viewHome() {
    return '' +
      '<div class="hero">' +
        '<div>' +
          '<div class="eyebrow">Offline reference</div>' +
          '<h1>Every 3×3 algorithm,<br>checked by a <em>simulator</em>.</h1>' +
          '<p class="lede">The beginner method, full F2L, all 57 OLL and all 21 PLL cases. Every algorithm is replayed against a cube engine before it ships, so a typo cannot survive.</p>' +
          '<div class="hero-actions">' +
            '<button class="btn primary" data-nav="beginner">' + icon('play', 14) + ' Start with the beginner method</button>' +
            '<button class="btn" data-nav="f2l">Browse F2L</button>' +
          '</div>' +
          '<div class="stat-row">' +
            '<div class="stat"><b>128</b><span>algorithms</span></div>' +
            '<div class="stat"><b>4</b><span>methods</span></div>' +
            '<div class="stat"><b>0</b><span>network calls</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="hero-cube"><div id="hero-stage" style="width:100%;height:340px"></div></div>' +
      '</div>' +

      '<h2>Pick a method</h2>' +
      '<div class="method-grid">' +
        methodCard('beginner', 'Beginner method', 'Seven steps, seven algorithms. Solve any cube from memory.', '7 steps') +
        methodCard('f2l', 'F2L', 'Pair corners with edges and cut your move count in half.', '41 cases') +
        methodCard('oll', 'OLL', 'Orient the whole last layer in one look.', '57 cases') +
        methodCard('pll', 'PLL', 'Finish by permuting the last layer.', '21 cases') +
      '</div>' +

      '<div class="note-card">' +
        '<h3>Why the diagrams can be trusted</h3>' +
        '<p>Each case is generated by running its algorithm backwards on a solved cube, so the picture you see is exactly the state that algorithm solves. <button class="btn ghost sm" data-nav="diag">Re-run the verification</button></p>' +
      '</div>';
  }

  function methodCard(id, title, desc, meta) {
    return '<button class="method-card" data-nav="' + id + '">' +
      '<h3>' + title + '</h3><p>' + desc + '</p>' +
      '<div class="mini">' + icon('cube', 13) + meta + '</div></button>';
  }

  function viewNotation() {
    var d = D.notation;
    function rows(list) {
      return list.map(function (r) {
        return '<button type="button" class="move-row" data-demo="' + esc(r.token) + '">' +
          '<span class="move-token">' + esc(r.token) + '</span>' +
          '<span><span class="move-name">' + esc(r.name) + '</span><br><span class="move-desc">' + esc(r.desc) + '</span></span>' +
          '</button>';
      }).join('');
    }
    return '' +
      '<div class="eyebrow">Reference</div>' +
      '<h1>Notation</h1>' +
      '<p class="lede">Algorithms are written in Singmaster notation. Click any move to watch it on the cube.</p>' +
      '<div class="hero notation-hero">' +
        '<div class="notation-grid">' +
          '<div class="notation-card"><h3>Face turns</h3>' + rows(d.faces) + '</div>' +
          '<div class="notation-card"><h3>Wide turns</h3>' + rows(d.wide) + '</div>' +
          '<div class="notation-card"><h3>Slices</h3>' + rows(d.slices) + '</div>' +
          '<div class="notation-card"><h3>Whole-cube rotations</h3>' + rows(d.rotations) + '</div>' +
          '<div class="notation-card"><h3>Modifiers</h3>' + rows(d.modifiers) + '</div>' +
        '</div>' +
        '<div><div class="stage" style="min-height:280px;position:sticky;top:80px"><div id="notation-stage" style="width:100%;height:280px"></div></div>' +
        '<div class="note" style="margin-top:12px">Clockwise always means clockwise looking straight at that face from outside the cube.</div></div>' +
      '</div>';
  }

  function viewBeginner() {
    var steps = D.beginner.steps.map(function (step, i) {
      var open = i === 0;
      var bodyId = 'step-body-' + step.id;
      var cases = step.cases.map(function (k) {
        return '<div class="step-case">' +
          '<div class="sc-name">' + esc(k.name) + '</div>' +
          '<div class="alg">' + algChips(k.alg) + '</div>' +
          '<div class="sc-hint">' + esc(k.hint) + '</div>' +
          '<div style="margin-top:9px"><button class="btn sm" data-demo-alg="' + esc(k.alg) + '" aria-label="' + esc('Watch ' + k.name + ': ' + k.alg) + '">' + icon('play', 12) + ' Watch</button></div>' +
          '</div>';
      }).join('');
      var body = step.body.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('');
      return '<div class="step' + (open ? ' open' : '') + '" data-step="' + step.id + '">' +
        '<button class="step-head" data-step-toggle aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + bodyId + '">' +
          '<span class="step-num">' + (i + 1) + '</span>' +
          '<span><span class="step-title">' + esc(step.title) + '</span><br><span class="step-sum">' + esc(step.summary) + '</span></span>' +
        '</button>' +
        '<div class="step-body" id="' + bodyId + '"><ul>' + body + '</ul><div class="step-cases">' + cases + '</div></div>' +
        '</div>';
    }).join('');

    return '' +
      '<div class="eyebrow">Method</div>' +
      '<h1>Beginner method</h1>' +
      '<p class="lede">' + esc(D.beginner.intro) + '</p>' +
      '<div class="steps">' + steps + '</div>';
  }

  function viewSet(setId) {
    var set = D[setId];
    var list = CASES[setId];
    var total = list.length;
    var done = learnedCount(setId);

    var groups = [];
    if (setId === 'f2l') {
      groups = [{ id: 'all', name: 'All 41' }].concat(set.groups.map(function (g) {
        return { id: g.id, name: g.name };
      }));
    } else if (setId === 'oll') {
      groups = [{ id: 'all', name: 'All 57' }];
    } else {
      groups = [{ id: 'all', name: 'All 21' }];
    }

    var chips = groups.map(function (g) {
      return '<button class="chip' + (S.group === g.id ? ' on' : '') + '" data-group="' + g.id + '">' + esc(g.name) + '</button>';
    }).join('');

    var filtered = list.filter(function (c) {
      return S.group === 'all' || c.group === S.group;
    });

    if (S.q) {
      filtered = filtered.filter(function (c) { return matches(c, S.q); });
    }

    var cards = filtered.map(function (c) {
      var learned = PERSIST.learned[c.id] ? ' learned' : '';
      var title;
      if (setId === 'pll') title = esc(c.name);
      else if (setId === 'oll') title = esc(c.label) + (c.name ? ' <span class="num">' + esc(c.name) + '</span>' : '');
      else title = esc(c.label);
      return '<button class="case-card' + learned + '" data-case="' + c.id + '" aria-haspopup="dialog">' +
        '<div class="case-net" aria-hidden="true">' + c.thumb + '</div>' +
        '<div class="case-name">' + title + '</div>' +
        '<div class="case-alg">' + esc(c.alg) + '</div>' +
        '<span class="sr-only case-learned"' + (learned ? '' : ' hidden') + '> (learned)</span>' +
        '</button>';
    }).join('');

    var groupHint = '';
    if (setId === 'f2l' && S.group !== 'all') {
      var g = set.groups.filter(function (x) { return x.id === S.group; })[0];
      if (g) groupHint = '<div class="note" style="margin:14px 0 4px">' + esc(g.hint) + '</div>';
    }

    return '' +
      '<div class="set-header">' +
        '<div class="grow">' +
          '<div class="eyebrow">' + (setId === 'f2l' ? 'First two layers' : setId === 'oll' ? 'Last layer' : 'Last layer') + '</div>' +
          '<h1>' + esc(set.title) + '</h1>' +
          '<p class="lede">' + esc(set.intro) + '</p>' +
          '<div class="progress-line"><div class="progress-track"><div class="progress-fill" style="width:' + (total ? (done / total * 100) : 0) + '%"></div></div>' + done + ' of ' + total + ' learned</div>' +
        '</div>' +
      '</div>' +
      '<div class="filters">' + chips + '</div>' +
      groupHint +
      (cards ? '<div class="case-grid">' + cards + '</div>' : '<div class="empty">No cases match that filter.</div>');
  }

  function matches(c, q) {
    q = q.toLowerCase();
    return (c.label + ' ' + c.name + ' ' + c.alg + ' ' + c.meta).toLowerCase().indexOf(q) !== -1;
  }

  function viewSearch() {
    var q = S.q;
    var groups = ['f2l', 'oll', 'pll'].map(function (setId) {
      var hits = CASES[setId].filter(function (c) { return matches(c, q); });
      if (!hits.length) return '';
      var cards = hits.map(function (c) {
        return '<button class="case-card" data-case="' + c.id + '" aria-haspopup="dialog">' +
          '<div class="case-net" aria-hidden="true">' + c.thumb + '</div>' +
          '<div class="case-name">' + esc(c.label) + '</div>' +
          '<div class="case-alg">' + esc(c.alg) + '</div>' +
          '</button>';
      }).join('');
      return '<h2>' + esc(D[setId].title) + ' <span style="color:var(--muted-2);font-weight:400;font-size:14px">' + hits.length + '</span></h2>' +
        '<div class="case-grid">' + cards + '</div>';
    }).join('');
    return '<div class="eyebrow">Search</div><h1>“' + esc(q) + '”</h1>' +
      (groups || '<div class="empty">Nothing matched. Try a case number, a letter name, or a move like R U R\u2032.</div>');
  }

  function viewPractice() {
    var times = PERSIST.times.slice(0, 50);
    var rows = times.map(function (t, i) {
      return '<div><span>#' + (times.length - i) + '</span><span>' + fmt(t.ms) + '</span></div>';
    }).join('');
    return '' +
      '<div class="eyebrow">Tools</div>' +
      '<h1>Practice</h1>' +
      '<p class="lede">Scramble your cube with the sequence, then start the timer. Tap Start, or press the space bar on a keyboard.</p>' +
      '<div class="practice">' +
        '<div class="practice-stage"><div id="practice-stage" style="width:100%;height:430px"></div></div>' +
        '<div class="timer-panel">' +
          '<div class="timer-display" id="timer-display" role="timer" aria-label="Elapsed time" aria-live="off">0.00</div>' +
          '<div class="timer-hint" id="timer-hint" aria-live="polite">Tap Start or press space</div>' +
          '<div style="display:flex;gap:8px;margin-bottom:14px">' +
            '<button class="btn primary" id="timer-btn" style="flex:1;justify-content:center">' + icon('play', 14) + ' Start</button>' +
            '<button class="btn" id="scramble-btn" title="New scramble" aria-label="New scramble">' + icon('reset', 14) + '</button>' +
          '</div>' +
          '<div class="scramble-box" id="scramble-box" role="group" aria-labelledby="scramble-label">' + esc(S.practice ? S.practice.scramble : '') + '</div>' +
          '<span class="sr-only" id="scramble-label">Current scramble</span>' +
          '<div class="stat-list">' +
            '<div class="stat-box"><span>ao5</span><b id="ao5">\u2014</b></div>' +
            '<div class="stat-box"><span>ao12</span><b id="ao12">\u2014</b></div>' +
            '<div class="stat-box"><span>best</span><b id="best">\u2014</b></div>' +
            '<div class="stat-box"><span>solves</span><b id="solve-count">' + PERSIST.times.length + '</b></div>' +
          '</div>' +
          '<div class="time-list" id="time-list">' + rows + '</div>' +
        '</div>' +
      '</div>';
  }

  function viewDiag() {
    var r = S.diag;
    if (!r) return '<div class="empty">Running checks…</div>';
    var ok = r.results.filter(function (x) { return x.ok; }).length;
    var rows = r.results.filter(function (x) { return !x.ok; }).map(function (x) {
      return '<tr class="failrow"><td>' + esc(x.set) + '</td><td>' + esc(x.id) + '</td><td>' + esc(x.note) + '</td></tr>';
    }).join('');
    return '' +
      '<div class="eyebrow">Diagnostics</div>' +
      '<h1>Algorithm verification</h1>' +
      '<p class="lede">Every algorithm is replayed on a cube engine in this browser. A case is valid when the algorithm preserves the solved layers it should, and no two cases describe the same cube state.</p>' +
      '<div style="margin:18px 0"><span class="badge-ok">' + icon('check', 13) + ' ' + ok + ' / ' + r.results.length + ' verified</span></div>' +
      '<table class="diag-table"><thead><tr><th>Set</th><th>Case</th><th>Result</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="pass">All checks passed.</td></tr>') +
      '</tbody></table>' +
      '<h2>Coverage</h2><table class="diag-table"><tbody>' +
      r.coverage.map(function (c) {
        return '<tr><td>' + esc(c.label) + '</td><td>' + esc(c.value) + '</td></tr>';
      }).join('') +
      '</tbody></table>';
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  var VIEWS = {
    home: viewHome,
    notation: viewNotation,
    beginner: viewBeginner,
    practice: viewPractice,
    quiz: viewQuiz,
    diag: viewDiag
  };

  function disposePageViews() {
    if (S.heroView) {
      if (S.heroView.dispose) S.heroView.dispose();
      S.heroView = null;
    }
    if (S.notationPlayer) {
      if (S.notationPlayer.view && S.notationPlayer.view.dispose) S.notationPlayer.view.dispose();
      S.notationPlayer = null;
    }
    if (S.practice && S.practice.view) {
      if (S.practice.view.dispose) S.practice.view.dispose();
      S.practice.view = null;
    }
    if (S.quiz && S.quiz.view) {
      if (S.quiz.view.dispose) S.quiz.view.dispose();
      S.quiz.view = null;
    }
  }

  function render() {
    disposePageViews();
    renderNav();
    var main = document.getElementById('page');
    var view = S.q ? 'search' : S.view;
    var html;
    if (view === 'search') html = viewSearch();
    else if (VIEWS[view]) html = VIEWS[view]();
    else if (view === 'f2l' || view === 'oll' || view === 'pll') html = viewSet(view);
    else html = viewHome();

    main.innerHTML = html;
    document.getElementById('crumbs').innerHTML = crumbFor(view);

    if (view === 'home') mountHero();
    if (view === 'notation') mountNotation();
    if (view === 'practice') mountPractice();
    if (view === 'quiz') mountQuiz();
    if (view === 'diag') runDiagnosticsAsync();
  }

  function crumbFor(view) {
    var names = VIEW_LABEL;
    return '<span>Cube Algorithms</span><span>/</span><b>' + (names[view] || view) + '</b>';
  }

  // ---------------------------------------------------------------------------
  // Mounting view-specific widgets
  // ---------------------------------------------------------------------------
  function mountHero() {
    var stage = document.getElementById('hero-stage');
    if (!stage) return;
    var view = new window.Cube3D(stage, { size: 46, gap: 3, rotX: -26, rotY: -38 });
    S.heroView = view;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var last = performance.now();
    function frame(now) {
      if (!document.body.contains(stage)) return;
      var dt = now - last; last = now;
      view.rotY += dt * 0.012;
      view.applyView();
      view._spin = requestAnimationFrame(frame);
    }
    view._spin = requestAnimationFrame(frame);
  }

  function mountNotation() {
    var stage = document.getElementById('notation-stage');
    if (!stage) return;
    var player = new window.Player(stage, { size: 36, gap: 2.5, rotX: -24, rotY: -36, duration: 340 });
    S.notationPlayer = player;
    player.load('R', 'solved');
    player.reset();
  }

  function mountPractice() {
    var stage = document.getElementById('practice-stage');
    if (!stage) return;
    if (!S.practice) S.practice = { scramble: E.randomScramble(), cube: null, running: false, start: 0, tick: null };
    refreshPracticeCube();
  }

  function mountQuiz() {
    if (!S.quiz) {
      S.quiz = { set: 'all', mode: 'name', streak: 0, best: 0, total: 0, correct: 0, history: {} };
    }
    var root = document.getElementById('page');
    if (!root) return;

    // Delegate events for the quiz controls
    root.querySelectorAll('[data-quiz-set]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        S.quiz.set = this.getAttribute('data-quiz-set');
        render();
      });
    });
    root.querySelectorAll('[data-quiz-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        S.quiz.mode = this.getAttribute('data-quiz-mode');
        render();
      });
    });
    var startBtn = root.querySelector('[data-quiz-start]');
    if (startBtn) startBtn.addEventListener('click', startQuiz);
    var nextBtn = root.querySelector('[data-quiz-next]');
    if (nextBtn) nextBtn.addEventListener('click', nextQuestion);
    root.querySelectorAll('[data-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (S.quiz && S.quiz.active && !S.quiz.active.answered) {
          answerQuestion(parseInt(this.getAttribute('data-opt'), 10));
        }
      });
    });
    // Algorithm recall mode: Enter key submits answer
    var algInput = root.querySelector('[data-quiz-alg-input]');
    if (algInput) {
      algInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && S.quiz && S.quiz.active && !S.quiz.active.answered) {
          e.preventDefault();
          answerQuestion(0); // chosenIdx not used for alg mode
        }
      });
    }
  }

  function startQuiz() {
    if (!S.quiz) return;
    S.quiz.active = pickQuestion();
    S.quiz.total = 0;
    S.quiz.correct = 0;
    S.quiz.streak = 0;
    render();
  }

  function pickQuestion() {
    var setMap = { all: ['f2l', 'oll', 'pll'], f2l: ['f2l'], oll: ['oll'], pll: ['pll'] };
    var sets = setMap[S.quiz.set] || ['f2l', 'oll', 'pll'];
    var pool = [];
    sets.forEach(function (s) { pool = pool.concat(CASES[s] || []); });
    if (!pool.length) return null;
    var c = pool[Math.floor(Math.random() * pool.length)];

    if (S.quiz.mode === 'name') {
      // Multiple choice: show diagram, pick name
      var correctLabel = c.label + (c.name && c.set !== 'pll' ? ' · ' + c.name : '');
      var distractors = [];
      var allLabels = [];
      sets.forEach(function (s) {
        (CASES[s] || []).forEach(function (cc) {
          allLabels.push(cc.label + (cc.name && cc.set !== 'pll' ? ' · ' + cc.name : ''));
        });
      });
      allLabels = allLabels.filter(function (l) { return l !== correctLabel; });
      while (distractors.length < 3 && allLabels.length) {
        var idx = Math.floor(Math.random() * allLabels.length);
        distractors.push(allLabels.splice(idx, 1)[0]);
      }
      var options = [correctLabel].concat(distractors);
      shuffle(options);
      return { caseId: c.id, mode: 'name', answer: correctLabel, options: options, answered: false };
    } else {
      // Algorithm recall: show diagram, type algorithm
      return { caseId: c.id, mode: 'alg', answer: c.alg, answered: false };
    }
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
  }

  function answerQuestion(chosenIdx) {
    if (!S.quiz || !S.quiz.active) return;
    var q = S.quiz.active;
    q.answered = true;
    var isCorrect = false;
    if (q.mode === 'name') {
      q.chosen = chosenIdx;
      isCorrect = q.options[chosenIdx] === q.answer;
    } else {
      // alg mode: read from input
      var input = document.querySelector('[data-quiz-alg-input]');
      q.userInput = input ? input.value : '';
      isCorrect = q.userInput && q.userInput.trim().toUpperCase() === q.answer.trim().toUpperCase();
    }
    S.quiz.total++;
    if (isCorrect) {
      S.quiz.correct++;
      S.quiz.streak++;
      if (S.quiz.streak > S.quiz.best) S.quiz.best = S.quiz.streak;
    } else {
      S.quiz.streak = 0;
    }
    // Track per-case history
    var h = S.quiz.history[q.caseId] || { seen: 0, correct: 0 };
    h.seen++;
    if (isCorrect) h.correct++;
    S.quiz.history[q.caseId] = h;
    render();
  }

  function nextQuestion() {
    if (!S.quiz) return;
    S.quiz.active = pickQuestion();
    render();
  }

  function refreshPracticeCube() {
    var stage = document.getElementById('practice-stage');
    if (!stage) return;
    var cube = new E.Cube();
    cube.applyAlg(S.practice.scramble);
    if (S.practice.view) S.practice.view.dispose();
    var view = new window.Cube3D(stage, { size: 40, gap: 2.5, rotX: -26, rotY: -38 });
    view.cube = cube;
    view.sync();
    S.practice.view = view;
    var box = document.getElementById('scramble-box');
    if (box) box.textContent = S.practice.scramble;
  }

  // ---------------------------------------------------------------------------
  // Practice timer
  // ---------------------------------------------------------------------------
  function toggleTimer() {
    if (!S.practice) return;
    var p = S.practice;
    var display = document.getElementById('timer-display');
    var hint = document.getElementById('timer-hint');
    var btn = document.getElementById('timer-btn');
    if (!p.running) {
      p.running = true;
      p.start = performance.now();
      if (display) { display.textContent = '0.00'; display.classList.add('running'); }
      if (hint) hint.textContent = 'Tap Stop or press space';
      if (btn) btn.innerHTML = icon('pause', 14) + ' Stop';
      announce('Timer started.');
      var tick = function () {
        if (!p.running) return;
        if (display) display.textContent = fmt(performance.now() - p.start);
        p.tick = requestAnimationFrame(tick);
      };
      p.tick = requestAnimationFrame(tick);
    } else {
      p.running = false;
      if (p.tick) cancelAnimationFrame(p.tick);
      var ms = performance.now() - p.start;
      p.solved = true;
      PERSIST.times.unshift({ ms: ms, scramble: p.scramble, at: Date.now() });
      PERSIST.times = PERSIST.times.slice(0, 500);
      saveStore();
      if (display) { display.textContent = fmt(ms); display.classList.remove('running'); }
      if (hint) hint.textContent = 'Ready for the next solve';
      if (btn) btn.innerHTML = icon('play', 14) + ' Start';
      announce('Stopped at ' + fmt(ms) + ' seconds.');
      newScramble();
    }
  }

  function newScramble() {
    if (!S.practice) return;
    S.practice.scramble = E.randomScramble();
    S.practice.solved = false;
    refreshPracticeCube();
    var ao5 = avgOf(PERSIST.times, 5);
    var ao12 = avgOf(PERSIST.times, 12);
    var best = PERSIST.times.reduce(function (m, t) { return m === null || t.ms < m ? t.ms : m; }, null);
    var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    set('ao5', ao5 ? fmt(ao5) : '\u2014');
    set('ao12', ao12 ? fmt(ao12) : '\u2014');
    set('best', best ? fmt(best) : '\u2014');
    set('solve-count', PERSIST.times.length);
    var list = document.getElementById('time-list');
    if (list) {
      list.innerHTML = PERSIST.times.slice(0, 50).map(function (t, i) {
        return '<div><span>#' + (PERSIST.times.length - i) + '</span><span>' + fmt(t.ms) + '</span></div>';
      }).join('');
    }
    var display = document.getElementById('timer-display');
    if (display && !S.practice.running) display.textContent = '0.00';
    var hint = document.getElementById('timer-hint');
    if (hint) hint.textContent = 'Tap Start or press space';
  }

  // ---------------------------------------------------------------------------
  // Quiz view
  // ---------------------------------------------------------------------------

  function viewQuiz() {
    var sets = [
      { id: 'all', label: 'All (119)', sets: ['f2l', 'oll', 'pll'] },
      { id: 'f2l', label: 'F2L (41)', sets: ['f2l'] },
      { id: 'oll', label: 'OLL (57)', sets: ['oll'] },
      { id: 'pll', label: 'PLL (21)', sets: ['pll'] }
    ];
    var modes = [
      { id: 'name', label: 'Name the case', desc: 'See the diagram, pick the correct name.' },
      { id: 'alg', label: 'Recall the algorithm', desc: 'See the diagram, type the algorithm.' }
    ];
    var quiz = S.quiz || { set: 'all', mode: 'name', streak: 0, best: 0, total: 0, correct: 0, history: {} };
    var cases = [];
    quiz.set.split(',').forEach(function (s) { cases = cases.concat(CASES[s] || []); });

    var setBtns = sets.map(function (s) {
      return '<button class="chip' + (quiz.set === s.id ? ' on' : '') + '" data-quiz-set="' + s.id + '">' + esc(s.label) + '</button>';
    }).join('');
    var modeBtns = modes.map(function (m) {
      return '<button class="chip' + (quiz.mode === m.id ? ' on' : '') + '" data-quiz-mode="' + m.id + '">' + esc(m.label) + '</button>';
    }).join('');

    var stats = '';
    if (quiz.total > 0) {
      var acc = Math.round(quiz.correct / quiz.total * 100);
      stats = '<div class="quiz-stats">' +
        '<span><b>' + quiz.correct + '</b>/' + quiz.total + ' (' + acc + '%)</span>' +
        '<span>Streak: <b>' + quiz.streak + '</b> (best ' + quiz.best + ')</span>' +
        '</div>';
    }

    var questionHtml = '';
    if (S.quiz && S.quiz.active) {
      var q = S.quiz.active;
      var c = BY_ID[q.caseId];
      var optsHtml = '';
      if (q.mode === 'name') {
        var opts = q.options.map(function (opt, i) {
          return '<button class="quiz-opt' + (q.answered && opt === q.answer ? ' correct' : '') + (q.answered && opt !== q.answer && i === q.chosen ? ' wrong' : '') + '" data-opt="' + i + '"' + (q.answered ? ' disabled' : '') + '>' + esc(opt) + '</button>';
        }).join('');
        optsHtml = '<div class="quiz-options">' + opts + '</div>';
      } else {
        // Algorithm recall mode: text input
        var userAlg = q.userInput || '';
        var algClass = q.answered ? (userAlg.trim().toUpperCase() === q.answer.trim().toUpperCase() ? ' correct' : ' wrong') : '';
        optsHtml = '<div class="quiz-alg-input-wrap">' +
          '<input type="text" class="quiz-alg-input' + algClass + '" data-quiz-alg-input value="' + esc(userAlg) + '" placeholder="Type algorithm (e.g. R U R\' U\')" ' + (q.answered ? 'disabled' : '') + ' autocomplete="off" spellcheck="false">' +
          (q.answered ? '<div class="quiz-alg-hint">Answer: ' + esc(q.answer) + '</div>' : '') +
          '</div>';
      }
      var feedback = '';
      if (q.answered) {
        var isCorrect = q.mode === 'name' ? (q.chosen === q.options.indexOf(q.answer)) : (q.userInput && q.userInput.trim().toUpperCase() === q.answer.trim().toUpperCase());
        feedback = '<div class="quiz-feedback ' + (isCorrect ? 'correct' : 'wrong') + '">' +
          (isCorrect ? icon('check', 16) + ' Correct!' : icon('close', 16) + ' The answer was: ' + esc(q.answer)) +
          '<br><button class="btn sm" data-quiz-next>Next</button>' +
          '</div>';
      }
      questionHtml = '<div class="quiz-question">' +
        '<div class="quiz-case-net">' + (c.thumb || '') + '</div>' +
        optsHtml +
        feedback +
        '</div>';
    } else {
      questionHtml = '<div class="quiz-start"><p class="lede">Pick a set and mode, then press Start.</p></div>';
    }

    return '' +
      '<div class="eyebrow">Tools</div>' +
      '<h1>Quiz</h1>' +
      '<p class="lede">Test your case recognition or algorithm recall. Diagrams are generated from the verified algorithms.</p>' +
      '<div class="quiz-setup">' +
        '<div><h3>Case set</h3><div class="filters">' + setBtns + '</div></div>' +
        '<div><h3>Mode</h3><div class="filters">' + modeBtns + '</div></div>' +
      '</div>' +
      stats +
      '<div class="quiz-area">' +
        questionHtml +
        (S.quiz && !S.quiz.active ? '<div class="quiz-start"><button class="btn primary" data-quiz-start style="width:100%">' + icon('play', 14) + ' Start quiz</button></div>' : '') +
      '</div>';
  }

  function runDiagnosticsAsync() {
    if (S.diag) return;
    setTimeout(function () {
      S.diag = computeDiagnostics();
      if (S.view === 'diag') render();
    }, 30);
  }

  function computeDiagnostics() {
    var results = [];
    function add(set, id, ok, note) { results.push({ set: set, id: id, ok: ok, note: note || '' }); }

    var f2lSeen = {};
    D.f2l.cases.forEach(function (k) {
      var norm = E.normalizeAlg(k.alg);
      var c = new E.Cube(); c.applyAlg(norm);
      var ok = c.f2lIntactExceptFR();
      add('F2L', 'F2L ' + k.n, ok, ok ? '' : 'breaks the cross or another pair');
      var cs = new E.Cube(); cs.applyAlg(E.invertAlg(norm));
      var key = cs.canonicalKey();
      if (f2lSeen[key]) add('F2L', 'F2L ' + k.n, false, 'duplicate of F2L ' + f2lSeen[key]);
      f2lSeen[key] = k.n;
    });

    var ollSeen = {};
    D.oll.cases.forEach(function (k) {
      var norm = E.normalizeAlg(k.alg);
      var c = new E.Cube(); c.applyAlg(norm);
      var ok = c.f2lIntact();
      add('OLL', 'OLL ' + k.n, ok, ok ? '' : 'F2L not preserved');
      var cs = new E.Cube(); cs.applyAlg(E.invertAlg(norm));
      var key = cs.canonicalKey();
      if (ollSeen[key]) add('OLL', 'OLL ' + k.n, false, 'duplicate pattern');
      ollSeen[key] = k.n;
    });

    var pllSeen = {};
    D.pll.cases.forEach(function (k) {
      var norm = E.normalizeAlg(k.alg);
      var c = new E.Cube(); c.applyAlg(norm);
      var ok = c.f2lIntact() && c.llOriented();
      add('PLL', k.name, ok, ok ? '' : 'F2L or orientation not preserved');
      var cs = new E.Cube(); cs.applyAlg(E.invertAlg(norm));
      var key = cs.canonicalKey();
      if (pllSeen[key]) add('PLL', k.name, false, 'duplicate permutation');
      pllSeen[key] = k.name;
    });

    return {
      results: results,
      coverage: [
        { label: 'F2L distinct cases', value: Object.keys(f2lSeen).length + ' of 41' },
        { label: 'OLL distinct patterns', value: Object.keys(ollSeen).length + ' of 57' },
        { label: 'PLL distinct permutations', value: Object.keys(pllSeen).length + ' of 21' },
        { label: 'Beginner algorithms', value: D.beginner.steps.reduce(function (n, s) { return n + s.cases.length; }, 0) + ' listed' }
      ]
    };
  }

  // ---------------------------------------------------------------------------
  // Case sheet
  // ---------------------------------------------------------------------------
  function openCase(id) {
    var c = BY_ID[id];
    if (!c) return;
    S.activeCase = id;

    var sheet = document.getElementById('sheet');
    var learned = !!PERSIST.learned[id];

    if (!sheet.classList.contains('open')) S.lastFocus = document.activeElement;

    sheet.innerHTML = '' +
      '<div class="sheet-head">' +
        '<div style="flex:1">' +
          '<h2 class="sheet-title" id="sheet-title">' + esc(c.label) + (c.name && c.set !== 'pll' ? ' · ' + esc(c.name) : '') + '</h2>' +
          '<div class="sheet-sub">' + esc(c.meta || setLabel(c.set)) + '</div>' +
        '</div>' +
        '<button class="btn icon ghost" data-close="1" aria-label="Close case details">' + icon('close', 16) + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<div class="tabs" role="tablist" aria-label="Case view">' +
          '<button class="tab on" id="tab-cube" role="tab" aria-selected="true" aria-controls="case-stage" data-tab="cube">Cube</button>' +
          '<button class="tab" id="tab-net" role="tab" aria-selected="false" aria-controls="case-net" data-tab="net" tabindex="-1">Diagram</button>' +
        '</div>' +
        '<div class="stage" id="case-stage" role="tabpanel" aria-labelledby="tab-cube" style="height:clamp(260px,46vh,400px)"></div>' +
        '<div class="stage" id="case-net" role="tabpanel" aria-labelledby="tab-net" style="display:none;padding:20px"></div>' +
        '<div class="player-controls">' +
          '<button class="btn icon" data-prev="1" aria-label="Step back">' + icon('prev', 14) + '</button>' +
          '<button class="btn primary" data-play="1" style="min-width:88px;justify-content:center">' + icon('play', 14) + ' Play</button>' +
          '<button class="btn icon" data-next="1" aria-label="Step forward">' + icon('next', 14) + '</button>' +
          '<button class="btn icon" data-reset="1" aria-label="Reset to the case start">' + icon('reset', 14) + '</button>' +
          '<div class="spacer"></div>' +
          '<label class="speed">Speed <input type="range" min="0.5" max="2.5" step="0.25" value="1" id="speed"></label>' +
        '</div>' +
        '<div class="move-chips" id="chips"></div>' +
        '<div class="note" style="margin-bottom:14px"><div class="alg">' + algChips(c.alg) + '</div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button class="btn' + (learned ? ' primary' : '') + '" data-learn="' + id + '" aria-pressed="' + (learned ? 'true' : 'false') + '">' + icon('check', 14) + ' ' + (learned ? 'Learned' : 'Mark as learned') + '</button>' +
          '<button class="btn" data-copy="' + esc(c.alg) + '">Copy algorithm</button>' +
        '</div>' +
      '</div>';

    sheet.setAttribute('aria-labelledby', 'sheet-title');
    sheet.removeAttribute('aria-label');
    document.getElementById('backdrop').classList.add('open');
    sheet.classList.add('open');

    // Move focus into the dialog and take the page behind it out of the tab order.
    var appEl = document.querySelector('.app');
    if (appEl) {
      if ('inert' in appEl) appEl.inert = true;
      else appEl.setAttribute('aria-hidden', 'true');
    }
    var closeBtn = sheet.querySelector('[data-close]');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
    announce('Opened ' + c.label + '. ' + c.alg);

    var stage = document.getElementById('case-stage');
    var player = new window.Player(stage, { size: 38, gap: 2.5, rotX: -26, rotY: -38 });
    S.player = player;
    player.load(c.alg);
    if (player.view && player.view.canvas) {
      player.view.canvas.setAttribute('aria-label', 'Cube animation for ' + c.label);
    }
    player.onChange = function (p) { updateChips(p); };
    updateChips(player);

    var netEl = document.getElementById('case-net');
    netEl.innerHTML = '<div style="width:100%;max-width:360px">' + c.net + '</div>';

    // controls
    sheet.querySelector('[data-play]').addEventListener('click', function () {
      player.toggle();
      this.innerHTML = player.playing ? icon('pause', 14) + ' Pause' : icon('play', 14) + ' Play';
    });
    sheet.querySelector('[data-next]').addEventListener('click', function () { player.next(); });
    sheet.querySelector('[data-prev]').addEventListener('click', function () {
      player.seek(Math.max(0, player.index - 1));
    });
    sheet.querySelector('[data-reset]').addEventListener('click', function () {
      player.reset();
      sheet.querySelector('[data-play]').innerHTML = icon('play', 14) + ' Play';
    });
    var speed = sheet.querySelector('#speed');
    speed.addEventListener('input', function () { player.setSpeed(parseFloat(this.value)); });

    sheet.querySelectorAll('[data-tab]').forEach(function (tab, i, list) {
      tab.addEventListener('click', function () {
        selectTab(this.getAttribute('data-tab'), false);
      });
      tab.addEventListener('keydown', function (e) {
        var dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        var next = (i + dir + list.length) % list.length;
        selectTab(list[next].getAttribute('data-tab'), true);
      });
    });

    function selectTab(which, moveFocus) {
      sheet.querySelectorAll('[data-tab]').forEach(function (t) {
        var on = t.getAttribute('data-tab') === which;
        t.classList.toggle('on', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        if (on && moveFocus) t.focus();
      });
      document.getElementById('case-stage').style.display = which === 'cube' ? '' : 'none';
      document.getElementById('case-net').style.display = which === 'net' ? '' : 'none';
    }

    sheet.querySelector('[data-learn]').addEventListener('click', function () {
      if (PERSIST.learned[id]) delete PERSIST.learned[id];
      else PERSIST.learned[id] = 1;
      saveStore();
      var on = !!PERSIST.learned[id];
      this.classList.toggle('primary', on);
      this.setAttribute('aria-pressed', on ? 'true' : 'false');
      this.innerHTML = icon('check', 14) + ' ' + (on ? 'Learned' : 'Mark as learned');
      renderNav();
      refreshGridState();
      announce(on ? c.label + ' marked as learned.' : c.label + ' marked as not learned.');
    });

    var copyBtn = sheet.querySelector('[data-copy]');
    copyBtn.addEventListener('click', function () {
      var text = c.alg;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          copyBtn.textContent = 'Copied';
          announce('Algorithm copied to the clipboard.');
          setTimeout(function () { copyBtn.textContent = 'Copy algorithm'; }, 1400);
        });
      }
    });
  }

  function setLabel(s) {
    return s === 'f2l' ? 'F2L' : s === 'oll' ? 'OLL' : 'PLL';
  }

  function updateChips(player) {
    var wrap = document.getElementById('chips');
    if (!wrap) return;
    var total = player.moves.length;
    wrap.innerHTML = player.moves.map(function (t, i) {
      var cls = 'move-chip';
      if (i < player.index) cls += ' done';
      if (i === player.index && !player.playing) cls += ' active';
      var label = 'Step ' + (i + 1) + ' of ' + total + ': ' + t;
      return '<button class="' + cls + '" data-seek="' + i + '" aria-label="' + esc(label) + '"' +
        (i === player.index ? ' aria-current="step"' : '') + '>' + esc(t) + '</button>';
    }).join('');
    wrap.querySelectorAll('[data-seek]').forEach(function (b) {
      b.addEventListener('click', function () {
        player.pause();
        player.seek(parseInt(this.getAttribute('data-seek'), 10));
      });
    });
  }

  function refreshGridState() {
    // Update learned dots without a full re-render.
    document.querySelectorAll('[data-case]').forEach(function (el) {
      var id = el.getAttribute('data-case');
      var on = !!PERSIST.learned[id];
      el.classList.toggle('learned', on);
      var tag = el.querySelector('.case-learned');
      if (tag) tag.hidden = !on;
    });
  }

  function closeSheet() {
    var sheet = document.getElementById('sheet');
    var wasOpen = sheet.classList.contains('open');
    if (S.player) {
      S.player.stop();
      if (S.player.view && S.player.view.dispose) S.player.view.dispose();
      S.player = null;
    }
    sheet.classList.remove('open');
    document.getElementById('backdrop').classList.remove('open');
    sheet.innerHTML = '';
    sheet.removeAttribute('aria-labelledby');
    sheet.setAttribute('aria-label', 'Case details');
    S.activeCase = null;

    if (!wasOpen) return;

    var appEl = document.querySelector('.app');
    if (appEl) {
      if ('inert' in appEl) appEl.inert = false;
      else appEl.removeAttribute('aria-hidden');
    }
    // Return focus to whatever opened the sheet, if it is still on screen.
    var target = S.lastFocus;
    S.lastFocus = null;
    if (target && document.contains(target) && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  // ---------------------------------------------------------------------------
  // Global events
  // ---------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    var skip = e.target.closest('.skip-link');
    if (skip) {
      e.preventDefault();
      var pageEl = document.getElementById('page');
      document.getElementById('main').scrollTop = 0;
      if (pageEl) pageEl.focus({ preventScroll: true });
      return;
    }

    var t = e.target.closest('[data-nav]');
    if (t) {
      var viaKeyboard = e.detail === 0;
      go(t.getAttribute('data-nav'));
      if (viaKeyboard) {
        var page = document.getElementById('page');
        if (page) page.focus({ preventScroll: true });
      }
      return;
    }

    var card = e.target.closest('[data-case]');
    if (card) { openCase(card.getAttribute('data-case')); return; }

    var grp = e.target.closest('[data-group]');
    if (grp) { S.group = grp.getAttribute('data-group'); render(); return; }

    var stepToggle = e.target.closest('[data-step-toggle]');
    if (stepToggle) {
      var open = stepToggle.parentElement.classList.toggle('open');
      stepToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      return;
    }

    var demo = e.target.closest('[data-demo]');
    if (demo) {
      var token = demo.getAttribute('data-demo');
      if (S.notationPlayer && E.parseMove(token)) {
        // Show the lone move exactly as written: no frame-normalising regrip.
        S.notationPlayer.load(token, 'solved', { normalize: false });
        S.notationPlayer.play();
      }
      return;
    }

    var demoAlg = e.target.closest('[data-demo-alg]');
    if (demoAlg) { openAlgPreview(demoAlg.getAttribute('data-demo-alg')); return; }

    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    if (e.target.id === 'backdrop') { closeSheet(); return; }

    if (e.target.closest('#timer-btn')) { toggleTimer(); return; }
    if (e.target.closest('#scramble-btn')) {
      if (S.practice && S.practice.running) return;
      newScramble();
      return;
    }
  });

  function openAlgPreview(alg) {
    // Show a beginner algorithm in the sheet using a synthetic case.
    var norm = E.normalizeAlg(alg);
    var cube = new E.Cube();
    cube.applyAlg(E.invertAlg(norm));
    BY_ID['__preview'] = {
      id: '__preview', set: 'beginner', label: 'Beginner step', name: '',
      alg: norm, meta: 'The cube starts on the case this algorithm solves',
      net: N.render(cube, {}), thumb: N.renderLL(cube), caseCube: cube
    };
    openCase('__preview');
  }

  var _searchTimer = null;
  document.getElementById('search').addEventListener('input', function () {
    S.q = this.value.trim();
    render();
    clearTimeout(_searchTimer);
    if (!S.q) return;
    _searchTimer = setTimeout(function () {
      var n = document.querySelectorAll('[data-case]').length;
      announce(n ? n + (n === 1 ? ' case matches ' : ' cases match ') + S.q + '.' : 'No cases match ' + S.q + '.');
    }, 350);
  });

  function trapSheetFocus(e) {
    var sheet = document.getElementById('sheet');
    var nodes = sheet.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (!nodes.length) return;
    var first = nodes[0], last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', function (e) {
    var active = document.activeElement;
    var tag = active && active.tagName ? active.tagName : '';
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || !!(active && active.isContentEditable);
    var onControl = /^(BUTTON|A|SUMMARY)$/.test(tag);
    var sheetOpen = document.getElementById('sheet').classList.contains('open');

    if (e.key === 'Escape') {
      if (typing && active.id === 'search' && active.value) {
        active.value = '';
        S.q = '';
        render();
        return;
      }
      if (sheetOpen) closeSheet();
      return;
    }

    // Keep Tab cycling inside the open dialog.
    if (e.key === 'Tab' && sheetOpen) { trapSheetFocus(e); return; }

    if (e.code === 'Space' && !typing && !onControl) {
      if (S.view === 'practice' && !S.q) { e.preventDefault(); toggleTimer(); return; }
      if (S.player) { e.preventDefault(); S.player.toggle(); return; }
    }
    if (S.player && !typing) {
      if (e.key === 'ArrowRight') { e.preventDefault(); S.player.next(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); S.player.seek(Math.max(0, S.player.index - 1)); }
    }
    if (e.key === '/' && !typing && !sheetOpen) {
      e.preventDefault();
      document.getElementById('search').focus();
    }
  });

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  buildCases();
  S.practice = { scramble: E.randomScramble(), running: false, start: 0, tick: null };
  S.quiz = { set: 'all', mode: 'name', streak: 0, best: 0, total: 0, correct: 0, history: {} };

  // Deep links: #/f2l, #/oll, #/pll, #/beginner … so a section can be
  // bookmarked or reopened straight from a phone home screen.
  (function bootRoute() {
    var m = /^#\/([a-z0-9]+)$/.exec(location.hash || '');
    if (m && ROUTES[m[1]]) S.view = m[1];
  })();

  window.addEventListener('hashchange', function () {
    var m = /^#\/([a-z0-9]+)$/.exec(location.hash || '');
    if (m && ROUTES[m[1]] && m[1] !== S.view) go(m[1]);
    if (!m && S.view !== 'home') go('home');
  });

  render();
  S.diag = computeDiagnostics();

  var note = document.getElementById('foot-note');
  if (note) {
    var total = 41 + 57 + 21;
    note.textContent = total + ' cases · 1 file · no account';
  }
})();
