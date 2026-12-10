/* Runtime hydration: catalogue, featured, tool-page body and prices
   reflect the published tools.json / site.json without regeneration.
   Static titles/meta/OG stay as generated (SEO). Draft tools are hidden. */
(function () {
  "use strict";
  var script = document.currentScript;
  var base = script ? script.src.replace(/assets\/hydrate\.js.*$/, "") : "./";
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function initials(n){var c=n.replace(/[^A-Z]/g,"");return c.length>=2?c.slice(0,2):n.slice(0,2);}
  function prefix(){ return (location.pathname.indexOf("/tools/") !== -1 || location.pathname.indexOf("/articles/") !== -1) ? "../" : ""; }
  function card(t){
    var search = esc((t.name+" "+t.product_id+" "+t.category+" "+t.tagline).toLowerCase());
    return '<article class="card" data-cat="'+esc(t.category)+'" data-search="'+search+'">'
      +'<div style="display:flex;gap:14px;align-items:center"><div class="tile" style="--hue:'+(t.hue||260)+'">'+esc(initials(t.name))+'</div>'
      +'<div><h3><a href="'+prefix()+'tools/'+esc(t.slug)+'.html">'+esc(t.name)+'</a></h3><span class="pid">'+esc(t.product_id)+'</span></div></div>'
      +'<p class="tag">'+esc(t.tagline)+'</p>'
      +'<div class="card-foot"><span class="chip">'+esc(t.category)+'</span>'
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
  function bodyHtml(body){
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
      if (site && site.plans) {
        site.plans.forEach(function(p){
          document.querySelectorAll('[data-price-plan="'+p.key+'"]').forEach(function(el){ el.textContent = "$"+p.price; });
        });
      }
      if (!tools || !tools.length) return;
      var pub = tools.filter(function(t){ return t.status !== "draft"; });
      var grid = document.getElementById("tool-grid");
      if (grid) {
        grid.innerHTML = pub.map(card).join("");
        if (window.MD_initCatalogue) window.MD_initCatalogue();
      }
      var feat = document.getElementById("featured-grid");
      if (feat) {
        var f = pub.filter(function(t){ return t.featured; });
        if (f.length) feat.innerHTML = f.map(card).join("");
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
        set("tool-name", t.name); set("tool-tagline", t.tagline); set("tool-desc", t.description);
        var ul = document.getElementById("tool-features");
        if (ul && t.features) ul.innerHTML = t.features.map(function(f){return "<li>"+esc(f)+"</li>";}).join("");
      }
    });
  });
})();
