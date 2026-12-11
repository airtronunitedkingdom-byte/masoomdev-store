/* MasoomDev Store — app behaviour (theme, catalogue search/filter, buy buttons) */

/* ============================================================
   PADDLE CHECKOUT CONFIG  ←  paste price IDs here to go live
   ------------------------------------------------------------
   When Paddle approval lands:
   1. Create the 4 prices per product in Paddle (30d/90d/180d/Lifetime).
   2. Paste your client-side token and each tool's price IDs below,
      e.g.  "voiceforge": { "30d":"pri_01...", "90d":"pri_01...",
                             "180d":"pri_01...", "lifetime":"pri_01..." }
   3. Add Paddle.js <script src="https://cdn.paddle.com/paddle/v2/paddle.js">
      and initialise it with the token.
   Until a price ID exists for a tool+plan, its Buy button honestly
   shows "Checkout opening soon" instead of faking a checkout.
   ============================================================ */
const PADDLE_CONFIG = {
  clientToken: "",            // e.g. "live_xxxxxxxxxxxx"
  prices: {
    // "tool-slug": { "30d": "pri_...", "90d": "pri_...", "180d": "pri_...", "lifetime": "pri_..." },
  }
};

(function () {
  "use strict";
  var scriptSrc = (document.currentScript && document.currentScript.src) || "";
  var siteRoot = scriptSrc.replace(/assets\/app\.js.*$/, "");

  /* Theme (light default, dark toggle, remembered) */
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem("masoomdev-store-theme");
    if (saved === "dark") root.setAttribute("data-theme", "dark");
  } catch (e) {}
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("theme-btn");
    if (btn) {
      var paint = function () {
        btn.textContent = root.getAttribute("data-theme") === "dark" ? "☀️" : "🌙";
        btn.setAttribute("aria-label", "Toggle dark mode");
      };
      paint();
      btn.addEventListener("click", function () {
        var dark = root.getAttribute("data-theme") === "dark";
        if (dark) root.removeAttribute("data-theme");
        else root.setAttribute("data-theme", "dark");
        try { localStorage.setItem("masoomdev-store-theme", dark ? "light" : "dark"); } catch (e) {}
        paint();
      });
    }
    initMenu();
    initActiveNav();
    initCatalogue();
    initBlogSearch();
    initPriceSearch();
    initBuyButtons();
    initWhatsApp();
    initPwa();
  });


  /* Highlight the current section in the header (tool pages count as
     All Tools, article pages as Blog). */
  function initActiveNav() {
    var path = location.pathname;
    var key = null;
    if (/\/tools(\.html)?$/.test(path) || path.indexOf("/tools/") !== -1) key = "tools";
    else if (/\/pricing(\.html)?$/.test(path)) key = "pricing";
    else if (/\/(blog|article)(\.html)?$/.test(path) || path.indexOf("/articles/") !== -1) key = "blog";
    else if (/\/support(\.html)?$/.test(path)) key = (location.hash === "#contact") ? "contact" : "support";
    if (!key) return;
    document.querySelectorAll('#main-nav a[data-nav="' + key + '"]').forEach(function (a) {
      a.classList.add("active");
      a.setAttribute("aria-current", "page");
    });
  }

  /* Mobile hamburger menu (button/panel only visible below 720px via CSS) */
  function initMenu() {
    var btn = document.getElementById("menu-btn");
    var nav = document.getElementById("main-nav");
    if (!btn || !nav) return;
    function close() {
      nav.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-label", "Open menu");
      btn.textContent = "☰";
    }
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      btn.textContent = open ? "✕" : "☰";
    });
    nav.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", close); });
    document.addEventListener("click", function (e) {
      if (nav.classList.contains("open") && !nav.contains(e.target)) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) close();
    });
  }

  /* PWA: service worker (public pages only — admin never loads app.js)
     + subtle Install button shown only when the browser offers install. */
  function initPwa() {
    if ("serviceWorker" in navigator && siteRoot) {
      navigator.serviceWorker.register(siteRoot + "sw.js").catch(function () {});
    }
    var dismissed = false;
    try { dismissed = localStorage.getItem("md-install-dismissed") === "1"; } catch (e) {}
    var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
                     window.navigator.standalone === true;
    if (dismissed || standalone) return;

    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "install-btn";
    btn.className = "install-btn";
    btn.innerHTML = "📲<span class=\"install-label\"> Install app</span>";
    btn.setAttribute("aria-label", "Install app");
    btn.style.display = "none";
    var themeBtn = document.getElementById("theme-btn");
    if (themeBtn && themeBtn.parentNode) themeBtn.parentNode.insertBefore(btn, themeBtn);
    else document.body.appendChild(btn);

    var deferred = null;
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferred = e;
      btn.style.display = "";
    });
    btn.addEventListener("click", function () {
      if (!deferred) { btn.style.display = "none"; return; }
      var promptEvent = deferred;
      deferred = null;
      promptEvent.prompt();
      if (promptEvent.userChoice) {
        promptEvent.userChoice.then(function (choice) {
          btn.style.display = "none";
          if (!choice || choice.outcome !== "accepted") {
            try { localStorage.setItem("md-install-dismissed", "1"); } catch (e) {}
          }
        }).catch(function () { btn.style.display = "none"; });
      } else {
        btn.style.display = "none";
      }
    });
    window.addEventListener("appinstalled", function () {
      btn.style.display = "none";
      deferred = null;
      try { localStorage.setItem("md-install-dismissed", "1"); } catch (e) {}
    });
  }

  /* Catalogue live search + category filter (tools.html) */
  window.MD_initCatalogue = initCatalogue;
  function initCatalogue() {
    var grid = document.getElementById("tool-grid");
    if (!grid) return;
    if (grid._mdInit) { if (grid._mdApply) grid._mdApply(); return; }
    grid._mdInit = true;
    var search = document.getElementById("tool-search");
    var count = document.getElementById("tool-count");
    var empty = document.getElementById("no-results");
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
    var activeCat = "All";
    function apply() {
      var q = (search.value || "").trim().toLowerCase();
      var shown = 0;
      cards.forEach(function (c) {
        var okCat = activeCat === "All" || c.getAttribute("data-cat") === activeCat;
        var okQ = !q || c.getAttribute("data-search").indexOf(q) !== -1;
        var show = okCat && okQ;
        c.style.display = show ? "" : "none";
        if (show) shown++;
      });
      if (count) count.textContent = shown + " of " + cards.length + " tools";
      if (empty) empty.style.display = shown ? "none" : "block";
    }
    grid._mdApply = function(){ cards = Array.prototype.slice.call(grid.querySelectorAll(".card")); apply(); };
    if (search) search.addEventListener("input", apply);
    document.querySelectorAll(".filter-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        document.querySelectorAll(".filter-btn").forEach(function (x) { x.classList.remove("active"); });
        b.classList.add("active");
        activeCat = b.getAttribute("data-cat");
        apply();
      });
    });
    /* Deep link: tools.html?cat=Media or ?q=pdf */
    try {
      var params = new URLSearchParams(location.search);
      var cat = params.get("cat"), q = params.get("q");
      if (cat) {
        var match = document.querySelector('.filter-btn[data-cat="' + cat + '"]');
        if (match) match.click();
      }
      if (q && search) { search.value = q; apply(); }
    } catch (e) {}
    apply();
  }

  /* Floating WhatsApp button (bottom-left; Rebuild pill owns bottom-right) */
  function initWhatsApp() {
    if (document.getElementById("wa-float")) return;
    var a = document.createElement("a");
    a.id = "wa-float"; a.className = "wa-float";
    a.href = "https://wa.me/923414928858";
    a.target = "_blank"; a.rel = "noopener";
    a.setAttribute("aria-label", "Chat on WhatsApp +92-3414928858");
    a.title = "WhatsApp +92-3414928858";
    a.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3C9.4 3 4 8.3 4 14.9c0 2.6.8 5 2.4 7.1L4.6 28l6.2-1.7c1.6.9 3.4 1.3 5.2 1.3 6.6 0 12-5.3 12-11.9S22.6 3 16 3zm0 21.6c-1.7 0-3.3-.5-4.8-1.3l-.3-.2-3.6 1 1-3.5-.2-.4c-1-1.5-1.5-3.3-1.5-5.1C6.6 9.6 10.8 5.5 16 5.5s9.4 4.1 9.4 9.4-4.2 9.7-9.4 9.7zm5.2-7.2c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1l-.9 1.1c-.2.2-.3.2-.6.1-2.6-1.3-4.3-3.2-5.4-5-.1-.2 0-.4.1-.5l.5-.6c.1-.2.2-.3.3-.5v-.4c0-.1-.6-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3z"/></svg>';
    document.body.appendChild(a);
  }

  /* Blog listing search */
  window.MD_initBlog = initBlogSearch;
  function initBlogSearch() {
    var grid = document.getElementById("blog-grid");
    if (!grid) return;
    if (grid._mdInit) { if (grid._mdApply) grid._mdApply(); return; }
    grid._mdInit = true;
    var search = document.getElementById("blog-search");
    var count = document.getElementById("blog-count");
    var empty = document.getElementById("blog-empty");
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".blog-card"));
    function apply() {
      var q = search ? (search.value || "").trim().toLowerCase() : "";
      var shown = 0;
      cards.forEach(function (c) {
        var show = !q || c.getAttribute("data-search").indexOf(q) !== -1;
        c.style.display = show ? "" : "none";
        if (show) shown++;
      });
      if (count) count.textContent = shown + " of " + cards.length + " articles";
      if (empty) empty.style.display = shown ? "none" : "block";
    }
    grid._mdApply = function(){ cards = Array.prototype.slice.call(grid.querySelectorAll(".blog-card")); apply(); };
    if (search) search.addEventListener("input", apply);
    apply();
  }

  /* Pricing page: live search over the per-tool price table */
  window.MD_initPriceSearch = initPriceSearch;
  function initPriceSearch() {
    var tbody = document.getElementById("price-table-body");
    if (!tbody) return;
    var search = document.getElementById("price-search");
    var count = document.getElementById("price-count");
    var empty = document.getElementById("price-empty");
    function apply() {
      var q = search ? (search.value || "").trim().toLowerCase() : "";
      var rows = tbody.querySelectorAll("tr[data-search]");
      var shown = 0;
      rows.forEach(function (r) {
        var show = !q || r.getAttribute("data-search").indexOf(q) !== -1;
        r.style.display = show ? "" : "none";
        if (show) shown++;
      });
      if (count) count.textContent = shown + " of " + rows.length + " tools";
      if (empty) empty.style.display = shown ? "none" : "block";
    }
    if (search && !search._mdInit) { search._mdInit = true; search.addEventListener("input", apply); }
    apply();
  }

  /* Buy buttons — live only when a Paddle price ID is configured */
  function toast(msg) {
    var t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove("show"); }, 3600);
  }
  function initBuyButtons() {
    document.querySelectorAll("[data-buy]").forEach(function (b) {
      var slug = b.getAttribute("data-tool"), plan = b.getAttribute("data-plan");
      var priceId = PADDLE_CONFIG.prices[slug] && PADDLE_CONFIG.prices[slug][plan];
      if (!priceId) {
        b.textContent = "Checkout opening soon";
        b.setAttribute("aria-disabled", "true");
      }
      b.addEventListener("click", function (ev) {
        ev.preventDefault();
        if (priceId && window.Paddle) {
          window.Paddle.Checkout.open({ items: [{ priceId: priceId, quantity: 1 }] });
        } else {
          toast("Checkout is opening soon — start your free 30-day trial today, no card needed.");
        }
      });
    });
  }
})();
