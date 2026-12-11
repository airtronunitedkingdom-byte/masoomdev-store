# MasoomDev Store — masoomdev.store

Static store website for the 33 MasoomDev Windows PC tools. No build step:
deploy this folder as-is (Vercel: framework preset "Other", output = root).

- `tools.json` — the catalogue (single source of truth), including each
  tool's own `plans` prices (per-tool pricing) and optional
  `downloadExe` / `downloadZip` direct-download links (Admin → Edit Tool;
  Dropbox links auto-normalise to dl=1). Edit, then run `python3 generate.py`.
- `site.json` — store settings; its `plans` are only the DEFAULT prices
  pre-filled for new tools in Admin (changing them never changes an
  existing tool's prices).
- `articles.json` — blog articles (title/slug/excerpt/body/date/tags/status). Managed
  from Admin → Blogs; public blog.html + articles/<slug>.html hydrate from it.
  Tool descriptions and article bodies are rich HTML strings, edited in
  Admin with a WordPress-style toolbar (or raw HTML via the </> toggle).
  Images uploaded in the editor commit to `assets/uploads/` via the
  GitHub Contents API (Settings token) and are referenced as
  `/assets/uploads/<yyyy-mm>-<name>`.
- `generate.py` — regenerates every HTML page, sitemap.xml, robots.txt, llms.txt.
- `assets/app.js` — theme, catalogue search/filter, and the **Paddle checkout config**
  (paste price IDs at the top to switch Buy buttons live; until then they honestly
  say "Checkout opening soon").
- `assets/rebuild.js` — the 🔀 Rebuild layout-shuffle pill (client-side only).
- PWA: `manifest.webmanifest` + `sw.js` (installable on mobile/PC, offline
  app shell). JSON is network-first so Admin-published changes stay fresh;
  admin.html is never cached. Bump `VERSION` in sw.js when the shell
  (HTML/CSS/JS) changes so old caches are cleaned.

Trials download from https://masoomdev.online/apps/ · Support: support@masoomdev.online / support@masoomdev.store · WhatsApp: +92-3414928858

## Admin panel (/admin.html — unlinked, noindex)

WordPress-style CMS + licensing panel. Log in with the ADMIN_API_KEY
(sessionStorage only). Edit tools (each tool's prices live in its own
Edit Tool form), settings, then **Publish Changes**
commits tools.json/site.json to GitHub (token pasted in Settings, session
only) and Vercel redeploys; the public site hydrates from those JSON files
at runtime. Fallback: Download tools.json and commit manually.

⚠️ Worker CORS: the licensing Worker currently returns no
Access-Control-Allow-Origin, so browser calls from masoomdev.store are
blocked until the Worker adds it (allow origin https://masoomdev.store on
OPTIONS + responses) and is redeployed with wrangler. Also, the Worker has
no GET /api/admin/licenses list endpoint yet (create works).
