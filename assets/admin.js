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

  /* ---------- Tools list ---------- */
  function renderTools(c) {
    c.innerHTML = "<h1>Tools</h1><p class='sub'>Edit the catalogue, then <b>Publish Changes</b> to push tools.json to GitHub — Vercel redeploys automatically. Drafts stay off the public site.</p>"
      + "<div class='toolbar'><input class='search' id='t-search' type='search' placeholder='🔍 Search tools…'>"
      + "<a class='btn btn-sm' href='#add-tool'>➕ Add New</a>"
      + "<button class='btn btn-ghost btn-sm' id='export-btn'>⬇ Download tools.json</button></div>"
      + "<div class='panel'><div class='table-wrap'><table id='tools-table'>"
      + "<tr><th>Name</th><th>Product ID</th><th>Category</th><th>Prices (30d → Lifetime)</th><th>Status</th><th>Featured</th><th>Actions</th></tr>"
      + state.tools.map(function(t){
          return "<tr data-search='"+esc((t.name+" "+t.product_id+" "+t.category).toLowerCase())+"'>"
            +"<td><b>"+esc(t.name)+"</b><div class='small muted'>"+esc(t.tagline)+"</div></td>"
            +"<td>"+esc(t.product_id)+"</td><td>"+esc(t.category)+"</td>"
            +"<td class='small'>"+toolPlans(t).map(function(p){return "$"+esc(p.price);}).join(" · ")+"</td>"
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
      + "<div class='field full'><label>Description</label><textarea id='f-desc' rows='3'>"+esc(t.description||"")+"</textarea></div>"
      + "<div class='field full'><label>Feature bullets (one per line)</label><textarea id='f-feat' rows='5'>"+esc((t.features||[]).join("\n"))+"</textarea></div>"
      + "<div class='field'><label>Status</label><select id='f-status'>"
      + "<option value='published'"+(t.status!=="draft"?" selected":"")+">Published</option>"
      + "<option value='draft'"+(t.status==="draft"?" selected":"")+">Draft (hidden)</option></select></div>"
      + "<div class='field'><label>Icon colour (hue 0–360)</label><input id='f-hue' type='number' min='0' max='360' value='"+(t.hue||260)+"'></div>"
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
    $("#tool-form", c).addEventListener("submit", function(e){
      e.preventDefault();
      var slug = $("#f-slug",c).value.trim().toLowerCase().replace(/[^a-z0-9-]/g,"-");
      var dup = state.tools.some(function(x){ return x.slug===slug && x!==t; });
      if (dup) { alert("Another tool already uses slug '" + slug + "'."); return; }
      t.name = $("#f-name",c).value.trim(); t.slug = slug;
      t.product_id = $("#f-pid",c).value.trim().toUpperCase();
      t.category = $("#f-cat",c).value; t.tagline = $("#f-tag",c).value.trim();
      t.description = $("#f-desc",c).value.trim();
      t.features = $("#f-feat",c).value.split("\n").map(function(s){return s.trim();}).filter(Boolean);
      t.status = $("#f-status",c).value; t.hue = Number($("#f-hue",c).value)||260;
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
    c.innerHTML = "<h1>"+(isNew?"Add New Article":"Edit Article")+"</h1><p class='sub'>Changes apply to the live blog after <b>Publish Changes</b>. Body: blank line = new paragraph, <b>## </b> = heading, <b>- </b> = bullet.</p>"
      + "<form id='article-form' class='panel'><div class='form-grid'>"
      + "<div class='field full'><label>Title</label><input id='a-title' required value='"+esc(a.title||"")+"'></div>"
      + "<div class='field'><label>Slug (URL)</label><input id='a-slug' required value='"+esc(a.slug||"")+"' placeholder='auto from title'></div>"
      + "<div class='field'><label>Date</label><input id='a-date' type='date' value='"+esc(a.date||"")+"'></div>"
      + "<div class='field full'><label>Excerpt</label><textarea id='a-excerpt' rows='2'>"+esc(a.excerpt||"")+"</textarea></div>"
      + "<div class='field full'><label>Body</label><textarea id='a-body' rows='14'>"+esc((a.body||[]).join("\n\n"))+"</textarea></div>"
      + "<div class='field'><label>Tags (comma separated)</label><input id='a-tags' value='"+esc((a.tags||[]).join(", "))+"'></div>"
      + "<div class='field'><label>Status</label><select id='a-status'>"
      + "<option value='published'"+(a.status!=="draft"?" selected":"")+">Published</option>"
      + "<option value='draft'"+(a.status==="draft"?" selected":"")+">Draft (hidden)</option></select></div>"
      + "</div>"
      + "<div style='display:flex;gap:10px;margin-top:10px'><button class='btn' type='submit'>"+(isNew?"Add Article":"Save Changes")+"</button>"
      + "<a class='btn btn-ghost' href='#blogs'>← Back to Blogs</a></div>"
      + "<div class='okbox' id='art-ok' style='display:none'></div></form>";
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
      a.body = $("#a-body",c).value.split(/\n\s*\n/).map(function(s){return s.trim();}).filter(Boolean);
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
    articleForm(c, { title:"", slug:"", excerpt:"", body:[], date:new Date().toISOString().slice(0,10),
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

  /* ---------- login / logout ---------- */
  function enter() {
    return loadLocal().then(loadLicensing).then(showShell);
  }
  document.addEventListener("DOMContentLoaded", function(){
    $("#hamb").addEventListener("click", function(){ $("#sidebar").classList.toggle("open"); });
    $("#publish-btn").addEventListener("click", publish);
    $("#logout-btn").addEventListener("click", function(){
      try { sessionStorage.removeItem("md-admin-key"); sessionStorage.removeItem("md-gh-token"); } catch(e){}
      location.hash = ""; location.reload();
    });
    $("#cms-only").addEventListener("click", function(e){ e.preventDefault(); enter(); });
    $("#login-form").addEventListener("submit", function(e){
      e.preventDefault();
      var key = $("#admin-key").value.trim();
      var err = $("#login-err"), btn = $("#login-btn");
      if (!key) return;
      btn.disabled = true; btn.textContent = "Checking…"; err.style.display = "none";
      try { sessionStorage.setItem("md-admin-key", key); } catch(ex){}
      loadLocal().then(function(){
        return api("/api/admin/products");
      }).then(function(){
        return loadLicensing();
      }).then(showShell).catch(function(ex){
        var msg = String(ex.message || ex);
        if (/unauthorized|401/i.test(msg)) {
          try { sessionStorage.removeItem("md-admin-key"); } catch(e2){}
          err.textContent = "❌ Wrong key — the licensing API rejected it (401). Check the ADMIN_API_KEY and try again.";
          err.style.display = "block";
        } else {
          err.innerHTML = "⚠️ " + esc(CORS_NOTE) +
            "<br><br><button class='btn btn-ghost btn-sm' id='login-anyway' type='button'>Continue to content manager anyway →</button>";
          err.style.display = "block";
          var b = $("#login-anyway");
          if (b) b.addEventListener("click", function(){ loadLicensing().then(showShell); });
        }
      }).then(function(){ btn.disabled = false; btn.textContent = "Log in"; });
    });
    if (adminKey()) enter();
  });
})();
