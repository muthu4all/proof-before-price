/* Proof Before Price · shared scaffolding for every page (the explorer included).
   Theme toggle (localStorage "pbp-theme", data-theme on <html>) and a few small helpers on window.PBP:
     PBP.theme()            -> "light" | "dark"
     PBP.colors()           -> the CSS color tokens as {paper, sheet, sheet2, rule, rule2, ink, ink2, proof, proofSoft, price,
                               amber, amberSoft, amberInk, gray, graySoft, red, redSoft, serif, sans, mono}
     PBP.usd(n, digits)     -> "$38,000" ; PBP.usdk(38000) -> "$38k"
     PBP.pct(0.94, digits)  -> "94%"
     PBP.int(n)             -> "1,234"
     PBP.rng(seed)          -> seeded random (mulberry32): r(), r.int(lo,hi), r.pick(arr), r.chance(p)
     PBP.reducedMotion()    -> true if the reader prefers reduced motion
   A theme change fires window event "pbp:theme" with detail "light" | "dark". No libraries. */
(function () {
  "use strict";
  var root = document.documentElement;
  var KEY = "pbp-theme";

  function theme() { return root.getAttribute("data-theme") === "dark" ? "dark" : "light"; }
  function setTheme(t) {
    root.setAttribute("data-theme", t);
    try { localStorage.setItem(KEY, t); } catch (e) {}
    sync();
    window.dispatchEvent(new CustomEvent("pbp:theme", { detail: t }));
  }
  function sync() {
    var t = theme();
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
      var l = b.querySelector(".lbl");
      if (l) l.textContent = t === "dark" ? "Light" : "Dark";
      b.setAttribute("aria-label", t === "dark" ? "Switch to the light theme" : "Switch to the dark theme");
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-theme-toggle]");
    if (b) setTheme(theme() === "dark" ? "light" : "dark");
  });
  // follow the system setting only while the reader hasn't chosen
  try {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function (ev) {
      var saved = null;
      try { saved = localStorage.getItem(KEY); } catch (e) {}
      if (saved !== "dark" && saved !== "light") {
        root.setAttribute("data-theme", ev.matches ? "dark" : "light");
        sync();
        window.dispatchEvent(new CustomEvent("pbp:theme", { detail: theme() }));
      }
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
  } catch (e) {}

  function colors() {
    var cs = getComputedStyle(root), o = {};
    ["paper", "sheet", "sheet-2", "rule", "rule-2", "ink", "ink-2", "proof", "proof-soft", "price", "amber", "amber-soft",
     "amber-ink", "gray", "gray-soft", "red", "red-soft"].forEach(function (k) {
      o[k.replace(/-(\w)/g, function (_, c) { return c.toUpperCase(); })] = cs.getPropertyValue("--" + k).trim();
    });
    o.serif = '"Fraunces", Georgia, serif';
    o.sans = '"Public Sans", system-ui, sans-serif';
    o.mono = '"JetBrains Mono", ui-monospace, monospace';
    return o;
  }

  function int(n) { return Math.round(n).toLocaleString("en-US"); }
  function usd(n, digits) {
    var d = digits || 0;
    return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function usdk(n) {
    var a = Math.abs(n), s = n < 0 ? "-$" : "$";
    if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (a >= 1e3) return s + Math.round(a / 1e3) + "k";
    return s + Math.round(a);
  }
  function pct(x, digits) { return (x * 100).toFixed(digits || 0) + "%"; }
  function rng(seed) {
    var a = seed >>> 0;
    function r() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    r.int = function (lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); };
    r.pick = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    r.chance = function (p) { return r() < p; };
    return r;
  }
  function reducedMotion() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  window.PBP = { theme: theme, setTheme: setTheme, colors: colors, int: int, usd: usd, usdk: usdk, pct: pct, rng: rng, reducedMotion: reducedMotion };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
})();
