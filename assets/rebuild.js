/* 🔀 Rebuild — random layout shuffle, client-side only.
   Content never changes; the server always serves the default design.
   Every layout is a seed: shareable via ?layout=N, remembered locally.
   Auto-rebuilds every 2–5 minutes (pausable, countdown shown). */
(function () {
  "use strict";
  var LS_LAYOUT = "masoomdev-store-layout", LS_AUTO = "masoomdev-store-auto";

  var PALETTES = [
    ["#f7f7fb","#ffffff","#eef0f7","#16162a","#55576e","#6c2bc4","#2563eb","#e2e3ef"],
    ["#0e0e1a","#17172a","#1f1f38","#f2f2fa","#a7a9c4","#a06be8","#5b9bff","#2b2b47"],
    ["#fff8ec","#ffffff","#fdeed3","#33240d","#7a6248","#d97706","#b45309","#f0ddba"],
    ["#ecfdf5","#ffffff","#d7f5e6","#0c2b1e","#4d6b5d","#059669","#0d9488","#c3e9d6"],
    ["#fdf2f8","#ffffff","#fbe3f1","#33102a","#7d5570","#db2777","#9333ea","#f3cfe4"],
    ["#0b1220","#121c30","#1a2742","#eaf1ff","#93a5c9","#38bdf8","#818cf8","#243354"],
    ["#fefce8","#ffffff","#fdf6c9","#33300a","#73704a","#ca8a04","#ea580c","#efe8ae"],
    ["#f1f5f9","#ffffff","#e2e8f0","#0f172a","#52627a","#0f766e","#0369a1","#d3dde8"],
    ["#1a0b2e","#261244","#321a5c","#f5eaff","#c4a8e8","#c084fc","#f472b6","#42256e"],
    ["#fff1f2","#ffffff","#ffe0e4","#3d0a14","#85525e","#e11d48","#7c3aed","#f6cdd5"]
  ];
  var FONTS = [
    '"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif',
    'Georgia,"Times New Roman",serif',
    '"Trebuchet MS","Segoe UI",Verdana,sans-serif',
    '"Consolas","SF Mono",Menlo,monospace',
    'Verdana,Geneva,"Segoe UI",sans-serif'
  ];
  var NAMES_A = ["Neon","Amber","Velvet","Cosmic","Paper","Crystal","Golden","Silent","Electric","Mellow","Scarlet","Azure"];
  var NAMES_B = ["Meadow","Grid","Harbor","Bloom","Circuit","Meadow","Studio","Voyage","Garden","Pulse","Atelier","Drift"];
  var HERO = ["split","center","left"], CARD = ["shadow","flat","outline","glass","bold","elevated"],
      NAV = ["bar","pill","minimal"], BG = ["plain","dots","grid","mesh","stripes"],
      BTN = ["gradient","solid","outline"], RADIUS = [0,16,26], DENSITY = [[16,14],[26,24]], GRID = [230,290,350];

  function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
  function pick(r,arr){return arr[Math.floor(r()*arr.length)];}

  var root = document.documentElement, seed = 0, timer = null, deadline = 0, span = 1, paused = false, remaining = 0;
  var reduced = false;
  try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  var auto = !reduced;
  try {
    var a = localStorage.getItem(LS_AUTO);
    if (a === "off") auto = false; else if (a === "on") auto = true;
    var s = parseInt(localStorage.getItem(LS_LAYOUT) || "0", 10);
    if (s > 0) seed = s;
    var q = new URLSearchParams(location.search).get("layout");
    if (q !== null && !isNaN(parseInt(q,10))) seed = Math.abs(parseInt(q,10));
  } catch (e) {}

  var pill, label, bar, pauseBtn;
  function buildPill() {
    pill = document.createElement("div"); pill.className = "rb-pill"; pill.id = "rb-pill";
    pill.innerHTML =
      '<button class="rb-btn" id="rb-go" title="Shuffle the layout (R)">🔀 Rebuild</button>' +
      '<div class="rb-label" id="rb-label"></div>' +
      '<div class="rb-bar" id="rb-bar"><i></i></div>' +
      '<div class="rb-row"><button class="rb-small" id="rb-reset">Reset</button>' +
      '<button class="rb-small" id="rb-pause" title="Pause auto-rebuild"></button></div>';
    document.body.appendChild(pill);
    label = pill.querySelector("#rb-label"); bar = pill.querySelector("#rb-bar");
    pauseBtn = pill.querySelector("#rb-pause");
    pill.querySelector("#rb-go").addEventListener("click", function(){ rebuild(randomSeed()); restart(); });
    pill.querySelector("#rb-reset").addEventListener("click", function(){ rebuild(0); restart(); });
    pauseBtn.addEventListener("click", function(){
      auto = !auto;
      try { localStorage.setItem(LS_AUTO, auto ? "on" : "off"); } catch (e) {}
      if (auto) restart(); else stopTimer();
      paintPause();
    });
    document.addEventListener("keydown", function(e){
      if ((e.key === "r" || e.key === "R") && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
        rebuild(randomSeed()); restart();
      }
    });
    document.addEventListener("visibilitychange", function(){
      if (document.hidden) { remaining = Math.max(0, deadline - Date.now()); stopTimer(true); }
      else if (auto) { schedule(remaining || undefined); }
    });
    paintPause();
  }
  function paintPause(){ if (pauseBtn) pauseBtn.textContent = auto ? "⏸ Auto" : "▶ Auto"; }
  function randomSeed(){ return 1 + Math.floor(Math.random() * 99999); }
  function nameFor(s){ var r = rng(s * 7 + 13); return pick(r, NAMES_A) + " " + pick(r, NAMES_B); }

  function rebuild(s) {
    seed = s;
    var vars = ["--bg","--surface","--surface2","--text","--muted","--accent","--accent2","--border"];
    if (!s) {
      vars.forEach(function(v){ root.style.removeProperty(v); });
      ["--radius","--radius-s","--pad","--gap","--card-min","--font","--font-display","--btn-radius"].forEach(function(v){ root.style.removeProperty(v); });
      ["data-rb","data-rb-hero","data-rb-card","data-rb-nav","data-rb-bg","data-rb-btn"].forEach(function(a){ root.removeAttribute(a); });
      label.innerHTML = "<b>Default layout</b>tap Rebuild 🔀";
    } else {
      var r = rng(s), pal = pick(r, PALETTES), font = pick(r, FONTS), rad = pick(r, RADIUS), den = pick(r, DENSITY);
      vars.forEach(function(v,i){ root.style.setProperty(v, pal[i]); });
      root.style.setProperty("--nav-bg", pal[1]);
      root.style.setProperty("--radius", rad + "px");
      root.style.setProperty("--radius-s", Math.max(0, rad - 6) + "px");
      root.style.setProperty("--btn-radius", (rad === 0 ? 0 : rad + 8) + "px");
      root.style.setProperty("--pad", den[0] + "px");
      root.style.setProperty("--gap", den[1] + "px");
      root.style.setProperty("--card-min", pick(r, GRID) + "px");
      root.style.setProperty("--font", font);
      root.style.setProperty("--font-display", pick(r, FONTS));
      root.setAttribute("data-rb", "1");
      root.setAttribute("data-rb-hero", pick(r, HERO));
      root.setAttribute("data-rb-card", pick(r, CARD));
      root.setAttribute("data-rb-nav", pick(r, NAV));
      root.setAttribute("data-rb-bg", pick(r, BG));
      root.setAttribute("data-rb-btn", pick(r, BTN));
      label.innerHTML = "<b>Layout #" + s + "</b>" + nameFor(s);
    }
    try { localStorage.setItem(LS_LAYOUT, String(s)); } catch (e) {}
    try {
      var url = new URL(location.href);
      if (s) url.searchParams.set("layout", s); else url.searchParams.delete("layout");
      history.replaceState(null, "", url);
    } catch (e) {}
  }

  function typing(){
    var el = document.activeElement;
    return el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable);
  }
  function schedule(ms) {
    stopTimer(true);
    span = ms || (120000 + Math.random() * 180000); /* 2–5 minutes */
    deadline = Date.now() + span;
    tick();
    timer = setInterval(tick, 500);
  }
  function tick() {
    var left = deadline - Date.now();
    var fill = bar.querySelector("i");
    if (fill) fill.style.width = Math.min(100, Math.max(0, (1 - left / span) * 100)) + "%";
    bar.classList.toggle("paused", !auto);
    if (left <= 0) {
      if (typing() || document.hidden) { deadline = Date.now() + 10000; span = Math.max(span, 10000); return; }
      rebuild(randomSeed());
      schedule();
    }
  }
  function stopTimer(keepBar) {
    if (timer) { clearInterval(timer); timer = null; }
    if (!keepBar && bar) { bar.querySelector("i").style.width = "0"; bar.classList.add("paused"); }
  }
  function restart(){ if (auto && !document.hidden) schedule(); }

  document.addEventListener("DOMContentLoaded", function(){
    buildPill();
    rebuild(seed);
    if (auto) schedule();
    else if (bar) bar.classList.add("paused");
  });
})();
