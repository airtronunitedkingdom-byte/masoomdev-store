/* Runtime hydration: catalogue, featured, tool-page body and prices
   reflect the published tools.json / site.json without regeneration.
   Pricing is PER TOOL: each tool's own "plans" in tools.json win;
   site.json "plans" are only defaults for new tools / fallback for a
   tool with no plans. Static titles/meta/OG stay as generated (SEO).
   Draft tools are hidden. */
(function () {
  "use strict";
  var script = document.currentScript;
  var base = script ? script.src.replace(/assets\/hydrate\.js.*$/, "") : "./";
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function initials(n){var c=n.replace(/[^A-Z]/g,"");return c.length>=2?c.slice(0,2):n.slice(0,2);}
  function prefix(){ return (location.pathname.indexOf("/tools/") !== -1 || location.pathname.indexOf("/articles/") !== -1) ? "../" : ""; }
  function money(v){ var n = Number(v); return isFinite(n) ? "$" + (n % 1 === 0 ? String(n) : String(Math.round(n*100)/100)) : "$" + v; }
  /* Per-tool direct downloads. Dropbox share links are normalised to
     dl=1 so a click downloads the file instead of opening the
     Dropbox preview page; other hosts are left untouched. */
  function downloadUrl(u){
    u = String(u || "").trim();
    if (!/^https?:\/\//i.test(u)) return "";
    try {
      var url = new URL(u);
      if (/(^|\.)dropbox\.com$/i.test(url.hostname)) {
        if (url.searchParams.get("dl") === "0") url.searchParams.set("dl", "1");
        else if (!url.searchParams.has("dl") && !url.searchParams.has("raw")) url.searchParams.set("dl", "1");
        return url.toString();
      }
    } catch(e) { return ""; }
    return u;
  }
  function downloadButtons(t, side){
    var exe = downloadUrl(t.downloadExe), zip = downloadUrl(t.downloadZip);
    if (!exe && !zip) return "";
    var out = "";
    if (exe) out += '<a class="btn btn-primary" href="'+esc(exe)+'" rel="noopener">⬇ Download Setup (.exe)</a>';
    if (zip) out += '<a class="btn '+(exe ? "btn-ghost" : "btn-primary")+'" href="'+esc(zip)+'" rel="noopener">⬇ Download Zip</a>';
    out += '<p class="dl-note">Free 30-day trial included — full features, no card, no account.</p>';
    return side ? out : '<div class="tool-downloads" id="tool-downloads">'+out+'</div>';
  }
  /* This tool's own plans; site defaults fill any missing plan. */
  function plansFor(t, defaults){
    var own = {};
    (t.plans || []).forEach(function(p){ if (p && p.key) own[p.key] = p; });
    var base = (defaults && defaults.length) ? defaults : (t.plans || []);
    return base.map(function(d){
      var p = own[d.key] || {};
      return { key: d.key, label: p.label || d.label, price: (p.price != null ? p.price : d.price) };
    });
  }
  function priceOf(t, defaults, key){
    var ps = plansFor(t, defaults);
    for (var i = 0; i < ps.length; i++) if (ps[i].key === key) return ps[i].price;
    return null;
  }
  function card(t, defaults){
    var search = esc((t.name+" "+t.product_id+" "+t.category+" "+t.tagline).toLowerCase());
    var from = priceOf(t, defaults, "30d");
    return '<article class="card" data-cat="'+esc(t.category)+'" data-search="'+search+'">'
      +'<div style="display:flex;gap:14px;align-items:center"><div class="tile" style="--hue:'+(t.hue||260)+'">'+esc(initials(t.name))+'</div>'
      +'<div><h3><a href="'+prefix()+'tools/'+esc(t.slug)+'.html">'+esc(t.name)+'</a></h3><span class="pid">'+esc(t.product_id)+'</span></div></div>'
      +'<p class="tag">'+esc(t.tagline)+'</p>'
      +'<div class="card-foot"><span class="chip">'+esc(t.category)+'</span>'
      +((downloadUrl(t.downloadExe) || downloadUrl(t.downloadZip))
        ? '<span class="chip dl-chip" title="Direct download available">⬇ Download</span>' : '')
      +(from != null ? '<span class="from-price">From '+money(from)+'</span>' : '')
      +'<a class="btn btn-ghost btn-sm" href="'+prefix()+'tools/'+esc(t.slug)+'.html">View tool →</a></div></article>';
  }

  function articleCard(a){
    var search = esc((a.title+" "+(a.excerpt||"")+" "+(a.tags||[]).join(" ")).toLowerCase());
    var tags = (a.tags||[]).map(function(t){return '<span class="chip">'+esc(t)+'</span> ';}).join("");
    return '<article class="card blog-card" data-search="'+search+'">'
      +'<div class="small muted">'+esc(a.date||"")+'</div>'
      +'<h3 style="margin:6px 0"><a href="'+prefix()+'articles/'+esc(a.slug)+'.html">'+esc(a.title)+'</a></h3>'
      +'<p class="tag">'+esc(a.excerpt||"")+'</p>'
      +'<div class="card-foot"><span>'+tags+'</span>'
      +'<a class="btn btn-ghost btn-sm" href="'+prefix()+'articles/'+esc(a.slug)+'.html">Read article →</a></div></article>';
  }

  /* Rich HTML (tool description / article body): stored as an HTML
     string. Legacy values still render: article body arrays and
     plain-text strings become paragraphs/headings/lists. */
  function richHtml(value){
    if (Array.isArray(value)) {
      var out=[], inList=false;
      value.forEach(function(raw){
        var p=String(raw||"").trim(); if(!p) return;
        if(p.indexOf("- ")===0){ if(!inList){out.push("<ul>");inList=true;} out.push("<li>"+esc(p.slice(2).trim())+"</li>"); return; }
        if(inList){out.push("</ul>");inList=false;}
        if(p.indexOf("## ")===0) out.push("<h2>"+esc(p.slice(3).trim())+"</h2>");
        else if(p.indexOf("# ")===0) out.push("<h2>"+esc(p.slice(2).trim())+"</h2>");
        else if(p.indexOf("### ")===0) out.push("<h3>"+esc(p.slice(4).trim())+"</h3>");
        else out.push("<p>"+esc(p)+"</p>");
      });
      if(inList) out.push("</ul>");
      return cleanRich(out.join("\n"));
    }
    var s=String(value||"").trim();
    if(!s) return "";
    if(/<\/?[a-z][^>]*>/i.test(s)) return cleanRich(s);
    return s.split(/\n\s*\n/).map(function(p){
      return "<p>"+esc(p.trim()).replace(/\n/g,"<br>")+"</p>";
    }).join("\n");
  }
  function cleanRich(html){
    var doc=new DOMParser().parseFromString(String(html||""),"text/html");
    doc.querySelectorAll("script,iframe,object,embed,form,link,meta,base").forEach(function(el){el.remove();});
    doc.querySelectorAll("*").forEach(function(el){
      Array.prototype.slice.call(el.attributes).forEach(function(at){
        var n=at.name.toLowerCase(), v=String(at.value||"").trim().toLowerCase();
        if(n.indexOf("on")===0) el.removeAttribute(at.name);
        else if((n==="href"||n==="src")&&v.indexOf("javascript:")===0) el.removeAttribute(at.name);
      });
      if(el.tagName==="IMG"){ el.classList.add("rich-img"); el.setAttribute("loading","lazy");
        if(!el.getAttribute("alt")) el.setAttribute("alt",""); }
    });
    return doc.body.innerHTML;
  }
  function bodyHtml(body){ return richHtml(body); }
  function legacyBodyHtml(body){
    var out=[], inList=false;
    (body||[]).forEach(function(raw){
      var p=String(raw||"").trim(); if(!p) return;
      if(p.indexOf("- ")===0){ if(!inList){out.push("<ul>");inList=true;} out.push("<li>"+esc(p.slice(2).trim())+"</li>"); return; }
      if(inList){out.push("</ul>");inList=false;}
      if(p.indexOf("## ")===0) out.push("<h2>"+esc(p.slice(3).trim())+"</h2>");
      else if(p.indexOf("# ")===0) out.push("<h2>"+esc(p.slice(2).trim())+"</h2>");
      else out.push("<p>"+esc(p)+"</p>");
    });
    if(inList) out.push("</ul>");
    return out.join("\n");
  }
  function renderArticles(articles){
    if(!articles || !articles.length) return;
    var pub = articles.filter(function(a){return a.status!=="draft";})
      .sort(function(x,y){return String(y.date||"").localeCompare(String(x.date||""));});
    var grid=document.getElementById("blog-grid");
    if(grid){ grid.innerHTML=pub.map(articleCard).join(""); if(window.MD_initBlog) window.MD_initBlog(); }
    var latest=document.getElementById("latest-articles");
    if(latest && pub.length) latest.innerHTML=pub.slice(0,3).map(articleCard).join("");
    var main=document.querySelector("main[data-article-slug], main[data-article-template]");
    if(main){
      var slug=main.getAttribute("data-article-slug");
      if(!slug){ try{ slug=new URLSearchParams(location.search).get("slug"); }catch(e){} }
      var a=articles.filter(function(x){return x.slug===slug;})[0];
      var root=document.getElementById("article-root") || main.querySelector(".article-prose");
      if(!a || a.status==="draft"){
        if(root) root.innerHTML='<div style="text-align:center;padding:40px 20px"><div style="font-size:3rem">🧭</div>'
          +'<h1>Article not available</h1><p class="lead" style="margin-inline:auto">It may have been unpublished. Browse the rest of the blog.</p>'
          +'<p><a class="btn btn-primary" href="'+prefix()+'blog.html">All articles</a></p></div>';
        document.title="Article not available — MasoomDev Blog";
        return;
      }
      document.title=a.title+" — MasoomDev Blog";
      var md=document.querySelector('meta[name="description"]'); if(md&&a.excerpt) md.setAttribute("content",a.excerpt);
      var ogt=document.querySelector('meta[property="og:title"]'); if(ogt) ogt.setAttribute("content",a.title+" — MasoomDev Blog");
      var ogd=document.querySelector('meta[property="og:description"]'); if(ogd&&a.excerpt) ogd.setAttribute("content",a.excerpt);
      if(root){
        var tags=(a.tags||[]).map(function(t){return '<span class="chip">'+esc(t)+'</span> ';}).join("");
        root.innerHTML='<div class="crumb"><a href="'+prefix()+'index.html">Store</a> › <a href="'+prefix()+'blog.html">Blog</a> › '+esc(a.title)+'</div>'
          +'<div class="eyebrow">Blog · '+esc(a.date||"")+'</div>'
          +'<h1 id="article-title" style="font-size:clamp(1.8rem,4vw,2.6rem);margin:8px 0">'+esc(a.title)+'</h1>'
          +'<p class="lead" id="article-excerpt">'+esc(a.excerpt||"")+'</p>'
          +'<div id="article-tags" style="margin:10px 0 4px">'+tags+'</div>'
          +'<div id="article-body">'+bodyHtml(a.body)+'</div>'
          +'<hr style="border:0;border-top:1px solid var(--border);margin:36px 0">'
          +'<p><a class="btn btn-primary" href="https://masoomdev.online/apps/">Try a tool free for 30 days</a> '
          +'<a class="btn btn-ghost" href="'+prefix()+'blog.html">← All articles</a></p>';
      }
    }
  }
  function getJSON(name){ return fetch(base+name,{cache:"no-cache"}).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}); }

  document.addEventListener("DOMContentLoaded", function(){
    Promise.all([getJSON("tools.json"), getJSON("site.json"), getJSON("articles.json")]).then(function(res){
      var tools = res[0], site = res[1];
      renderArticles(res[2]);
      if (!tools || !tools.length) return;
      var defaults = (site && site.plans) || [];
      var pub = tools.filter(function(t){ return t.status !== "draft"; });
      /* Home/pricing summary: truthful range + minimum across tools. */
      (defaults.length ? defaults : [{key:"30d"},{key:"90d"},{key:"180d"},{key:"lifetime"}]).forEach(function(d){
        var vals = pub.map(function(t){ return Number(priceOf(t, defaults, d.key)); })
                      .filter(function(v){ return isFinite(v); });
        if (!vals.length) return;
        var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
        document.querySelectorAll('[data-price-summary="'+d.key+'"]').forEach(function(el){
          el.textContent = lo === hi ? money(lo) : money(lo) + "–" + money(hi);
        });
        document.querySelectorAll('[data-summary-min="'+d.key+'"]').forEach(function(el){
          el.textContent = money(lo);
        });
      });
      var grid = document.getElementById("tool-grid");
      if (grid) {
        grid.innerHTML = pub.map(function(t){ return card(t, defaults); }).join("");
        if (window.MD_initCatalogue) window.MD_initCatalogue();
      }
      var feat = document.getElementById("featured-grid");
      if (feat) {
        var f = pub.filter(function(t){ return t.featured; });
        if (f.length) feat.innerHTML = f.map(function(t){ return card(t, defaults); }).join("");
      }
      /* Pricing page: per-tool price table from tools.json. */
      var tbody = document.getElementById("price-table-body");
      if (tbody) {
        var planDefs = defaults.length ? defaults
          : [{key:"30d",label:"30 Days"},{key:"90d",label:"90 Days"},{key:"180d",label:"180 Days"},{key:"lifetime",label:"Lifetime"}];
        tbody.innerHTML = pub.map(function(t){
          var search = esc((t.name+" "+t.product_id+" "+t.category).toLowerCase());
          var cells = planDefs.map(function(d){
            var v = priceOf(t, defaults, d.key);
            return "<td>" + (v != null ? money(v) : "—") + "</td>";
          }).join("");
          return '<tr data-search="'+search+'"><td><a href="tools/'+esc(t.slug)+'.html"><b>'+esc(t.name)+'</b></a>'
            + '<div class="small muted">'+esc(t.product_id)+' · '+esc(t.category)+'</div></td>' + cells + '</tr>';
        }).join("");
        if (window.MD_initPriceSearch) window.MD_initPriceSearch();
      }
      var main = document.querySelector("main[data-tool-slug]");
      if (main) {
        var slug = main.getAttribute("data-tool-slug");
        var t = tools.filter(function(x){ return x.slug === slug; })[0];
        if (!t || t.status === "draft") {
          main.innerHTML = '<section><div class="wrap" style="text-align:center;padding:40px 20px">'
            + '<div style="font-size:3rem">🧭</div><h1>This tool is not available</h1>'
            + '<p class="lead" style="margin-inline:auto">It may have been unpublished. Browse the rest of the catalogue.</p>'
            + '<p><a class="btn btn-primary" href="../tools.html">Browse all tools</a></p></div></section>';
          return;
        }
        var set = function(id, v){ var el=document.getElementById(id); if(el&&v) el.textContent=v; };
        set("tool-name", t.name); set("tool-tagline", t.tagline);
        var descEl=document.getElementById("tool-desc");
        if(descEl) descEl.innerHTML=richHtml(t.description);
        /* Direct downloads near the top + in the sticky side card;
           without links the trial CTA stays exactly as generated. */
        var dlHtml = downloadButtons(t, false);
        var dlEl = document.getElementById("tool-downloads");
        if (dlEl) dlEl.outerHTML = dlHtml || '<div class="tool-downloads" id="tool-downloads" hidden></div>';
        else if (dlHtml && descEl) descEl.insertAdjacentHTML("beforebegin", dlHtml);
        var sideDl = document.getElementById("side-downloads");
        if (sideDl) sideDl.innerHTML = downloadButtons(t, true)
          || '<a class="btn btn-primary" href="https://masoomdev.online/apps/">Free 30-day trial</a>';
        /* This tool's own prices everywhere on its page. */
        plansFor(t, defaults).forEach(function(p){
          document.querySelectorAll('[data-tool-price="'+p.key+'"]').forEach(function(el){
            el.textContent = money(p.price);
          });
        });
        var ul = document.getElementById("tool-features");
        if (ul && t.features) ul.innerHTML = t.features.map(function(f){return "<li>"+esc(f)+"</li>";}).join("");
      }
    });
  });
})();
