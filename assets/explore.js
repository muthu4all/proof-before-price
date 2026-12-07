/* Proof Before Price · "Run the exam" explorer
   Five fictional bidders build a working preview of one buyer's job (Kestova Group's customs-document check on the
   Explore page; one scenario per industry walkthrough). The buyer's harness marks every preview on the same exam: a
   hidden set (or, with hidden tests off, only the public sample every bidder has already seen). Accuracy, quality and
   metered run cost tick up live; failures cluster by case type. Price stays sealed until the scores lock (proof
   first), or is read first (price first).
   Year-one cost = price + metered run cost x volume + wrong answers x their cost, using each bidder's error rates by
   case type applied to the buyer's real mix of cases. Seeded, deterministic, every number illustrative.
   Scenario data lives in site-src/scenarios/<slug>.json (five case types, five bidders).
   Test hook: window.__pbp = { seek(t), end(), set(selector, value), stats(), st }. */
(function () {
  "use strict";

  /* ---------------- data ---------------- */
  // Scenarios are data: one JSON file per buyer in site-src/scenarios/, embedded in the page by build.py as
  // <script type="application/json" class="pbp-data"> inside the widget. In Node, pass the scenario to solve().
  var SCENARIOS = {};
  var CRIT = [
    { k: "acc", name: "Accuracy on the exam" },
    { k: "qual", name: "Quality rubric" },
    { k: "run", name: "Metered run cost" },
    { k: "wrong", name: "Cost of wrong answers" },
    { k: "price", name: "Price" }
  ];
  var VOLS = [5000, 10000, 20000, 50000, 100000, 200000, 500000];

  /* ---------------- helpers ---------------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function int(n) { return Math.round(n).toLocaleString("en-US"); }
  function usd(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function usdk(n) {
    var a = Math.abs(n);
    if (a >= 1e6) return "$" + (a / 1e6).toFixed(a >= 1e7 ? 0 : 2).replace(/0$/, "").replace(/\.$/, "") + "M";
    if (a >= 1e3) return "$" + Math.round(a / 1e3) + "k";
    return "$" + Math.round(a);
  }
  function pct(x) { return Math.round(x * 100) + "%"; }
  // which gate a result missed, in words: "below the 70% gate", "over the run-cost gate", "over the 48-hour box"
  function gateMiss(S, ev) {
    if (!ev.gates.acc) return "below the " + pct(S.gateAcc) + " gate";
    if (!ev.gates.run) return "over the run-cost gate";
    if (!ev.gates.time) return "over the " + S.hours + "-hour box";
    return "";
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /* ---------------- the engine (pure) ---------------- */
  // one exam set: cases in type order; each case knows its type and whether it holds a real problem
  function buildSet(S, hidden) {
    var cases = [], blocks = [];
    S.types.forEach(function (T, ti) {
      var n = hidden ? T.hid : T.pub, p = hidden ? T.hidP : T.pubP, r = rng(S.seed + ti * 101 + (hidden ? 7 : 3));
      var flags = [];
      for (var i = 0; i < n; i++) flags.push(i < p);
      for (i = n - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), tmp = flags[i]; flags[i] = flags[j]; flags[j] = tmp; }
      blocks.push({ ti: ti, start: cases.length, n: n });
      flags.forEach(function (f) { cases.push({ ti: ti, prob: f }); });
    });
    return { cases: cases, blocks: blocks, N: cases.length, hidden: hidden };
  }
  // one bidder on one set: which cases it gets wrong, quality and cost per case, and the summary numbers
  function runBidder(S, set, B, bi) {
    var correct = set.hidden ? B.H : B.P, q = set.hidden ? B.qH : B.qP;
    var ok = new Array(set.N), qual = new Array(set.N), cost = new Array(set.N);
    var by = S.types.map(function () { return { n: 0, wrong: 0, miss: 0, ff: 0, prob: 0 }; });
    set.blocks.forEach(function (bl) {
      var r = rng(S.seed * 31 + bi * 977 + bl.ti * 53 + (set.hidden ? 11 : 5));
      var idx = [], w = [];
      for (var k = 0; k < bl.n; k++) { idx.push(bl.start + k); w.push(set.cases[bl.start + k].prob ? B.bias : 1); }
      var wrong = Math.max(0, bl.n - correct[bl.ti]), pickd = {};
      for (var m = 0; m < wrong; m++) {           // weighted sampling without replacement
        var s = 0, j; for (j = 0; j < idx.length; j++) if (!pickd[j]) s += w[j];
        var x = r() * s;
        for (j = 0; j < idx.length; j++) { if (pickd[j]) continue; x -= w[j]; if (x <= 0) break; }
        if (j >= idx.length) { for (j = idx.length - 1; pickd[j]; j--); }
        pickd[j] = true;
      }
      for (k = 0; k < bl.n; k++) {
        var ci = idx[k], c = set.cases[ci], good = !pickd[k];
        ok[ci] = good;
        var d = by[bl.ti]; d.n++; if (c.prob) d.prob++;
        if (!good) { d.wrong++; if (c.prob) d.miss++; else d.ff++; }
        cost[ci] = B.cost[bl.ti] * (0.8 + 0.4 * r());
        qual[ci] = q + (good ? 0.6 : -2.2) + (r() - 0.5) * 1.6;
      }
    });
    // shift per-case quality so the mean is exactly the rubric score
    var qs = 0; qual.forEach(function (v) { qs += v; }); var shift = q - qs / set.N;
    qual = qual.map(function (v) { return v + shift; });
    var cs = 0; cost.forEach(function (v) { cs += v; });
    var nOk = 0; ok.forEach(function (v) { if (v) nOk++; });
    return { ok: ok, qual: qual, cost: cost, by: by, acc: nOk / set.N, nOk: nOk, q: q, run1k: cs / set.N * 1000 };
  }
  // what a result means for a year of the buyer's real cases
  function production(S, res, B) {
    var miss = 0, ff = 0, run = 0;
    S.types.forEach(function (T, ti) {
      var d = res.by[ti];
      var mr = d.prob ? d.miss / d.prob : 0, fr = (d.n - d.prob) ? d.ff / (d.n - d.prob) : 0;
      miss += T.mix * T.prob * mr; ff += T.mix * (1 - T.prob) * fr; run += T.mix * B.cost[ti];
    });
    return { miss1k: miss * 1000, ff1k: ff * 1000, run1k: run * 1000 };
  }
  function evaluate(S, cfg, res, B) {
    var P = production(S, res, B), c = cfg.miss;
    var wrong1k = P.miss1k * c + P.ff1k * S.ffCost;
    var wcap = S.wrongScale[0] * c + S.wrongScale[1] * S.ffCost;
    var s = {
      acc: res.acc < S.gateAcc ? 0 : clamp01((res.acc - S.gateAcc) / (1 - S.gateAcc)) * 100,
      qual: res.q * 10,
      run: clamp01(1 - res.run1k / S.runScale) * 100,
      wrong: clamp01(1 - wrong1k / wcap) * 100,
      price: clamp01(1 - B.price / S.priceScale) * 100
    };
    var ws = 0, tot = 0;
    CRIT.forEach(function (k) { ws += cfg.w[k.k]; tot += cfg.w[k.k] * s[k.k]; });
    var gates = { acc: res.acc >= S.gateAcc, run: res.run1k <= S.gateRun, time: B.hrs <= S.hours };
    var v = cfg.vol / 1000;
    var y1 = { price: B.price, run: P.run1k * v, miss: P.miss1k * c * v, ff: P.ff1k * S.ffCost * v };
    y1.wrong = y1.miss + y1.ff; y1.total = y1.price + y1.run + y1.wrong;
    return { s: s, score: ws ? tot / ws : 0, gates: gates, pass: gates.acc && gates.run && gates.time, P: P, wrong1k: wrong1k, y1: y1,
             misses: P.miss1k * v, ffs: P.ff1k * v };
  }
  function rankOrder(S, ev, mode) {
    var ids = S.bidders.map(function (b, i) { return i; });
    if (mode === "price") return ids.sort(function (a, b) { return S.bidders[a].price - S.bidders[b].price; });
    return ids.sort(function (a, b) {
      if (ev[a].pass !== ev[b].pass) return ev[a].pass ? -1 : 1;
      return ev[b].score - ev[a].score;
    });
  }
  function solve(S, cfg) {
    var sets = { hid: buildSet(S, true), pub: buildSet(S, false) }, out = { sets: sets };
    ["hid", "pub"].forEach(function (k) {
      out[k] = S.bidders.map(function (B, bi) { var r = runBidder(S, sets[k], B, bi); r.ev = evaluate(S, cfg, r, B); return r; });
    });
    var key = cfg.hidden ? "hid" : "pub";
    out.cur = out[key]; out.set = sets[key];
    out.order = { proof: rankOrder(S, out.cur.map(function (r) { return r.ev; }), "proof"), price: rankOrder(S, null, "price") };
    return out;
  }

  var ENGINE = { SCENARIOS: SCENARIOS, CRIT: CRIT, solve: solve };
  if (typeof module !== "undefined" && module.exports) { module.exports = ENGINE; }
  if (typeof document === "undefined") return;
  window.__pbpEngine = ENGINE;

  /* ---------------- page ---------------- */
  var root = document.getElementById("pbp-ex");
  if (!root) return;
  var el = function (s) { return root.querySelector(s); };
  var dataEl = root.querySelector("script.pbp-data");
  var S = dataEl ? JSON.parse(dataEl.textContent) : SCENARIOS[root.getAttribute("data-scenario")];
  if (!S) return;
  var D = S.defaults || {}, U = S.units || "cases";
  if (D.vols) VOLS = D.vols;
  var NB = S.bidders.length;
  var reduced = false;
  try { reduced = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var st = { rank: "proof", hidden: true, miss: D.miss || 250, vol: D.vol || 20000,
             w: D.w ? JSON.parse(JSON.stringify(D.w)) : { acc: 30, qual: 15, run: 10, wrong: 25, price: 20 },
             t: 0, started: false, done: false };
  var R = null;                       // solved results
  var canvas = el("canvas"), G = null, C = null;
  var SPAN = { hid: 14, pub: 6 }, LOCK = 0.8, OPEN = 1.0, MOVE = 1.0, HOLD = 0.6;
  function runSpan() { return st.hidden ? SPAN.hid : SPAN.pub; }
  function tEnd() { return runSpan() + LOCK + OPEN + MOVE + HOLD; }

  function colors() {
    if (window.PBP && PBP.colors) return PBP.colors();
    var cs = getComputedStyle(document.documentElement), o = {};
    ["paper", "sheet", "sheet-2", "rule", "rule-2", "ink", "ink-2", "proof", "proof-soft", "price", "amber", "amber-soft", "amber-ink", "gray", "gray-soft", "red", "red-soft"].forEach(function (k) {
      o[k.replace(/-(\w)/g, function (_, c) { return c.toUpperCase(); })] = cs.getPropertyValue("--" + k).trim();
    });
    o.serif = '"Fraunces", Georgia, serif'; o.sans = '"Public Sans", system-ui, sans-serif'; o.mono = '"JetBrains Mono", ui-monospace, monospace';
    return o;
  }

  function solveNow() { R = solve(S, { miss: st.miss, vol: st.vol, w: st.w, hidden: st.hidden }); }

  /* ----- timeline ----- */
  function phase() {
    var span = runSpan(), t = st.started ? st.t : 0;
    var k = st.started ? Math.min(R.set.N, Math.floor(t / span * R.set.N + 1e-9)) : 0;
    if (st.done || t >= tEnd()) k = R.set.N;
    var after = t - span;
    return {
      k: k,
      locked: st.started && after >= LOCK * 0.5,
      open: st.rank === "price" ? 1 : (st.started ? clamp01((after - LOCK) / OPEN) : 0),
      move: st.started ? clamp01((after - LOCK - OPEN) / MOVE) : 0,
      final: st.started && after >= LOCK + OPEN + MOVE
    };
  }
  // live numbers for one bidder after k cases
  function live(bi, k) {
    var r = R.cur[bi], n = 0, q = 0, c = 0;
    for (var i = 0; i < k; i++) { if (r.ok[i]) n++; q += r.qual[i]; c += r.cost[i]; }
    return { k: k, acc: k ? n / k : 0, q: k ? q / k : 0, spent: c, run1k: k ? c / k * 1000 : 0 };
  }

  /* ----- lane order with a tween ----- */
  var bidOrder = S.bidders.map(function (b, i) { return i; });
  var tween = null;            // { from: slots[], t0 }
  function slotsFor(ord) { var s = []; ord.forEach(function (b, pos) { s[b] = pos; }); return s; }
  function targetSlots(ph) {
    if (st.rank === "price") return slotsFor(R.order.price);
    if (!st.started || !ph.locked) return slotsFor(bidOrder);
    var a = slotsFor(bidOrder), b = slotsFor(R.order.proof), u = ease(ph.move);
    return a.map(function (v, i) { return v + (b[i] - v) * u; });
  }
  var shown = null;
  function currentSlots(ph) {
    var tgt = targetSlots(ph);
    if (tween) {
      var u = clamp01((performance.now() - tween.t0) / 600);
      if (u >= 1 || reduced) tween = null;
      else { var e = ease(u); return tween.from.map(function (v, i) { return v + (tgt[i] - v) * e; }); }
    }
    return tgt;
  }
  function startTween() {
    if (reduced || !shown) return;
    tween = { from: shown.slice(), t0: performance.now() };
    (function tick() { draw(); if (tween) requestAnimationFrame(tick); })();
  }

  /* ----- layout ----- */
  function fitCanvas(h) {
    var w = canvas.parentNode.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function layout(forceNar) {
    C = colors();
    var w = canvas.parentNode.clientWidth, nar = forceNar || w < 720, set = R.set;
    var ctx = canvas.getContext("2d");
    var rows = nar ? 6 : 5, gap = nar ? 9 : 14, fs = 14;
    ctx.font = "600 " + fs + "px " + C.sans;
    var labs = S.types.map(function (T) { var s = nar ? T.short : (T.label || T.name); return { s: s, w: ctx.measureText(s).width }; });
    var cols = set.blocks.map(function (b) { return Math.ceil(b.n / rows); });
    var L = { nar: nar, rows: rows };
    var gx0, gAvail;
    if (!nar) { L.left = 236; L.right = 290; gx0 = L.left + 10; gAvail = w - L.left - 10 - L.right - 14; }
    else { gx0 = 18; gAvail = w - 28; }
    var pitch = 16;
    function total(p) { var s = 0; cols.forEach(function (c, i) { s += Math.max(c * p - Math.max(1, p * 0.16), labs[i].w); }); return s + gap * (cols.length - 1); }
    while (pitch > 4 && total(pitch) > gAvail) pitch -= 0.25;
    if (!nar && pitch < 9.5) return layout(true);   // too cramped side by side: stack each lane
    var cg = Math.max(1, Math.round(pitch * 0.16)), cell = pitch - cg;
    var x = gx0 + (nar ? Math.max(0, (gAvail - total(pitch)) / 2) : 0);
    L.blocks = set.blocks.map(function (b, i) {
      var bw = cols[i] * pitch - cg, slot = Math.max(bw, labs[i].w), o = { x: x, w: bw, slot: slot, cols: cols[i], lab: labs[i].s, start: b.start, n: b.n };
      x += slot + gap; return o;
    });
    L.gridR = x - gap; L.pitch = pitch; L.cell = cell; L.gx0 = gx0;
    L.gridH = rows * pitch - cg;
    if (!nar) {
      L.head = 64; L.labY = L.head + 22; L.lane0 = L.head + 40;
      L.laneH = Math.max(80, L.gridH + 34); L.foot = 62;
    } else {
      L.head = 98; L.labY = L.head + 18; L.lane0 = L.head + 34;
      L.laneH = 32 + L.gridH + 42; L.foot = 112;
    }
    if (nar) {           // how many rows the footer pills need at this width
      ctx.font = "600 14px " + C.sans;
      var fx = 14, rows2 = 1;
      pills(true).forEach(function (s) { var pw = ctx.measureText(s).width + 22; if (fx + pw > w - 8) { rows2++; fx = 14; } fx += pw + 16; });
      L.foot = 22 + 40 * rows2 + 26;
    }
    L.h = L.lane0 + NB * L.laneH + 8 + L.foot;
    G = fitCanvas(L.h); G.L = L;
  }
  function cellXY(L, i) {
    for (var b = 0; b < L.blocks.length; b++) {
      var B = L.blocks[b];
      if (i < B.start + B.n) { var j = i - B.start, col = Math.floor(j / L.rows), row = j % L.rows; return [B.x + col * L.pitch, row * L.pitch]; }
    }
    return [0, 0];
  }

  /* ----- drawing ----- */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function text(ctx, s, x, y, size, color, weight, align, font) {
    ctx.font = (weight || 600) + " " + size + "px " + (font || C.sans); ctx.fillStyle = color;
    ctx.textAlign = align || "left"; ctx.textBaseline = "middle"; ctx.fillText(s, x, y);
    return ctx.measureText(s).width;
  }
  function fitText(ctx, s, x, y, size, maxW, color, weight) {
    var f = size;
    do { ctx.font = weight + " " + f + "px " + C.sans; if (ctx.measureText(s).width <= maxW) break; f -= 0.5; } while (f > 12);
    return text(ctx, s, x, y, f, color, weight, "left");
  }
  function lockGlyph(ctx, x, y, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + 6, y - 3, 4.2, Math.PI, 0); ctx.stroke();
    rr(ctx, x, y - 2, 12, 10, 2); ctx.fill(); ctx.restore();
  }
  function envelope(ctx, x, y, w, h, open, priceText) {
    // sealed envelope that opens to show the price
    ctx.save();
    ctx.fillStyle = C.sheet; ctx.strokeStyle = C.price; ctx.lineWidth = 1.5;
    rr(ctx, x, y, w, h, 6); ctx.fill(); ctx.stroke();
    if (open < 1) {
      ctx.globalAlpha = 1 - open;
      ctx.beginPath(); ctx.moveTo(x + 2, y + 3); ctx.lineTo(x + w / 2, y + h * 0.58); ctx.lineTo(x + w - 2, y + 3); ctx.stroke();
      ctx.fillStyle = C.price; ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.58, 6, 0, Math.PI * 2); ctx.fill();
      text(ctx, "sealed", x + w / 2, y + h - 10, 14, C.price, 600, "center", C.mono);
    }
    if (open > 0) { ctx.globalAlpha = open; text(ctx, priceText, x + w / 2, y + h / 2 + 1, 18, C.ink, 700, "center", C.mono); }
    ctx.restore();
  }

  function draw() {
    if (!G) layout();
    var ctx = G.ctx, W = G.w, L = G.L, nar = L.nar, ph = phase();
    ctx.clearRect(0, 0, W, G.h);
    var slots = currentSlots(ph); shown = slots;
    var set = R.set, k = ph.k, curType = k > 0 && k < set.N ? S.types[set.cases[k].ti] : null;

    // header: the buyer's harness (green)
    var hh = nar ? 84 : 48;
    ctx.fillStyle = C.proofSoft; rr(ctx, 1, 4, W - 2, hh, 10); ctx.fill();
    ctx.strokeStyle = C.proof; ctx.lineWidth = 1.5; ctx.stroke();
    var examTxt = (st.hidden ? "hidden test set · " + set.N + " cases nobody has seen" : "public sample only · " + set.N + " cases every bidder has seen");
    var stat;
    if (!st.started) stat = st.rank === "price" ? "Prices open from the start" : "Weights frozen before bids";
    else if (ph.locked) stat = "Scores locked";
    else stat = "Case " + Math.min(k + 1, set.N) + " of " + set.N + (curType ? " · " + (nar ? curType.short : curType.name) : "");
    if (!nar) {
      var tw = text(ctx, "Buyer's harness", 18, 4 + hh / 2, 17, C.proof, 700);
      text(ctx, "· " + examTxt, 18 + tw + 8, 4 + hh / 2, 16, st.hidden ? C.ink : C.red, 550);
      var sx = W - 18;
      if (ph.locked) { var lw = text(ctx, stat, sx, 4 + hh / 2, 16, C.proof, 700, "right", C.mono); lockGlyph(ctx, sx - lw - 20, 4 + hh / 2 + 1, C.proof); }
      else text(ctx, stat, sx, 4 + hh / 2, 16, C.ink, 600, "right", C.mono);
    } else {
      text(ctx, "Buyer's harness", 14, 24, 16, C.proof, 700);
      text(ctx, st.hidden ? "hidden set · " + set.N + " unseen cases" : "public sample only · " + set.N + " cases", 14, 47, 14.5, st.hidden ? C.ink : C.red, 550);
      var sw2 = text(ctx, stat, ph.locked ? 34 : 14, 69, 14, ph.locked ? C.proof : C.ink2, 650, "left", C.mono);
      if (ph.locked) lockGlyph(ctx, 14, 70, C.proof);
    }

    // case-type labels above the grid
    L.blocks.forEach(function (B, bi) {
      var active = curType && set.blocks[bi].ti === S.types.indexOf(curType);
      text(ctx, B.lab, B.x, L.labY, 14, active ? C.ink : C.ink2, active ? 700 : 600, "left");
    });

    // lanes
    var ordNow = st.rank === "price" ? R.order.price : R.order.proof;
    for (var bi = 0; bi < NB; bi++) drawLane(ctx, bi, slots[bi], ph, ordNow);

    // footer: what happens next, unchanged (gray)
    drawFoot(ctx, ph);

    // still frame before Play
    if (!st.started) {
      var msg1 = "Press Play to run the exam", msg2 = "5 previews · " + set.N + (st.hidden ? " hidden cases" : " public cases") + (st.rank === "price" ? " · prices already open" : " · prices sealed");
      var bw = nar ? W - 30 : 520, bh = nar ? 66 : 64, bx = (W - bw) / 2, by = L.lane0 + NB * L.laneH / 2 - bh / 2;
      ctx.save(); ctx.globalAlpha = 0.96; ctx.fillStyle = C.sheet; rr(ctx, bx, by, bw, bh, 12); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = C.ink2; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
      text(ctx, msg1, W / 2, by + 22, nar ? 17 : 19, C.ink, 700, "center", C.serif);
      text(ctx, msg2, W / 2, by + 46, nar ? 14 : 15, C.ink2, 550, "center");
    }
  }

  function drawLane(ctx, bi, slot, ph, ordNow) {
    var L = G.L, W = G.w, nar = L.nar, B = S.bidders[bi], r = R.cur[bi], ev = r.ev, set = R.set;
    var y = L.lane0 + slot * L.laneH, h = L.laneH - 10, k = ph.k, lv = live(bi, k);
    var rankPos = ordNow.indexOf(bi), showRank = st.rank === "price" || ph.locked;
    var done = ph.final || (st.rank === "price" && k >= set.N && st.started);
    var winner = done && rankPos === 0;
    // lane card
    var bg = C.sheet;
    if (winner) bg = (st.rank === "proof" || ev.pass) ? C.proofSoft : C.redSoft;
    ctx.fillStyle = bg; rr(ctx, 1, y, W - 2, h, 10); ctx.fill();
    ctx.strokeStyle = winner ? (bg === C.redSoft ? C.red : C.proof) : C.rule; ctx.lineWidth = winner ? 2 : 1.5; ctx.stroke();
    // amber strip: the bidder's preview is the AI part
    ctx.fillStyle = C.amber; rr(ctx, 1, y, 7, h, 3); ctx.fill();

    var out = st.rank === "proof" && ph.locked && !ev.pass;
    var gridTop, nameY;
    // rank badge
    var bx = nar ? 26 : 32, byc = nar ? y + 17 : y + h / 2;
    ctx.beginPath(); ctx.arc(bx, byc, nar ? 13 : 16, 0, Math.PI * 2);
    ctx.fillStyle = out ? C.red : (showRank ? C.ink : C.sheet2); ctx.fill();
    if (!showRank) { ctx.strokeStyle = C.ink2; ctx.lineWidth = 1.5; ctx.stroke(); }
    var badge = out ? "out" : (showRank ? String(rankPos + 1) : B.id);
    text(ctx, badge, bx, byc + 1, out ? 13.5 : (nar ? 15 : 17), showRank || out ? C.sheet : C.ink, 700, "center", C.mono);

    if (!nar) {
      text(ctx, "Bidder " + B.id + (B.compiled ? " · compile-once" : (B.demo ? "" : "")), 60, y + h / 2 - 22, 14, C.amberInk, 650);
      fitText(ctx, B.name, 60, y + h / 2, 17, L.left - 62, C.ink, 700);
      var sub = out ? gateMiss(S, ev) : (st.rank === "price" && done && !ev.pass ? "missed: " + gateMiss(S, ev).replace(/^(below|over) the /, "") : "agent-built preview");
      text(ctx, sub, 60, y + h / 2 + 21, 14, out || (st.rank === "price" && done && !ev.pass) ? C.red : C.ink2, 550);
      gridTop = y + (h - L.gridH) / 2;
    } else {
      fitText(ctx, B.id + " · " + B.name, 46, y + 17, 15.5, W - 46 - 90, C.ink, 700);
      gridTop = y + 32;
    }
    // the answer sheet
    for (var i = 0; i < set.N; i++) {
      var p = cellXY(L, i), cx = p[0], cy = gridTop + p[1];
      if (i < k) ctx.fillStyle = r.ok[i] ? C.proof : C.red;
      else ctx.fillStyle = C.sheet2;
      ctx.fillRect(cx, cy, L.cell, L.cell);
      if (i >= k) { ctx.strokeStyle = C.rule; ctx.lineWidth = 1; ctx.strokeRect(cx + 0.5, cy + 0.5, L.cell - 1, L.cell - 1); }
    }
    if (st.started && k < set.N) {      // the harness cursor
      var pc = cellXY(L, k); ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
      ctx.strokeRect(pc[0] - 1.5, gridTop + pc[1] - 1.5, L.cell + 3, L.cell + 3);
    }
    // live numbers
    var accCol = !k ? C.ink2 : (lv.acc < S.gateAcc ? C.red : C.proof);
    var accTxt = k ? pct(lv.acc) : "–", qTxt = k ? lv.q.toFixed(1) : "–", runTxt = k ? usd(lv.run1k) : "–";
    if (!nar) {
      var sx = W - L.right + 4;
      text(ctx, accTxt, sx, y + h / 2 - 12, 26, accCol, 700, "left", C.mono);
      text(ctx, "accuracy", sx, y + h / 2 + 14, 14, C.ink2, 550);
      var sx2 = sx + 92;
      text(ctx, "Q " + qTxt, sx2, y + h / 2 - 12, 16, C.ink, 650, "left", C.mono);
      text(ctx, runTxt + "/1k", sx2, y + h / 2 + 14, 15, C.amberInk, 650, "left", C.mono);
      envelope(ctx, W - 98, y + h / 2 - 24, 86, 48, ph.open, usdk(B.price));
    } else {
      var ly = gridTop + L.gridH + 18;
      var x0 = 18;
      x0 += text(ctx, accTxt, x0, ly, 17, accCol, 700, "left", C.mono) + 6;
      x0 += text(ctx, "acc", x0, ly, 14, C.ink2, 550) + 14;
      x0 += text(ctx, "Q " + qTxt, x0, ly, 15, C.ink, 650, "left", C.mono) + 14;
      text(ctx, runTxt + "/1k", x0, ly, 15, C.amberInk, 650, "left", C.mono);
      // price chip, top right
      var pw = 70, px = W - pw - 10, py = y + 5;
      ctx.save(); ctx.fillStyle = C.sheet; ctx.strokeStyle = C.price; ctx.lineWidth = 1.5; rr(ctx, px, py, pw, 24, 6); ctx.fill(); ctx.stroke(); ctx.restore();
      if (ph.open < 1) { ctx.save(); ctx.globalAlpha = 1 - ph.open; text(ctx, "sealed", px + pw / 2, py + 13, 14, C.price, 600, "center", C.mono); ctx.restore(); }
      if (ph.open > 0) { ctx.save(); ctx.globalAlpha = ph.open; text(ctx, usdk(B.price), px + pw / 2, py + 13, 15, C.ink, 700, "center", C.mono); ctx.restore(); }
      if (out) text(ctx, !ev.gates.acc ? "below gate" : (!ev.gates.run ? "run cost" : "too slow"), W - 12, ly, 14, C.red, 700, "right");
    }
  }

  function pills(nar, award) {
    var items = nar ? ["Shortlist", "Contract", "PO", "Onboarding"] : ["Shortlist and references", "Contract", "Purchase order", "Vendor onboarding"];
    return items;
  }
  function pill(ctx, s, x, cy, fs, pad, fill, stroke, ink) {
    ctx.font = "600 " + fs + "px " + C.sans;
    var w = ctx.measureText(s).width + pad * 2;
    ctx.fillStyle = fill; rr(ctx, x, cy - 15, w, 30, 15); ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, s, x + w / 2, cy + 1, fs, ink, 600, "center");
    return w;
  }
  function drawFoot(ctx, ph) {
    var L = G.L, W = G.w, nar = L.nar, y = L.lane0 + NB * L.laneH + 8;
    var award = ph.final && st.rank === "proof", items = pills(nar), fs = nar ? 14 : 15, pad = nar ? 11 : 13, gp = nar ? 16 : 24;
    var x = nar ? 14 : 18, cy = nar ? y + 22 : y + 32;
    if (award) {
      x += pill(ctx, "Award record", x, cy, fs, pad, C.proofSoft, C.proof, C.proof) + gp;
      arrowTo(ctx, x - gp + 3, cy, x - 4, cy, C.ink2);
    }
    x += text(ctx, award ? "then, unchanged:" : "Then, unchanged:", x, cy, fs, C.ink2, 600) + 14;
    if (nar) { x = 14; cy += 40; }
    items.forEach(function (s, i) {
      ctx.font = "600 " + fs + "px " + C.sans;
      var pw = ctx.measureText(s).width + pad * 2;
      if (nar && x + pw > W - 8) { x = 14; cy += 40; }
      x += pill(ctx, s, x, cy, fs, pad, C.graySoft, C.gray, C.ink2) + gp;
      var nw = i < items.length - 1 ? ctx.measureText(items[i + 1]).width + pad * 2 : 0;
      if (i < items.length - 1 && !(nar && x + nw > W - 8)) arrowTo(ctx, x - gp + 2, cy, x - 3, cy, C.gray);
    });
    return cy - y + 22;
  }
  function arrowTo(ctx, x1, y1, x2, y2, col) {
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - 5, y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 6, y2 - 4); ctx.lineTo(x2 - 6, y2 + 4); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  /* ---------------- HTML outputs ---------------- */
  var lastKey = "";
  var outBoard = el("#ex-board tbody"), outFail = el("#ex-fail tbody"), outYear = el("#ex-year"), outTake = el("#ex-take"),
      outRuns = el("#ex-runs tbody"), outCap = el("#ex-cap"), outYearNote = el("#ex-year-note");
  function gateCell(ev, r, locked) {
    if (!locked) return '<td class="hide-sm">–</td>';
    var g = [];
    g.push(ev.gates.acc ? '<span class="ok">Accuracy ✓</span>' : '<span class="bad">Accuracy ✗</span>');
    g.push(ev.gates.run ? '<span class="ok">Run cost ✓</span>' : '<span class="bad">Run cost ✗</span>');
    g.push(ev.gates.time ? '<span class="ok">' + S.hours + ' h ✓</span>' : '<span class="bad">' + S.hours + ' h ✗</span>');
    return '<td class="hide-sm ex-gates">' + g.join("<br>") + "</td>";
  }
  function panels() {
    var ph = phase(), key = [st.rank, st.hidden, ph.k, ph.locked ? 1 : 0, ph.open >= 1 ? 1 : 0, ph.final ? 1 : 0, st.started ? 1 : 0, st.miss, st.vol, JSON.stringify(st.w)].join("|");
    if (key === lastKey) return; lastKey = key;
    var ord = st.rank === "price" ? R.order.price : (ph.locked ? R.order.proof : bidOrder);
    var showRank = st.rank === "price" || ph.locked, priceOpen = st.rank === "price" || ph.open >= 1;
    // scoreboard
    outBoard.innerHTML = ord.map(function (bi, pos) {
      var B = S.bidders[bi], r = R.cur[bi], ev = r.ev, lv = live(bi, ph.k);
      var cls = [];
      if (ph.final || (st.rank === "price" && ph.k >= R.set.N && st.started)) { if (pos === 0) cls.push(st.rank === "price" && !ev.pass ? "ex-lose" : "win"); }
      if (ph.locked && !ev.pass && st.rank === "proof") cls.push("out");
      var rank = showRank ? (st.rank === "proof" && !ev.pass ? '<span class="bad">out</span>' : String(pos + 1)) : "–";
      var acc = ph.k ? pct(lv.acc) : "–";
      return '<tr class="' + cls.join(" ") + '"><td class="n">' + rank + "</td>" +
        '<td><b>' + B.id + " · " + B.name + "</b>" + (B.compiled ? '<br><span class="muted hide-sm">compile-once preview</span>' : "") + "</td>" +
        '<td class="n' + (ph.k && lv.acc < S.gateAcc ? " gate" : "") + '">' + acc + "</td>" +
        '<td class="n hide-sm">' + (ph.k ? lv.q.toFixed(1) : "–") + "</td>" +
        '<td class="n hide-sm">' + (ph.k ? usd(lv.run1k) : "–") + "</td>" +
        '<td class="n hide-sm">' + (ph.locked ? ev.P.miss1k.toFixed(1) + " / " + ev.P.ff1k.toFixed(0) : "–") + "</td>" +
        gateCell(ev, r, ph.locked) +
        '<td class="n">' + (ph.locked ? ev.score.toFixed(1) : "–") + "</td>" +
        '<td class="n price">' + (priceOpen ? usdk(B.price) : "sealed") + "</td></tr>";
    }).join("");
    // failures by case type
    outFail.innerHTML = bidOrder.map(function (bi) {
      var B = S.bidders[bi], r = R.cur[bi], cells = "";
      R.set.blocks.forEach(function (bl) {
        var n = 0, w = 0;
        for (var i = bl.start; i < Math.min(bl.start + bl.n, ph.k); i++) { n++; if (!r.ok[i]) w++; }
        var share = n ? w / n : 0, lvl = !n ? "" : (share === 0 ? " f0" : share < 0.15 ? " f1" : share < 0.35 ? " f2" : " f3");
        cells += '<td class="n' + lvl + '">' + (n ? w + "/" + n : "–") + "</td>";
      });
      return '<tr><td><b>' + B.id + '</b><span class="hide-sm"> · ' + B.name + "</span></td>" + cells + "</tr>";
    }).join("");
    // year-one cost
    yearPanel(ph);
    // caption with the live state (for screen readers too)
    outCap.textContent = captionText(ph);
    outTake.innerHTML = takeaway(ph);
  }
  function yearPanel(ph) {
    var locked = ph.final || (st.rank === "price" && ph.k >= R.set.N && st.started);
    var rows = S.bidders.map(function (B, bi) { return { bi: bi, B: B, y: R.cur[bi].ev.y1, real: R.hid[bi].ev.y1 }; });
    if (!locked) {
      var maxp = Math.max.apply(null, S.bidders.map(function (b) { return b.price; }));
      rows.sort(function (a, b) { return a.B.price - b.B.price; });
      outYear.innerHTML = rows.map(function (o) {
        var showP = st.rank === "price" || ph.open >= 1;
        return '<div class="ex-yr"><div class="nm"><b>' + o.B.id + "</b> " + o.B.name + '</div><div class="bar">' +
          (showP ? '<i class="p" style="width:' + (o.B.price / maxp * 30).toFixed(2) + '%"></i>' : '<i class="sealed" style="width:30%"></i>') +
          '</div><div class="tot num">' + (showP ? usdk(o.B.price) : "sealed") + "</div></div>";
      }).join("");
      outYearNote.textContent = "Before the exam, all you have is the price" + (st.rank === "price" ? "." : ", and here it's sealed.") + " Run cost and wrong answers appear when the scores lock.";
      return;
    }
    var max = 0;
    rows.forEach(function (o) { max = Math.max(max, o.y.total, st.hidden ? 0 : o.real.total); });
    rows.sort(function (a, b) { return a.y.total - b.y.total; });
    var cheapest = R.order.price[0];
    outYear.innerHTML = rows.map(function (o) {
      var y = o.y, f = function (v) { return (v / max * 100).toFixed(2) + "%"; };
      var mark = !st.hidden ? '<b class="real" style="left:' + f(o.real.total) + '" title="hidden set"></b>' : "";
      return '<div class="ex-yr' + (o.bi === cheapest ? " cheap" : "") + '"><div class="nm"><b>' + o.B.id + "</b> " + o.B.name +
        (o.bi === cheapest ? ' <span class="tagc">cheapest bid</span>' : "") + '</div><div class="bar">' +
        '<i class="p" style="width:' + f(y.price) + '"></i><i class="r" style="width:' + f(y.run) + '"></i><i class="w" style="width:' + f(y.wrong) + '"></i>' + mark +
        '</div><div class="tot num">' + usdk(y.total) + (!st.hidden ? '<span class="realt">hidden set: ' + usdk(o.real.total) + "</span>" : "") + "</div>" +
        '<div class="brk">' + usdk(y.price) + " price + " + usdk(y.run) + " to run + " + usdk(y.wrong) + " in wrong answers (" + int(R.cur[o.bi].ev.misses) + " missed problems, " + int(R.cur[o.bi].ev.ffs) + " false flags)</div></div>";
    }).join("");
    outYearNote.textContent = (st.hidden ? "From the hidden set's error rates by case type, applied to " : "From the public sample only (the marker shows what the hidden set says), applied to ") +
      int(st.vol) + " real " + U + " a year at " + usd(st.miss) + " per missed problem and " + usd(S.ffCost) + " per false flag. Illustrative.";
  }
  function name(bi) { var B = S.bidders[bi]; return B.name + " (Bidder " + B.id + ")"; }
  function captionText(ph) {
    var set = R.set;
    if (!st.started) return "Before Play: five bidders, " + set.N + (st.hidden ? " hidden" : " public") + " cases, no marks yet. " + (st.rank === "price" ? "Prices are open and the lanes are sorted cheapest first." : "Prices are sealed.");
    var parts = S.bidders.map(function (B, bi) { var lv = live(bi, ph.k); return B.id + " " + (ph.k ? pct(lv.acc) : "no marks"); });
    var s = (ph.locked ? "Scores locked. Accuracy: " : "Marked " + ph.k + " of " + set.N + " cases. Accuracy so far: ") + parts.join(", ") + ".";
    if (ph.final) {
      var ord = st.rank === "price" ? R.order.price : R.order.proof;
      s += " Ranking (" + (st.rank === "price" ? "price first" : "proof first") + "): " + ord.map(function (bi, i) { var ev = R.cur[bi].ev; return (i + 1) + ". " + S.bidders[bi].name + (st.rank === "proof" && !ev.pass ? " (out, " + gateMiss(S, ev) + ")" : ""); }).join(", ") + ".";
    }
    return s;
  }
  function takeaway(ph) {
    var done = ph.final || (st.rank === "price" && ph.k >= R.set.N && st.started);
    if (!st.started) return st.rank === "price" ? "Five prices, already open. Press Play to see what each one buys." : "Five bids, five sealed prices, one exam the bidders haven't seen. Press Play.";
    if (!done) return "Watch where the red marks cluster: that's each preview's weak spot, by case type.";
    var cur = R.cur, cheap = R.order.price[0], cy = cur[cheap].ev.y1.total, rcy = R.hid[cheap].ev.y1.total;
    var ord = st.rank === "price" ? R.order.price : R.order.proof, w = ord[0], we = cur[w].ev, wh = R.hid[w];
    if (st.rank === "price") {
      var best = R.order.proof[0], by = R.hid[best].ev.y1.total;
      var s = "Price first picks <b>" + name(w) + "</b> at " + usdk(S.bidders[w].price) + ". ";
      if (!wh.ev.pass) s += "On the hidden set it scores " + pct(wh.acc) + " and is out, " + gateMiss(S, wh.ev) + ". ";
      s += "Counting run cost and wrong answers, its year one comes to about <b>" + usdk(rcy) + "</b>";
      s += rcy > by ? ", " + (rcy / by).toFixed(1) + "× the proof-first pick (" + S.bidders[best].name + ", " + usdk(by) + ")." : ".";
      return s;
    }
    if (!st.hidden) {
      var t = "Scored on the public sample only, proof first picks <b>" + name(w) + "</b> with " + pct(cur[w].acc) + ". ";
      if (!wh.ev.pass) t += "On the hidden set it gets <b>" + pct(wh.acc) + "</b> and is out, " + gateMiss(S, wh.ev) + ". Its real year one is about " + usdk(wh.ev.y1.total) + ". That's why the hidden set stays hidden.";
      else t += "On the hidden set it gets " + pct(wh.acc) + ".";
      return t;
    }
    var u = "Proof first picks <b>" + name(w) + "</b>: " + pct(cur[w].acc) + " on hidden tests, quality " + cur[w].q.toFixed(1) + ", year one about <b>" + usdk(we.y1.total) + "</b>. ";
    if (w !== cheap) u += "The cheapest bid, " + S.bidders[cheap].name + " at " + usdk(S.bidders[cheap].price) + (cur[cheap].ev.pass ? "," : ", missed the gate and") + " would cost about " + usdk(cy) + ".";
    if (S.bidders[w].compiled) u += " Its preview compiles to code, so 1,000 " + U + " cost about " + usd(we.P.run1k) + " to run.";
    var lo = -1; cur.forEach(function (r, bi) { if (r.ev.pass && (lo < 0 || r.ev.y1.total < cur[lo].ev.y1.total)) lo = bi; });
    if (lo >= 0 && lo !== w) u += " Note: " + S.bidders[lo].name + " would cost less in year one (" + usdk(cur[lo].ev.y1.total) + "). If that matters most, the weights should have said so before the bids.";
    return u;
  }

  /* ---------------- your runs ---------------- */
  var runs = [];
  function record() {
    var ord = st.rank === "price" ? R.order.price : R.order.proof, w = ord[0], cheap = R.order.price[0];
    var key = [st.rank, st.hidden, st.miss, st.vol, JSON.stringify(st.w)].join("|");
    if (runs.length && runs[0].key === key) return;
    runs.unshift({ key: key, n: runs.length + 1, rank: st.rank, hidden: st.hidden, w: JSON.parse(JSON.stringify(st.w)), miss: st.miss, vol: st.vol,
                   win: w, winY: R.hid[w].ev.y1.total, winPass: R.hid[w].ev.pass, cheapY: R.hid[cheap].ev.y1.total });
    runs = runs.slice(0, 8);
    var tot = function (w) { return Object.keys(w).reduce(function (s, k) { return s + w[k]; }, 0) || 1; };
    outRuns.innerHTML = runs.map(function (r) {
      var T = tot(r.w), ws = CRIT.map(function (c) { return Math.round(r.w[c.k] / T * 100); }).join(" / ");
      return "<tr><td class=n>" + r.n + "</td><td>" + (r.rank === "price" ? "Price first" : "Proof first") + "</td><td>" + (r.hidden ? "On" : '<span class="bad">Off</span>') + "</td>" +
        '<td class="n hide-sm">' + ws + '</td><td class="n hide-sm">' + usd(r.miss) + '</td><td class="n hide-sm">' + int(r.vol) + "</td>" +
        "<td><b>" + S.bidders[r.win].id + '</b><span class="hide-sm"> · ' + S.bidders[r.win].name + "</span>" + (r.winPass ? "" : ' <span class="bad">fails the real gate</span>') + "</td>" +
        '<td class="n">' + usdk(r.winY) + '</td><td class="n hide-sm">' + usdk(r.cheapY) + "</td></tr>";
    }).join("");
  }

  /* ---------------- loop and controls ---------------- */
  var playing = false, last = 0, raf = 0;
  var playBtn = el("[data-act=play]");
  function frame(ts) {
    if (!playing) return;
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    st.t += dt;
    if (st.t >= tEnd()) { st.t = tEnd(); finish(); playing = false; render(); return; }
    render(); raf = requestAnimationFrame(frame);
  }
  function render() { draw(); panels(); }
  function setPlay(s) { playBtn.textContent = s; }
  function finish() { if (st.done) return; st.done = true; setPlay("Run again"); lockUI(); record(); render(); }
  function pause() { playing = false; cancelAnimationFrame(raf); }
  function play() {
    if (st.done) reset(true);
    st.started = true; lockUI();
    if (reduced) { st.t = tEnd(); finish(); render(); return; }
    if (playing) { pause(); setPlay("Play"); } else { playing = true; last = 0; raf = requestAnimationFrame(frame); setPlay("Pause"); }
  }
  function reset(keepStarted) {
    pause(); st.t = 0; st.done = false; lastKey = ""; tween = null;
    if (!keepStarted) st.started = false;
    solveNow(); layout(); lockUI(); render(); setPlay("Play");
  }
  playBtn.addEventListener("click", play);
  el("[data-act=reset]").addEventListener("click", function () { reset(false); });

  // frozen controls: the Problem Card (cost of a wrong answer, volume) and the weights
  var frozen = root.querySelectorAll("[data-frozen] input");
  var lockPill = el("#ex-lock");
  function lockUI() {
    var on = st.started;
    frozen.forEach(function (i) { i.disabled = on; });
    root.querySelectorAll("[data-frozen]").forEach(function (f) { f.classList.toggle("locked", on); });
    lockPill.classList.toggle("on", on);
    lockPill.querySelector(".lbl").textContent = on ? "Frozen before bids. Reset to reopen the tender." : "Open: set these before the bids arrive";
  }
  function seg(group, cb) {
    var bs = group.querySelectorAll("button");
    bs.forEach(function (b) {
      b.addEventListener("click", function () {
        bs.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        cb(b.getAttribute("data-v"));
      });
    });
  }
  seg(el("[data-ctl=rank]"), function (v) {
    if (v === st.rank) return;
    st.rank = v; lastKey = ""; startTween();
    if (st.done) record();
    render();
  });
  seg(el("[data-ctl=hidden]"), function (v) {
    var h = v === "on"; if (h === st.hidden) return;
    st.hidden = h; reset(false);
  });
  function range(sel, outSel, fmt, cb) {
    var i = el(sel), o = el(outSel);
    function show() { o.textContent = fmt(+i.value); }
    i.addEventListener("input", function () { show(); cb(+i.value); });
    show();
  }
  range("[data-ctl=miss]", "[data-out=miss]", function (v) { return usd(v); }, function (v) { st.miss = v; solveNow(); lastKey = ""; render(); });
  range("[data-ctl=vol]", "[data-out=vol]", function (v) { return int(VOLS[v]) + " " + U; }, function (v) { st.vol = VOLS[v]; solveNow(); lastKey = ""; render(); });
  function showWeights() {
    var T = CRIT.reduce(function (s, c) { return s + st.w[c.k]; }, 0) || 1;
    CRIT.forEach(function (c) { el("[data-out=w-" + c.k + "]").textContent = Math.round(st.w[c.k] / T * 100) + "%"; });
  }
  CRIT.forEach(function (c) {
    var i = el("[data-ctl=w-" + c.k + "]");
    i.addEventListener("input", function () { st.w[c.k] = +i.value; showWeights(); solveNow(); lastKey = ""; render(); });
  });
  showWeights();

  window.addEventListener("resize", function () { var w = canvas.parentNode.clientWidth; if (G && Math.abs(w - G.w) > 2) { layout(); draw(); } });
  window.addEventListener("pbp:theme", function () { C = colors(); layout(); lastKey = ""; render(); });

  solveNow(); layout(); lockUI();
  if (reduced) { st.started = true; st.t = tEnd(); finish(); setPlay("Run again"); }
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); draw(); });

  /* ---------------- test hook ---------------- */
  function bidderStats(bi, which) {
    var r = R[which][bi], ev = r.ev, B = S.bidders[bi];
    return { id: B.id, name: B.name, price: B.price, acc: +(r.acc * 100).toFixed(1), q: r.q, run1kExam: +r.run1k.toFixed(1),
             run1kReal: +ev.P.run1k.toFixed(1), miss1k: +ev.P.miss1k.toFixed(2), ff1k: +ev.P.ff1k.toFixed(1), score: +ev.score.toFixed(1),
             pass: ev.pass, y1: Math.round(ev.y1.total), y1parts: { price: B.price, run: Math.round(ev.y1.run), wrong: Math.round(ev.y1.wrong) },
             byType: r.by.map(function (d, ti) { return S.types[ti].id + " " + d.wrong + "/" + d.n + " (miss " + d.miss + ", ff " + d.ff + ")"; }) };
  }
  window.__pbp = {
    st: st,
    seek: function (t) { pause(); st.started = true; lockUI(); st.t = Math.min(t, tEnd()); if (st.t >= tEnd()) finish(); else { st.done = false; setPlay("Play"); } lastKey = ""; tween = null; render(); },
    end: function () { return tEnd(); },
    set: function (sel, v) {
      var e = el(sel);
      if (e.tagName === "INPUT") { if (e.disabled) reset(false); e.value = v; e.dispatchEvent(new Event("input")); }
      else el(sel + ' [data-v="' + v + '"]').click();
    },
    stats: function () {
      var cur = st.hidden ? "hid" : "pub";
      return {
        exam: st.hidden ? "hidden" : "public", rank: st.rank, miss: st.miss, vol: st.vol, w: st.w,
        proof: R.order.proof.map(function (b) { return S.bidders[b].id; }).join(""),
        price: R.order.price.map(function (b) { return S.bidders[b].id; }).join(""),
        bidders: S.bidders.map(function (b, bi) { return bidderStats(bi, cur); }),
        hidden: S.bidders.map(function (b, bi) { return { id: b.id, acc: +(R.hid[bi].acc * 100).toFixed(1), y1: Math.round(R.hid[bi].ev.y1.total), pass: R.hid[bi].ev.pass }; })
      };
    }
  };
})();
