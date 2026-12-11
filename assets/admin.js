/* MasoomDev Store Admin — WordPress-style CMS + licensing panel.
   Secrets (ADMIN_API_KEY, GitHub token) live ONLY in sessionStorage. */
(function () {
  "use strict";
  var $ = function (s, el) { return (el || document).querySelector(s); };
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  var state = { tools: [], articles: [], site: null, dirtyTools: false, dirtyArticles: false, dirtySite: false,
                licences: null, sales: null, products: null, apiError: "" };
  var CATS = ["Productivity","Files & Folders","Media & Creativity","System & Performance",
              "Security & Privacy","Downloads & Sharing","Automation & Control"];

  /* Pricing is PER TOOL: each tool carries its own "plans" in tools.json.
     site.json "plans" are only the defaults pre-filled for NEW tools —
     changing them never alters an existing tool's prices. */
  function defaultPlans() {
    var p = (state.site && state.site.plans) || [];
    return p.map(function(x){ return { key:x.key, label:x.label, price:x.price }; });
  }
  function toolPlans(t) {
    var own = {};
    (t.plans || []).forEach(function(p){ if (p && p.key) own[p.key] = p; });
    return defaultPlans().map(function(d){
      var p = own[d.key] || {};
      return { key:d.key, label:p.label || d.label, price:(p.price != null ? p.price : d.price) };
    });
  }

  /* Download links: Dropbox share URLs are normalised to dl=1 on
     save so clicks download directly instead of opening the Dropbox
     preview page. Other hosts are stored untouched. */
  function normalizeDownload(u){
    u = String(u || "").trim();
    if (!u) return "";
    try {
      var url = new URL(u);
      if (/(^|\.)dropbox\.com$/i.test(url.hostname)) {
        if (url.searchParams.get("dl") === "0") url.searchParams.set("dl", "1");
        else if (!url.searchParams.has("dl") && !url.searchParams.has("raw")) url.searchParams.set("dl", "1");
        return url.toString();
      }
    } catch(e) { /* not a URL — store as pasted */ }
    return u;
  }
  function hasDownloads(t){ return !!(String(t.downloadExe||"").trim() || String(t.downloadZip||"").trim()); }

  function apiBase(){ return (state.site && state.site.apiBase) || "https://api.masoomdev.store"; }
  function adminKey(){ try { return sessionStorage.getItem("md-admin-key") || ""; } catch(e){ return ""; } }
  function ghToken(){ try { return sessionStorage.getItem("md-gh-token") || ""; } catch(e){ return ""; } }

  function api(path, opts) {
    opts = opts || {};
    return fetch(apiBase() + path, {
      method: opts.method || "GET",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + adminKey() },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.json().catch(function(){ return {}; }).then(function (j) {
        if (!r.ok || j.success === false) throw new Error(j.error || ("HTTP " + r.status));
        return j;
      });
    });
  }
  var CORS_NOTE = "Could not reach the licensing API. If this is a CORS block, the Worker at " +
    "api.masoomdev.store needs Access-Control-Allow-Origin for https://masoomdev.store " +
    "(its OPTIONS reply currently has no Allow-Origin header) — update + redeploy the Worker with wrangler, then retry.";

  /* ---------- data ---------- */
  function loadLocal() {
    return Promise.all([
      fetch("tools.json", {cache:"no-cache"}).then(function(r){return r.json();}),
      fetch("site.json", {cache:"no-cache"}).then(function(r){return r.json();}).catch(function(){return null;}),
      fetch("articles.json", {cache:"no-cache"}).then(function(r){return r.ok?r.json():[];}).catch(function(){return [];})
    ]).then(function (res) {
      state.tools = res[0] || [];
      state.articles = res[2] || [];
      state.site = res[1] || { storeName:"MasoomDev Store", supportEmail:"support@masoomdev.online",
        githubRepo:"airtronunitedkingdom-byte/masoomdev-store", apiBase:"https://api.masoomdev.store",
        plans:[{key:"30d",label:"30 Days",price:5},{key:"90d",label:"90 Days",price:10},
               {key:"180d",label:"180 Days",price:15},{key:"lifetime",label:"Lifetime",price:30}] };
    });
  }
  function loadLicensing() {
    if (!adminKey()) return Promise.resolve();
    state.apiError = "";
    return Promise.allSettled([
      api("/api/admin/products"),
      api("/api/admin/sales"),
      api("/api/admin/licenses")
    ]).then(function (res) {
      if (res[0].status === "fulfilled") state.products = res[0].value.products || [];
      if (res[1].status === "fulfilled") state.sales = res[1].value.sales || [];
      if (res[2].status === "fulfilled") state.licences = res[2].value.licenses || res[2].value.licences || [];
      var fails = res.filter(function(r){return r.status==="rejected";});
      if (fails.length && res[0].status === "rejected") {
        var msg = String(fails[0].reason && fails[0].reason.message || fails[0].reason);
        state.apiError = /unauthorized|401/i.test(msg) ? "The API rejected this key (401 Unauthorized)."
          : (/failed to fetch|network|cors/i.test(msg) ? CORS_NOTE : msg);
      }
    });
  }

  /* ---------- shell ---------- */
  function showShell() {
    $("#login-view").style.display = "none";
    $("#shell").style.display = "block";
    route();
  }
  function markDirty() {
    var b = $("#publish-btn");
    var dirty = state.dirtyTools || state.dirtyArticles || state.dirtySite;
    b.disabled = !dirty;
    b.textContent = dirty ? "Publish Changes ●" : "Publish Changes";
  }
  function route() {
    var sec = (location.hash || "#dashboard").slice(1);
    var editMatch = sec.match(/^edit-tool\/(.+)$/);
    var artMatch = sec.match(/^edit-article\/(.+)$/);
    document.querySelectorAll(".sidebar a").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-sec") === sec ||
        (editMatch && a.getAttribute("data-sec") === "tools") ||
        (artMatch && a.getAttribute("data-sec") === "blogs"));
    });
    $("#sidebar").classList.remove("open");
    var c = $("#content");
    if (editMatch) return renderEditTool(c, decodeURIComponent(editMatch[1]));
    if (artMatch) return renderEditArticle(c, decodeURIComponent(artMatch[1]));
    ({ "dashboard": renderDashboard, "tools": renderTools, "add-tool": renderAddTool,
       "blogs": renderBlogs, "add-article": renderAddArticle,
       "sales": renderSales, "licences": renderLicences, "create-key": renderCreateKey,
       "settings": renderSettings }[sec] || renderDashboard)(c);
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", function(){ if ($("#shell").style.display === "block") route(); });

  /* ---------- Dashboard ---------- */
  function money(cents, cur){ return (cur || "USD") + " " + (Number(cents||0)/100).toFixed(2); }
  function renderDashboard(c) {
    var pub = state.tools.filter(function(t){return t.status!=="draft";}).length;
    var revenue = state.sales ? state.sales.reduce(function(s,x){return s+Number(x.amount_cents||0);},0) : null;
    var recentSales = (state.sales || []).slice(0,5).map(function(s){
      return "<tr><td>"+esc((s.created_at||"").slice(0,10))+"</td><td>"+esc(s.product_id)+"</td><td>"+
        esc(s.customer_email||"")+"</td><td>"+money(s.amount_cents,s.currency)+"</td><td>"+esc(s.status)+"</td></tr>";
    }).join("");
    var recentTools = state.tools.slice(-5).reverse().map(function(t){
      return "<tr><td><b>"+esc(t.name)+"</b></td><td>"+esc(t.product_id)+"</td><td>"+esc(t.category)+
        "</td><td><span class='badge "+(t.status==="draft"?"draft":"pub")+"'>"+esc(t.status||"published")+"</span></td></tr>";
    }).join("");
    c.innerHTML = "<h1>Dashboard</h1><p class='sub'>Welcome back — here's your store at a glance.</p>"
      + (state.apiError ? "<div class='note'>⚠️ "+esc(state.apiError)+"</div>" : "")
      + "<div class='stats'>"
      + stat(state.tools.length, "Tools ("+pub+" published)")
      + stat(state.articles.length, "Articles ("+state.articles.filter(function(a){return a.status!=="draft";}).length+" published)")
      + stat(state.licences ? state.licences.length : "—", "Licences")
      + stat(state.sales ? state.sales.length : "—", "Sales")
      + stat(revenue===null ? "—" : money(revenue, state.sales[0] && state.sales[0].currency), "Revenue (listed sales)")
      + "</div>"
      + "<div class='panel'><h2>Recent sales</h2>" + (recentSales
          ? "<div class='table-wrap'><table><tr><th>Date</th><th>Product</th><th>Email</th><th>Amount</th><th>Status</th></tr>"+recentSales+"</table></div>"
          : "<p class='muted'>No sales loaded yet. " + (adminKey() ? "" : "Log in with your ADMIN_API_KEY to load licensing data.") + "</p>")
      + "</div>"
      + "<div class='panel'><h2>Latest tools</h2><div class='table-wrap'><table><tr><th>Name</th><th>Product ID</th><th>Category</th><th>Status</th></tr>"
      + recentTools + "</table></div><p style='margin-top:14px'><a class='btn btn-sm' href='#add-tool'>➕ Add New Tool</a> "
      + "<a class='btn btn-ghost btn-sm' href='#tools'>All tools</a></p></div>";
    function stat(n,l){ return "<div class='stat'><div class='n'>"+esc(n)+"</div><div class='l'>"+esc(l)+"</div></div>"; }
  }


  /* ---------- Rich HTML editor (tool description + article body) ---------- */
  /* Stored value is an HTML string. Legacy values still load: article
     body arrays (blank-line paragraphs, "## " headings, "- " bullets)
     and plain-text descriptions are converted to equivalent HTML. */
  function richToHtml(value) {
    if (Array.isArray(value)) {
      var out = [], inList = false;
      value.forEach(function(raw){
        var p = String(raw || "").trim(); if (!p) return;
        if (p.indexOf("- ") === 0) {
          if (!inList) { out.push("<ul>"); inList = true; }
          out.push("<li>" + esc(p.slice(2).trim()) + "</li>"); return;
        }
        if (inList) { out.push("</ul>"); inList = false; }
        if (p.indexOf("## ") === 0) out.push("<h2>" + esc(p.slice(3).trim()) + "</h2>");
        else if (p.indexOf("# ") === 0) out.push("<h2>" + esc(p.slice(2).trim()) + "</h2>");
        else if (p.indexOf("### ") === 0) out.push("<h3>" + esc(p.slice(4).trim()) + "</h3>");
        else out.push("<p>" + esc(p) + "</p>");
      });
      if (inList) out.push("</ul>");
      return out.join("\n");
    }
    var s = String(value || "").trim();
    if (!s) return "";
    if (/<\/?[a-z][^>]*>/i.test(s)) return s;           /* already HTML */
    return s.split(/\n\s*\n/).map(function(p){
      return "<p>" + esc(p.trim()).replace(/\n/g, "<br>") + "</p>";
    }).join("\n");
  }
  /* Light cleanup of owner-authored HTML before it is stored/rendered:
     drop script-like elements, event handlers and javascript: URLs.
     Normal formatting, links and images pass through untouched. */
  function cleanRichHtml(html) {
    var doc = new DOMParser().parseFromString(String(html || ""), "text/html");
    doc.querySelectorAll("script,iframe,object,embed,form,link,meta,base").forEach(function(el){ el.remove(); });
    doc.querySelectorAll("*").forEach(function(el){
      Array.prototype.slice.call(el.attributes).forEach(function(at){
        var n = at.name.toLowerCase(), v = String(at.value || "").trim().toLowerCase();
        if (n.indexOf("on") === 0) el.removeAttribute(at.name);
        else if ((n === "href" || n === "src") && v.indexOf("javascript:") === 0) el.removeAttribute(at.name);
      });
      if (el.tagName === "IMG") {
        el.classList.add("rich-img");
        if (!el.getAttribute("alt")) el.setAttribute("alt", "");
        var up = el.getAttribute("data-upload-src");
        if (up) { el.setAttribute("src", up); el.removeAttribute("data-upload-src"); }
      }
    });
    var out = doc.body.innerHTML.trim();
    if (/^(<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>)+$/i.test(out)) return "";
    return out;
  }
  function richEditorHtml(id, label, value, minHeight) {
    var btn = function(cmd, text, title){
      return "<button type='button' class='rich-btn' data-rich-cmd='" + cmd + "' title='" + title + "'>" + text + "</button>";
    };
    return "<div class='field full rich-field'><label>" + label + "</label>"
      + "<div class='rich-editor' id='" + id + "-wrap'>"
      + "<div class='rich-toolbar' role='toolbar' aria-label='Formatting'>"
      + btn("bold","<b>B</b>","Bold") + btn("italic","<i>I</i>","Italic") + btn("underline","<u>U</u>","Underline")
      + "<span class='rich-sep'></span>"
      + btn("h2","H2","Heading 2") + btn("h3","H3","Heading 3") + btn("p","¶","Paragraph")
      + "<span class='rich-sep'></span>"
      + btn("ul","• List","Bullet list") + btn("ol","1. List","Numbered list") + btn("quote","❝ Quote","Blockquote")
      + "<span class='rich-sep'></span>"
      + btn("link","🔗 Link","Insert link") + btn("image","🖼 Image","Upload or insert image")
      + btn("clear","⌫ Clear","Clear formatting")
      + "<span class='rich-spacer'></span>"
      + "<button type='button' class='rich-btn rich-html-toggle' data-rich-cmd='html' title='Edit raw HTML'>&lt;/&gt; HTML</button>"
      + "</div>"
      + "<div class='rich-media' hidden>"
      + "<div class='rich-media-row'><button type='button' class='btn btn-sm' data-rich-upload>⬆ Upload image</button>"
      + "<input type='url' data-rich-url placeholder='…or paste an image URL (https://…)'>"
      + "<button type='button' class='btn btn-ghost btn-sm' data-rich-url-btn>Insert URL</button></div>"
      + "<div class='rich-media-note small muted'>Uploads go straight to the store repo (<code>assets/uploads/</code>) and appear on the site after the next deploy. Large images are resized to max 1600px wide first.</div>"
      + "<div class='rich-media-status small' role='status'></div>"
      + "<input type='file' accept='image/*' data-rich-file hidden>"
      + "</div>"
      + "<div class='rich-body' id='" + id + "' contenteditable='true' style='min-height:" + (minHeight || 180) + "px'></div>"
      + "<textarea class='rich-source' id='" + id + "-source' rows='12' spellcheck='false' hidden></textarea>"
      + "</div></div>";
  }
  function initRichEditor(c, id, value) {
    var wrap = $("#" + id + "-wrap", c), body = $("#" + id, c), source = $("#" + id + "-source", c);
    var media = $(".rich-media", wrap), status = $(".rich-media-status", wrap);
    var fileInput = $("[data-rich-file]", wrap), urlInput = $("[data-rich-url]", wrap);
    var htmlMode = false, savedRange = null;
    body.innerHTML = richToHtml(value);
    try { document.execCommand("styleWithCSS", false, false); } catch (e) {}
    function saveSelection() {
      var sel = window.getSelection();
      if (sel && sel.rangeCount && body.contains(sel.anchorNode)) savedRange = sel.getRangeAt(0).cloneRange();
    }
    body.addEventListener("keyup", saveSelection);
    body.addEventListener("mouseup", saveSelection);
    function restoreSelection() {
      var cur = window.getSelection();
      if (cur && cur.rangeCount && body.contains(cur.anchorNode)) {
        savedRange = cur.getRangeAt(0).cloneRange();
        return;
      }
      var range = savedRange;
      body.focus();
      if (range) {
        var sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(range);
      }
    }
    function exec(cmd, val) {
      restoreSelection();
      document.execCommand(cmd, false, val || null);
      saveSelection();
    }
    function insertHtmlAtCursor(html) {
      restoreSelection();
      var sel = window.getSelection();
      if (sel && sel.rangeCount) sel.collapseToEnd();   /* never replace selected text */
      document.execCommand("insertHTML", false, html);
      saveSelection();
    }
    function setStatus(msg, isError) {
      status.textContent = msg || "";
      status.style.color = isError ? "#b32d2e" : "#14532d";
      status.style.fontWeight = msg ? "600" : "";
    }
    wrap.querySelectorAll("[data-rich-cmd]").forEach(function(b){
      b.addEventListener("mousedown", function(e){ e.preventDefault(); });
      b.addEventListener("click", function(){
        var cmd = b.getAttribute("data-rich-cmd");
        if (cmd === "html") {
          if (!htmlMode) {
            source.value = cleanRichHtml(body.innerHTML);
            body.hidden = true; source.hidden = false; htmlMode = true;
            b.innerHTML = "👁 Visual"; b.classList.add("active");
          } else {
            body.innerHTML = richToHtml(source.value);
            source.hidden = true; body.hidden = false; htmlMode = false;
            b.innerHTML = "&lt;/&gt; HTML"; b.classList.remove("active");
          }
          return;
        }
        if (htmlMode) { setStatus("Switch back to Visual mode to use the toolbar.", true); return; }
        if (cmd === "bold") exec("bold");
        else if (cmd === "italic") exec("italic");
        else if (cmd === "underline") exec("underline");
        else if (cmd === "h2") exec("formatBlock", "H2");
        else if (cmd === "h3") exec("formatBlock", "H3");
        else if (cmd === "p") exec("formatBlock", "P");
        else if (cmd === "ul") exec("insertUnorderedList");
        else if (cmd === "ol") exec("insertOrderedList");
        else if (cmd === "quote") exec("formatBlock", "BLOCKQUOTE");
        else if (cmd === "clear") { exec("removeFormat"); exec("formatBlock", "P"); }
        else if (cmd === "link") {
          saveSelection();
          var url = window.prompt("Link URL (https://…):", "https://");
          if (!url || url === "https://") return;
          restoreSelection();
          var sel = window.getSelection();
          if (sel && !sel.isCollapsed) document.execCommand("createLink", false, url);
          else insertHtmlAtCursor("<a href='" + esc(url) + "'>" + esc(url) + "</a>");
        }
        else if (cmd === "image") {
          saveSelection();
          media.hidden = !media.hidden;
          if (!media.hidden && !ghToken())
            setStatus("⚠️ No GitHub token set — add one in Settings first to upload images. Inserting by URL still works.", true);
          else if (!media.hidden) setStatus("");
        }
      });
    });
    $("[data-rich-url-btn]", wrap).addEventListener("click", function(){
      var url = urlInput.value.trim();
      if (!url) { setStatus("Paste an image URL first.", true); return; }
      insertHtmlAtCursor("<p><img class='rich-img' src='" + esc(url) + "' alt=''></p><p><br></p>");
      urlInput.value = ""; media.hidden = true; setStatus("");
    });
    $("[data-rich-upload]", wrap).addEventListener("click", function(){
      saveSelection();
      if (!ghToken()) {
        setStatus("⚠️ No GitHub token set — go to Settings, paste your token, save, then upload. (Media uploads immediately; text still publishes later.)", true);
        return;
      }
      fileInput.click();
    });
    fileInput.addEventListener("change", function(){
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      setStatus("Uploading " + file.name + "…");
      uploadMediaImage(file).then(function(res){
        var preview = "";
        try { preview = URL.createObjectURL(res.blob); } catch (e) {}
        insertHtmlAtCursor("<p><img class='rich-img' src='" + esc(preview || res.path) + "' data-upload-src='" + esc(res.path) + "' alt='" + esc(res.alt) + "'></p><p><br></p>");
        media.hidden = true;
        setStatus("✅ Uploaded to " + res.path + " — it goes live with the next deploy. Remember to Publish Changes for the text.");
      }).catch(function(err){
        setStatus("❌ Upload failed: " + err.message, true);
      });
    });
    return {
      getHtml: function(){ return cleanRichHtml(htmlMode ? source.value : body.innerHTML); }
    };
  }
  /* Media: resize/compress large images, then commit the binary to
     assets/uploads/ in the store repo via the GitHub Contents API
     (same Settings token/repo as Publish). Name collisions get a
     -2, -3, … suffix instead of overwriting. */
  function blobToBase64(blob) {
    return blob.arrayBuffer().then(function(buf){
      var bytes = new Uint8Array(buf), bin = "", CH = 0x8000;
      for (var i = 0; i < bytes.length; i += CH)
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
      return btoa(bin);
    });
  }
  function prepareImage(file) {
    var type = (file.type || "").toLowerCase();
    if (type === "image/gif" || type === "image/svg+xml" || file.size < 400 * 1024)
      return Promise.resolve({ blob: file, ext: null });
    return new Promise(function(resolve){
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function(){
        var scale = Math.min(1, 1600 / img.naturalWidth);
        if (scale === 1 && file.size < 900 * 1024) { URL.revokeObjectURL(url); resolve({ blob: file, ext: null }); return; }
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        var outType = type === "image/png" ? "image/webp" : "image/jpeg";
        canvas.toBlob(function(blob){
          if (blob && blob.size < file.size)
            resolve({ blob: blob, ext: outType === "image/webp" ? "webp" : "jpg" });
          else resolve({ blob: file, ext: null });
        }, outType, 0.85);
      };
      img.onerror = function(){ URL.revokeObjectURL(url); resolve({ blob: file, ext: null }); };
      img.src = url;
    });
  }
  function uploadMediaImage(file) {
    if (!/^image\//.test(file.type || "")) return Promise.reject(new Error("that file is not an image."));
    var repo = (state.site && state.site.githubRepo) || "";
    if (!repo) return Promise.reject(new Error("no GitHub repo set in Settings."));
    var headers = { "Accept": "application/vnd.github+json", "Authorization": "Bearer " + ghToken() };
    return prepareImage(file).then(function(prep){
      var dot = file.name.lastIndexOf(".");
      var baseName = slugify(dot > 0 ? file.name.slice(0, dot) : file.name) || "image";
      var ext = prep.ext || (dot > 0 ? file.name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "png") || "png";
      var now = new Date();
      var stamp = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
      return blobToBase64(prep.blob).then(function(content){
        function attempt(n) {
          var name = stamp + "-" + baseName + (n > 1 ? "-" + n : "") + "." + ext;
          var path = "assets/uploads/" + name;
          var url = "https://api.github.com/repos/" + repo + "/contents/" + path;
          return fetch(url, { headers: headers }).then(function(r){
            if (r.ok) return attempt(n + 1);            /* name taken — suffix, never overwrite */
            if (r.status !== 404) throw new Error("GitHub check failed (" + r.status + ").");
            return fetch(url, { method: "PUT", headers: headers, body: JSON.stringify({
              message: "Admin media upload: " + path, content: content
            })}).then(function(r2){
              if (!r2.ok) return r2.json().catch(function(){ return {}; }).then(function(j){
                throw new Error("GitHub " + r2.status + ": " + (j.message || "upload failed") +
                  (r2.status === 401 || r2.status === 403 ? " — check the token in Settings." : ""));
              });
              return { path: "/" + path, blob: prep.blob, alt: baseName.replace(/-/g, " ") };
            });
          });
        }
        return attempt(1);
      });
    });
  }

  /* ---------- Tools list ---------- */
  function renderTools(c) {
    c.innerHTML = "<h1>Tools</h1><p class='sub'>Edit the catalogue, then <b>Publish Changes</b> to push tools.json to GitHub — Vercel redeploys automatically. Drafts stay off the public site.</p>"
      + "<div class='toolbar'><input class='search' id='t-search' type='search' placeholder='🔍 Search tools…'>"
      + "<a class='btn btn-sm' href='#add-tool'>➕ Add New</a>"
      + "<button class='btn btn-ghost btn-sm' id='export-btn'>⬇ Download tools.json</button></div>"
      + "<div class='panel'><div class='table-wrap'><table id='tools-table'>"
      + "<tr><th>Name</th><th>Product ID</th><th>Category</th><th>Prices (30d → Lifetime)</th><th>Download</th><th>Status</th><th>Featured</th><th>Actions</th></tr>"
      + state.tools.map(function(t){
          return "<tr data-search='"+esc((t.name+" "+t.product_id+" "+t.category).toLowerCase())+"'>"
            +"<td><b>"+esc(t.name)+"</b><div class='small muted'>"+esc(t.tagline)+"</div></td>"
            +"<td>"+esc(t.product_id)+"</td><td>"+esc(t.category)+"</td>"
            +"<td class='small'>"+toolPlans(t).map(function(p){return "$"+esc(p.price);}).join(" · ")+"</td>"
            +"<td>"+(hasDownloads(t)
                ? "<span class='badge dl' title='Download link added'>⬇ Added</span>"
                : "<span class='small muted' title='No download link yet'>—</span>")+"</td>"
            +"<td><span class='badge "+(t.status==="draft"?"draft":"pub")+"'>"+esc(t.status||"published")+"</span></td>"
            +"<td>"+(t.featured?"<span class='badge star'>★ Featured</span>":"")+"</td>"
            +"<td class='row-actions'><button class='btn btn-ghost btn-sm' data-edit='"+esc(t.slug)+"'>Edit</button>"
            +"<button class='btn btn-danger btn-sm' data-del='"+esc(t.slug)+"'>Delete</button></td></tr>";
        }).join("")
      + "</table></div></div>";
    $("#t-search", c).addEventListener("input", function(e){
      var q = e.target.value.toLowerCase();
      c.querySelectorAll("#tools-table tr[data-search]").forEach(function(tr){
        tr.style.display = tr.getAttribute("data-search").indexOf(q) !== -1 ? "" : "none";
      });
    });
    c.querySelectorAll("[data-edit]").forEach(function(b){
      b.addEventListener("click", function(){ location.hash = "#edit-tool/" + encodeURIComponent(b.getAttribute("data-edit")); });
    });
    c.querySelectorAll("[data-del]").forEach(function(b){
      b.addEventListener("click", function(){
        var slug = b.getAttribute("data-del");
        var t = state.tools.filter(function(x){return x.slug===slug;})[0];
        if (!confirm("Delete " + (t?t.name:slug) + " from the catalogue? This takes effect when you Publish.")) return;
        state.tools = state.tools.filter(function(x){return x.slug!==slug;});
        state.dirtyTools = true; markDirty(); renderTools(c);
      });
    });
    $("#export-btn", c).addEventListener("click", function(){ download("tools.json", JSON.stringify(state.tools,null,2)); });
  }
  function download(name, text) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], {type:"application/json"}));
    a.download = name; a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ---------- Edit / Add tool ---------- */
  function toolForm(c, t, isNew) {
    c.innerHTML = "<h1>"+(isNew?"Add New Tool":"Edit Tool")+"</h1><p class='sub'>Changes apply to the live catalogue after <b>Publish Changes</b>.</p>"
      + "<form id='tool-form' class='panel'><div class='form-grid'>"
      + field("Name","f-name",t.name,true)
      + field("Slug (URL)","f-slug",t.slug,true)
      + field("Product ID","f-pid",t.product_id,true)
      + "<div class='field'><label>Category</label><select id='f-cat'>"
      + CATS.map(function(x){return "<option"+(x===t.category?" selected":"")+">"+esc(x)+"</option>";}).join("") + "</select></div>"
      + "<div class='field full'><label>Tagline</label><input id='f-tag' value='"+esc(t.tagline)+"'></div>"
      + richEditorHtml("f-desc", "Description (HTML — formatting & images supported)", t.description, 170)
      + "<div class='field full'><label>Feature bullets (one per line)</label><textarea id='f-feat' rows='5'>"+esc((t.features||[]).join("\n"))+"</textarea></div>"
      + "<div class='field'><label>Status</label><select id='f-status'>"
      + "<option value='published'"+(t.status!=="draft"?" selected":"")+">Published</option>"
      + "<option value='draft'"+(t.status==="draft"?" selected":"")+">Draft (hidden)</option></select></div>"
      + "<div class='field'><label>Icon colour (hue 0–360)</label><input id='f-hue' type='number' min='0' max='360' value='"+(t.hue||260)+"'></div>"
      + "<div class='field full'><label style='font-size:1rem;margin-top:10px'>⬇ Download links</label>"
      + "<div class='small muted'>Direct download buttons on this tool's page. Leave empty to keep the trial button only. Dropbox links are switched to direct download (dl=1) automatically on save.</div></div>"
      + "<div class='field'><label>Download link — Setup (.exe)</label>"
      + "<input id='f-dl-exe' type='url' inputmode='url' placeholder='https://…/Setup.exe' value='"+esc(t.downloadExe||"")+"'></div>"
      + "<div class='field'><label>Download link — Zip</label>"
      + "<input id='f-dl-zip' type='url' inputmode='url' placeholder='https://…/Setup.zip' value='"+esc(t.downloadZip||"")+"'></div>"
      + "<div class='field full'><label style='font-size:1rem;margin-top:10px'>💲 This tool's prices (USD)</label>"
      + "<div class='small muted'>Each tool has its own prices — these four belong to <b>"+esc(t.name||"this tool")+"</b> only"
      + (isNew ? " (pre-filled from Settings → Default prices for new tools)" : "") + ".</div></div>"
      + toolPlans(t).map(function(p){
          return "<div class='field'><label>"+esc(p.label)+" price (USD)</label>"
            + "<input id='f-price-"+esc(p.key)+"' type='number' min='0' step='0.01' required value='"+esc(p.price)+"'></div>";
        }).join("")
      + "</div>"
      + "<label class='check'><input type='checkbox' id='f-featured'"+(t.featured?" checked":"")+"> ★ Featured on home page</label>"
      + "<div style='display:flex;gap:10px;margin-top:10px'><button class='btn' type='submit'>"+(isNew?"Add Tool":"Save Changes")+"</button>"
      + "<a class='btn btn-ghost' href='#tools'>← Back to Tools</a></div>"
      + "<div class='okbox' id='form-ok' style='display:none'></div></form>";
    function field(label,id,val,req){
      return "<div class='field'><label>"+label+"</label><input id='"+id+"' value='"+esc(val||"")+"'"+(req?" required":"")+"></div>";
    }
    var descEditor = initRichEditor(c, "f-desc", t.description);
    $("#tool-form", c).addEventListener("submit", function(e){
      e.preventDefault();
      var slug = $("#f-slug",c).value.trim().toLowerCase().replace(/[^a-z0-9-]/g,"-");
      var dup = state.tools.some(function(x){ return x.slug===slug && x!==t; });
      if (dup) { alert("Another tool already uses slug '" + slug + "'."); return; }
      t.name = $("#f-name",c).value.trim(); t.slug = slug;
      t.product_id = $("#f-pid",c).value.trim().toUpperCase();
      t.category = $("#f-cat",c).value; t.tagline = $("#f-tag",c).value.trim();
      t.description = descEditor.getHtml();
      t.features = $("#f-feat",c).value.split("\n").map(function(s){return s.trim();}).filter(Boolean);
      t.status = $("#f-status",c).value; t.hue = Number($("#f-hue",c).value)||260;
      t.downloadExe = normalizeDownload($("#f-dl-exe",c).value);
      t.downloadZip = normalizeDownload($("#f-dl-zip",c).value);
      t.featured = $("#f-featured",c).checked;
      t.plans = toolPlans(t).map(function(p){
        var v = Number($("#f-price-"+p.key, c).value);
        return { key:p.key, label:p.label, price:(isFinite(v) && v >= 0 ? v : p.price) };
      });
      if (isNew) state.tools.push(t);
      state.dirtyTools = true; markDirty();
      var ok = $("#form-ok",c);
      ok.style.display = "block";
      ok.innerHTML = "✅ Saved locally. Click <b>Publish Changes</b> (top bar) to push tools.json to GitHub — or export it from the Tools page.";
      if (isNew) setTimeout(function(){ location.hash = "#tools"; }, 900);
    });
  }
  function renderEditTool(c, slug) {
    var t = state.tools.filter(function(x){return x.slug===slug;})[0];
    if (!t) { c.innerHTML = "<h1>Tool not found</h1><p class='sub'><a href='#tools'>← Back to Tools</a></p>"; return; }
    toolForm(c, t, false);
  }
  function renderAddTool(c) {
    toolForm(c, { name:"", slug:"", product_id:"", category:CATS[0], tagline:"", description:"",
                  features:[], hue:260, featured:false, status:"draft",
                  downloadExe:"", downloadZip:"",
                  plans:defaultPlans() }, true);
  }


  /* ---------- Blogs / Articles ---------- */
  function slugify(s){ return String(s||"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""); }
  function renderBlogs(c) {
    var arts = state.articles.slice().sort(function(x,y){return String(y.date||"").localeCompare(String(x.date||""));});
    c.innerHTML = "<h1>Blogs</h1><p class='sub'>Articles for the public blog, then <b>Publish Changes</b> to push articles.json to GitHub — Vercel redeploys automatically. Drafts stay off the public site.</p>"
      + "<div class='toolbar'><input class='search' id='b-search' type='search' placeholder='🔍 Search articles…'>"
      + "<a class='btn btn-sm' href='#add-article'>➕ Add New</a>"
      + "<button class='btn btn-ghost btn-sm' id='export-articles-btn'>⬇ Download articles.json</button></div>"
      + "<div class='panel'><div class='table-wrap'><table id='blogs-table'>"
      + "<tr><th>Title</th><th>Date</th><th>Status</th><th>Tags</th><th>Actions</th></tr>"
      + arts.map(function(a){
          return "<tr data-search='"+esc((a.title+" "+(a.excerpt||"")+" "+(a.tags||[]).join(" ")).toLowerCase())+"'>"
            +"<td><b>"+esc(a.title)+"</b><div class='small muted'>"+esc(a.excerpt||"")+"</div></td>"
            +"<td>"+esc(a.date||"")+"</td>"
            +"<td><span class='badge "+(a.status==="draft"?"draft":"pub")+"'>"+esc(a.status||"published")+"</span></td>"
            +"<td>"+esc((a.tags||[]).join(", "))+"</td>"
            +"<td class='row-actions'><button class='btn btn-ghost btn-sm' data-edit-art='"+esc(a.slug)+"'>Edit</button>"
            +"<button class='btn btn-danger btn-sm' data-del-art='"+esc(a.slug)+"'>Delete</button></td></tr>";
        }).join("")
      + "</table></div></div>";
    $("#b-search", c).addEventListener("input", function(e){
      var q = e.target.value.toLowerCase();
      c.querySelectorAll("#blogs-table tr[data-search]").forEach(function(tr){
        tr.style.display = tr.getAttribute("data-search").indexOf(q) !== -1 ? "" : "none";
      });
    });
    c.querySelectorAll("[data-edit-art]").forEach(function(b){
      b.addEventListener("click", function(){ location.hash = "#edit-article/" + encodeURIComponent(b.getAttribute("data-edit-art")); });
    });
    c.querySelectorAll("[data-del-art]").forEach(function(b){
      b.addEventListener("click", function(){
        var slug = b.getAttribute("data-del-art");
        var a = state.articles.filter(function(x){return x.slug===slug;})[0];
        if (!confirm("Delete article \"" + (a?a.title:slug) + "\"? This takes effect when you Publish.")) return;
        state.articles = state.articles.filter(function(x){return x.slug!==slug;});
        state.dirtyArticles = true; markDirty(); renderBlogs(c);
      });
    });
    $("#export-articles-btn", c).addEventListener("click", function(){ download("articles.json", JSON.stringify(state.articles,null,2)); });
  }
  function articleForm(c, a, isNew) {
    c.innerHTML = "<h1>"+(isNew?"Add New Article":"Edit Article")+"</h1><p class='sub'>Changes apply to the live blog after <b>Publish Changes</b>. The body is a rich HTML editor — formatting, images, or raw HTML via the &lt;/&gt; toggle.</p>"
      + "<form id='article-form' class='panel'><div class='form-grid'>"
      + "<div class='field full'><label>Title</label><input id='a-title' required value='"+esc(a.title||"")+"'></div>"
      + "<div class='field'><label>Slug (URL)</label><input id='a-slug' required value='"+esc(a.slug||"")+"' placeholder='auto from title'></div>"
      + "<div class='field'><label>Date</label><input id='a-date' type='date' value='"+esc(a.date||"")+"'></div>"
      + "<div class='field full'><label>Excerpt</label><textarea id='a-excerpt' rows='2'>"+esc(a.excerpt||"")+"</textarea></div>"
      + richEditorHtml("a-body", "Body (HTML — formatting & images supported)", a.body, 340)
      + "<div class='field'><label>Tags (comma separated)</label><input id='a-tags' value='"+esc((a.tags||[]).join(", "))+"'></div>"
      + "<div class='field'><label>Status</label><select id='a-status'>"
      + "<option value='published'"+(a.status!=="draft"?" selected":"")+">Published</option>"
      + "<option value='draft'"+(a.status==="draft"?" selected":"")+">Draft (hidden)</option></select></div>"
      + "</div>"
      + "<div style='display:flex;gap:10px;margin-top:10px'><button class='btn' type='submit'>"+(isNew?"Add Article":"Save Changes")+"</button>"
      + "<a class='btn btn-ghost' href='#blogs'>← Back to Blogs</a></div>"
      + "<div class='okbox' id='art-ok' style='display:none'></div></form>";
    var bodyEditor = initRichEditor(c, "a-body", a.body);
    var titleEl = $("#a-title",c), slugEl = $("#a-slug",c), slugTouched = !!a.slug;
    slugEl.addEventListener("input", function(){ slugTouched = true; });
    titleEl.addEventListener("input", function(){ if (!slugTouched) slugEl.value = slugify(titleEl.value); });
    $("#article-form", c).addEventListener("submit", function(e){
      e.preventDefault();
      var slug = slugify(slugEl.value) || slugify(titleEl.value);
      var dup = state.articles.some(function(x){ return x.slug===slug && x!==a; });
      if (dup) { alert("Another article already uses slug '" + slug + "'."); return; }
      a.title = titleEl.value.trim(); a.slug = slug;
      a.date = $("#a-date",c).value || new Date().toISOString().slice(0,10);
      a.excerpt = $("#a-excerpt",c).value.trim();
      a.body = bodyEditor.getHtml();
      a.tags = $("#a-tags",c).value.split(",").map(function(s){return s.trim();}).filter(Boolean);
      a.status = $("#a-status",c).value;
      if (isNew) state.articles.push(a);
      state.dirtyArticles = true; markDirty();
      var ok = $("#art-ok",c);
      ok.style.display = "block";
      ok.innerHTML = "✅ Saved locally. Click <b>Publish Changes</b> (top bar) to push articles.json to GitHub — or export it from the Blogs page.";
      if (isNew) setTimeout(function(){ location.hash = "#blogs"; }, 900);
    });
  }
  function renderEditArticle(c, slug) {
    var a = state.articles.filter(function(x){return x.slug===slug;})[0];
    if (!a) { c.innerHTML = "<h1>Article not found</h1><p class='sub'><a href='#blogs'>← Back to Blogs</a></p>"; return; }
    articleForm(c, a, false);
  }
  function renderAddArticle(c) {
    articleForm(c, { title:"", slug:"", excerpt:"", body:"", date:new Date().toISOString().slice(0,10),
                     tags:[], status:"draft" }, true);
  }

  /* ---------- Sales ---------- */
  function renderSales(c) {
    var rows = (state.sales || []).map(function(s){
      return "<tr><td>"+esc((s.created_at||"").replace("T"," ").slice(0,16))+"</td><td>"+esc(s.product_id)+"</td><td>"+
        esc(s.plan)+"</td><td>"+esc(s.customer_email||"—")+"</td><td>"+money(s.amount_cents,s.currency)+
        "</td><td><span class='badge'>"+esc(s.status)+"</span></td></tr>";
    }).join("");
    c.innerHTML = "<h1>Sales</h1><p class='sub'>Latest 100 sales from the licensing API (Paddle auto-sale pipeline).</p>"
      + (state.apiError ? "<div class='note'>⚠️ "+esc(state.apiError)+"</div>" : "")
      + "<div class='panel'>" + (rows
        ? "<div class='table-wrap'><table><tr><th>Date</th><th>Product</th><th>Plan</th><th>Customer</th><th>Amount</th><th>Status</th></tr>"+rows+"</table></div>"
        : "<p class='muted'>No sales to show yet." + (adminKey()?"":" Log in with your ADMIN_API_KEY first.") + "</p>")
      + "</div>";
  }

  /* ---------- Licences ---------- */
  function renderLicences(c) {
    var rows = (state.licences || []).map(function(l, i){
      var canDeact = l.license_key && l.device_id;
      return "<tr data-search='"+esc(((l.email||l.customer_email||"")+" "+(l.product_id||"")+" "+(l.license_key||"")).toLowerCase())+"'>"
        +"<td>"+esc(l.email||l.customer_email||"—")+"</td><td>"+esc(l.product_id||"")+"</td><td>"+esc(l.plan||"")+"</td>"
        +"<td><span class='badge'>"+esc(l.status||"")+"</span></td><td>"+esc((l.expires_at||"Never").slice(0,10))+"</td>"
        +"<td>"+esc(l.devices!=null?l.devices:(l.max_devices!=null?l.max_devices:"—"))+"</td>"
        +"<td class='row-actions'><button class='btn btn-danger btn-sm' data-deact='"+i+"'"+(canDeact?"":" disabled title='Needs license key + device id'")+">Deactivate</button></td></tr>";
    }).join("");
    c.innerHTML = "<h1>Licences</h1><p class='sub'>Licence records from the licensing API.</p>"
      + (state.apiError ? "<div class='note'>⚠️ "+esc(state.apiError)+"</div>" : "")
      + "<div class='toolbar'><input class='search' id='l-search' type='search' placeholder='🔍 Search email / product / key…'>"
      + "<a class='btn btn-sm' href='#create-key'>🎫 Create Key</a></div>"
      + "<div class='panel'>" + (rows
        ? "<div class='table-wrap'><table id='lic-table'><tr><th>Email</th><th>Product</th><th>Plan</th><th>Status</th><th>Expires</th><th>Devices</th><th>Actions</th></tr>"+rows+"</table></div>"
        : "<p class='muted'>No licence list available. Note: the current Worker exposes <b>POST /api/admin/licenses</b> (create) but no <b>GET</b> list endpoint yet — add one to the Worker to populate this table. Creating keys works today.</p>")
      + "</div>"
      + (state.products ? "<div class='panel'><h2>Registered products ("+state.products.length+")</h2><p class='small muted'>"
          + state.products.map(function(p){return esc(p.id)+" ("+esc(p.status)+")";}).join(" · ") + "</p></div>" : "");
    var s = $("#l-search", c);
    if (s) s.addEventListener("input", function(e){
      var q = e.target.value.toLowerCase();
      c.querySelectorAll("#lic-table tr[data-search]").forEach(function(tr){
        tr.style.display = tr.getAttribute("data-search").indexOf(q) !== -1 ? "" : "none";
      });
    });
    c.querySelectorAll("[data-deact]").forEach(function(b){
      b.addEventListener("click", function(){
        var l = state.licences[Number(b.getAttribute("data-deact"))];
        if (!confirm("Deactivate this device for " + l.product_id + "?")) return;
        api("/api/deactivate", { method:"POST", body:{ license_key:l.license_key, product_id:l.product_id, device_id:l.device_id } })
          .then(function(){ alert("Device deactivated."); loadLicensing().then(route); })
          .catch(function(e){ alert("Deactivate failed: " + e.message); });
      });
    });
  }

  /* ---------- Create Key ---------- */
  function renderCreateKey(c) {
    var opts = state.tools.map(function(t){
      return "<option value='"+esc(t.product_id)+"'>"+esc(t.name)+" ("+esc(t.product_id)+")</option>";
    }).join("");
    c.innerHTML = "<h1>Create Licence Key</h1><p class='sub'>Creates a real MDF- key via the licensing API. The key is shown <b>once</b> — copy it immediately; the server stores only its hash.</p>"
      + (state.apiError ? "<div class='note'>⚠️ "+esc(state.apiError)+"</div>" : "")
      + "<form id='key-form' class='panel'><div class='form-grid'>"
      + "<div class='field'><label>Product</label><select id='k-product'>"+opts+"</select></div>"
      + "<div class='field'><label>Plan</label><select id='k-plan'>"
      + "<option value='30_days'>30 Days</option><option value='90_days'>90 Days</option>"
      + "<option value='180_days'>180 Days</option><option value='lifetime' selected>Lifetime</option></select></div>"
      + "<div class='field'><label>Customer name *</label><input id='k-name' required placeholder='Customer name'></div>"
      + "<div class='field'><label>Customer email</label><input id='k-email' type='email' placeholder='customer@example.com'></div>"
      + "<div class='field'><label>Max devices (0 = unlimited)</label><input id='k-devices' type='number' min='0' max='1000' value='1'></div>"
      + "<div class='field'><label>Note / company</label><input id='k-note' placeholder='Optional note'></div>"
      + "</div><button class='btn' type='submit' id='k-submit'>🎫 Generate Key</button>"
      + "<div class='err' id='k-err'></div><div id='k-result'></div></form>";
    $("#key-form", c).addEventListener("submit", function(e){
      e.preventDefault();
      var btn = $("#k-submit",c), err = $("#k-err",c), out = $("#k-result",c);
      btn.disabled = true; err.style.display = "none"; out.innerHTML = "";
      api("/api/admin/licenses", { method:"POST", body:{
        customer_name: $("#k-name",c).value.trim(),
        email: $("#k-email",c).value.trim() || undefined,
        company: $("#k-note",c).value.trim() || undefined,
        product_id: $("#k-product",c).value,
        plan: $("#k-plan",c).value,
        max_devices: Number($("#k-devices",c).value)
      }}).then(function(j){
        out.innerHTML = "<div class='okbox'>✅ Licence created for <b>"+esc(j.product_id)+"</b> ("+esc(j.plan)+
          (j.expires_at ? ", expires "+esc(j.expires_at.slice(0,10)) : ", never expires")+
          "). <b>Copy the key now — it will not be shown again.</b></div>"
          + "<div class='key-out' id='k-key'>"+esc(j.license_key)+"</div>"
          + "<button class='btn btn-ghost btn-sm' id='k-copy' type='button'>📋 Copy key</button>";
        $("#k-copy",c).addEventListener("click", function(){
          navigator.clipboard.writeText(j.license_key).then(function(){ $("#k-copy",c).textContent = "✅ Copied"; });
        });
      }).catch(function(ex){
        err.textContent = "Could not create key: " + ex.message +
          (/failed to fetch|network/i.test(ex.message) ? " — " + CORS_NOTE : "");
        err.style.display = "block";
      }).then(function(){ btn.disabled = false; });
    });
  }

  /* ---------- Settings ---------- */
  function renderSettings(c) {
    var s = state.site;
    var planFields = s.plans.map(function(p,i){
      return "<div class='field'><label>Default "+esc(p.label)+" price (USD)</label>"
        + "<input type='number' min='0' step='0.01' data-plan='"+i+"' value='"+p.price+"'></div>";
    }).join("");
    c.innerHTML = "<h1>Settings</h1><p class='sub'>Store settings publish to <b>site.json</b> with the same Publish flow. Tokens stay in this tab only.</p>"
      + "<form id='set-form' class='panel'><h2>Store</h2><div class='form-grid'>"
      + "<div class='field'><label>Store name</label><input id='s-name' value='"+esc(s.storeName)+"'></div>"
      + "<div class='field'><label>Support email</label><input id='s-email' value='"+esc(s.supportEmail)+"'></div>"
      + "<div class='field'><label>Store support email</label><input id='s-email2' value='"+esc(s.supportEmail2||"support@masoomdev.store")+"'></div>"
      + "<div class='field'><label>WhatsApp</label><input id='s-whatsapp' value='"+esc(s.whatsapp||"+92-3414928858")+"'></div>"
      + "</div><h2 style='margin-top:22px'>Default prices for new tools</h2>"
      + "<p class='small muted'>These are only pre-filled when you <b>Add New Tool</b>. Every existing tool keeps its own prices — edit those in <b>Tools → Edit</b>. Changing these defaults does <b>not</b> change any existing tool.</p>"
      + "<div class='form-grid'>" + planFields
      + "</div><h2 style='margin-top:22px'>Publishing (GitHub → Vercel)</h2><div class='form-grid'>"
      + "<div class='field'><label>GitHub repo (owner/name)</label><input id='s-repo' value='"+esc(s.githubRepo)+"'></div>"
      + "<div class='field'><label>GitHub token (session only, never saved to site)</label>"
      + "<input id='s-token' type='password' autocomplete='off' placeholder='"+(ghToken()?"•••••• (saved for this tab)":"Paste fine-grained token with Contents read/write")+"'></div>"
      + "</div><p class='small muted'>Publish commits tools.json / site.json via the GitHub Contents API; Vercel redeploys automatically. No token? Use <b>Download tools.json</b> on the Tools page and commit it yourself.</p>"
      + "<h2 style='margin-top:22px'>Licensing API</h2><div class='form-grid'>"
      + "<div class='field'><label>API endpoint</label><input id='s-api' value='"+esc(s.apiBase)+"'></div>"
      + "<div class='field'><label>Admin key</label><input type='password' disabled value='"+(adminKey()?"•••••• (this tab)":"not set")+"'></div>"
      + "</div>"
      + "<div style='display:flex;gap:10px;margin-top:8px'><button class='btn' type='submit'>Save Settings</button>"
      + "<button class='btn btn-ghost' type='button' id='export-site'>⬇ Download site.json</button></div>"
      + "<div class='okbox' id='set-ok' style='display:none'></div></form>";
    $("#set-form", c).addEventListener("submit", function(e){
      e.preventDefault();
      s.storeName = $("#s-name",c).value.trim();
      s.supportEmail = $("#s-email",c).value.trim();
      s.supportEmail2 = $("#s-email2",c).value.trim();
      s.whatsapp = $("#s-whatsapp",c).value.trim();
      s.githubRepo = $("#s-repo",c).value.trim();
      s.apiBase = $("#s-api",c).value.trim().replace(/\/$/,"");
      c.querySelectorAll("[data-plan]").forEach(function(inp){
        s.plans[Number(inp.getAttribute("data-plan"))].price = Number(inp.value);
      });
      var tok = $("#s-token",c).value.trim();
      if (tok) { try { sessionStorage.setItem("md-gh-token", tok); } catch(err){} }
      state.dirtySite = true; markDirty();
      var ok = $("#set-ok",c); ok.style.display = "block";
      ok.innerHTML = "✅ Settings saved locally. Click <b>Publish Changes</b> to push site.json to GitHub.";
    });
    $("#export-site", c).addEventListener("click", function(){ download("site.json", JSON.stringify(state.site,null,2)); });
  }

  /* ---------- Publish via GitHub Contents API ---------- */
  function b64(str){ return btoa(unescape(encodeURIComponent(str))); }
  function ghPut(path, content) {
    var repo = state.site.githubRepo;
    var url = "https://api.github.com/repos/" + repo + "/contents/" + path;
    var headers = { "Accept": "application/vnd.github+json", "Authorization": "Bearer " + ghToken() };
    return fetch(url, { headers: headers }).then(function(r){
      return r.ok ? r.json() : {};
    }).then(function(cur){
      return fetch(url, { method: "PUT", headers: headers, body: JSON.stringify({
        message: "Admin publish: update " + path,
        content: b64(content),
        sha: cur.sha || undefined
      })});
    }).then(function(r){
      if (!r.ok) return r.json().catch(function(){return{};}).then(function(j){
        throw new Error("GitHub " + r.status + ": " + (j.message || "publish failed"));
      });
      return r.json();
    });
  }
  function publish() {
    if (!ghToken()) {
      alert("No GitHub token set. Add one in Settings (session only), or use the Download buttons on the Tools/Blogs pages as the fallback.");
      location.hash = "#settings"; return;
    }
    var btn = $("#publish-btn"); btn.disabled = true; btn.textContent = "Publishing…";
    var jobs = [];
    if (state.dirtyTools) jobs.push(ghPut("tools.json", JSON.stringify(state.tools, null, 2) + "\n"));
    if (state.dirtyArticles) jobs.push(ghPut("articles.json", JSON.stringify(state.articles, null, 2) + "\n"));
    if (state.dirtySite) jobs.push(ghPut("site.json", JSON.stringify(state.site, null, 2) + "\n"));
    Promise.all(jobs).then(function(){
      state.dirtyTools = state.dirtyArticles = state.dirtySite = false; markDirty();
      alert("✅ Published to GitHub. Vercel will redeploy masoomdev.store automatically.");
    }).catch(function(e){
      alert("Publish failed: " + e.message);
      markDirty();
    });
  }

  /* ---------- login / logout ----------
     The admin is LOCKED behind the ADMIN_API_KEY: the shell is shown
     only after the key verifies against the licensing API
     (GET /api/admin/products with the Bearer key). There is no
     continue-without-key path — a wrong key or an unreachable API
     both stay on the login screen. */
  function verifyAndEnter() {
    return loadLocal().then(function(){
      return api("/api/admin/products");
    }).then(function(){
      return loadLicensing();
    }).then(showShell);
  }
  function loginFailed(ex) {
    var msg = String((ex && ex.message) || ex);
    try { sessionStorage.removeItem("md-admin-key"); } catch(e){}
    var err = $("#login-err");
    if (/unauthorized|401/i.test(msg)) {
      err.textContent = "❌ Wrong key — the licensing API rejected it (401). Check the ADMIN_API_KEY and try again.";
    } else {
      err.textContent = "⚠️ Server se rabta nahi ho saka — could not reach the licensing API " +
        "to verify the key. Internet connection check karke dobara try karein. " +
        "Admin key ke baghair nahi khulega.";
    }
    err.style.display = "block";
  }
  document.addEventListener("DOMContentLoaded", function(){
    $("#hamb").addEventListener("click", function(){ $("#sidebar").classList.toggle("open"); });
    $("#publish-btn").addEventListener("click", publish);
    $("#logout-btn").addEventListener("click", function(){
      try { sessionStorage.removeItem("md-admin-key"); sessionStorage.removeItem("md-gh-token"); } catch(e){}
      location.hash = ""; location.reload();
    });
    $("#login-form").addEventListener("submit", function(e){
      e.preventDefault();
      var key = $("#admin-key").value.trim();
      var err = $("#login-err"), btn = $("#login-btn");
      if (!key) return;
      btn.disabled = true; btn.textContent = "Checking…"; err.style.display = "none";
      try { sessionStorage.setItem("md-admin-key", key); } catch(ex){}
      verifyAndEnter().catch(loginFailed).then(function(){
        btn.disabled = false; btn.textContent = "Unlock admin";
      });
    });
    /* Same-tab reload: silently re-verify the session key; only a
       verified key opens the shell, anything else returns to login. */
    if (adminKey()) {
      var btn = $("#login-btn");
      btn.disabled = true; btn.textContent = "Checking saved key…";
      verifyAndEnter().catch(loginFailed).then(function(){
        btn.disabled = false; btn.textContent = "Unlock admin";
      });
    }
  });
})();
