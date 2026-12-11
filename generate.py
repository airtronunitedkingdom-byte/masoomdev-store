#!/usr/bin/env python3
"""MasoomDev Store generator — builds the whole static site from tools.json.
Run:  python3 generate.py        (no build step needed on Vercel; commit the output)
Edit tools.json to change the catalogue, then re-run. If tools.json is
missing it is seeded from the TOOLS list below.

Pricing is PER TOOL: each tool in tools.json carries its own "plans"
array (key/label/price), editable individually in Admin → Edit Tool.
site.json "plans" are only the defaults for new tools (and the runtime
fallback for a tool with no plans of its own) — changing them never
changes an existing tool's prices.

Downloads are PER TOOL too: optional "downloadExe" / "downloadZip"
URLs in tools.json (Admin → Edit Tool). Dropbox links are normalised
to dl=1 so clicks download directly. Tools without links keep the
free-trial CTA.
"""
import json, os, html, datetime, re

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = "https://masoomdev.store"
TRIAL_URL = "https://masoomdev.online/apps/"
EMAIL1 = "support@masoomdev.online"
EMAIL2 = "support@masoomdev.store"
WHATSAPP_DISPLAY = "+92-3414928858"
WHATSAPP_URL = "https://wa.me/923414928858"
# Default plans for NEW tools only (site.json "plans" overrides these).
# Existing tools always use their own "plans" from tools.json.
PLANS = [("30d", "30 Days", 5), ("90d", "90 Days", 10), ("180d", "180 Days", 15), ("lifetime", "Lifetime", 30)]
SITE_PLANS = [{"key": k, "label": l, "price": p} for k, l, p in PLANS]

# slug, name, product id, category, hue, tagline, description, features
TOOLS = [
 ("alwaysontop","AlwaysOnTop","AOT-001","Productivity",262,"Pin any window on top of everything else.",
  "Keep a video, a chat, or a reference window floating above your work. AlwaysOnTop pins any window so it never gets buried, and unpins it just as fast.",
  ["Pin or unpin any open window in one click","Window list with double-click to toggle","Global hotkey (Ctrl+Alt+T) from anywhere","Remembers your settings between sessions"]),
 ("cursorfx","CursorFX","CFX-002","System & Performance",200,"Cursor trails, click ripples and a shake-to-find spotlight.",
  "Make your pointer impossible to lose. CursorFX adds a smooth trail, ripples where you click, soft click sounds, and a spotlight that appears when you shake the mouse — perfect for recordings, presentations and big screens.",
  ["Smooth cursor trail that follows your pointer","Click ripples so every click is visible","Shake the mouse to spotlight the cursor","Pixel-sharp on scaled (125%/150%) displays"]),
 ("systelemetry","SysTelemetry","STM-003","System & Performance",160,"Live CPU, RAM, GPU, disk and network dashboard with a desktop HUD.",
  "See exactly what your PC is doing, live. SysTelemetry shows processor, memory, graphics, disk, network and battery in one clean dashboard, with an always-visible desktop HUD when you want it.",
  ["Live CPU / RAM / GPU / disk / network / battery meters","Optional desktop HUD overlay","High-CPU alerts and power-plan switching","Startup boot-time analysis"]),
 ("clipvault","ClipVault","CLV-004","Productivity",280,"Searchable clipboard history — never lose a copy again.",
  "Everything you copy is kept, searchable and one shortcut away: text, links, images and files. ClipVault turns the humble clipboard into a proper vault.",
  ["Full clipboard history: text, links, images, files","Instant search across everything you copied","Ctrl+Shift+V quick-paste picker","Reusable templates with {date} and {time} placeholders"]),
 ("recstudio","RecStudio","RCS-005","Media & Creativity",350,"Screen recorder to MP4 with microphone and system sound.",
  "Record your screen to a clean MP4 — with your voice, your PC's sound, both, or neither. RecStudio is the straightforward recorder that just works.",
  ["Records to MP4 (H.264) up to 1080p","Microphone + desktop audio, either, or none","Adjustable bitrate from 2–24 Mbps","Lightweight — no account, no watermark"]),
 ("zipforge","ZipForge","ZPF-006","Files & Folders",40,"Real ZIP, 7Z and GZ compression with before/after size proof.",
  "Compress files properly and see exactly how much space you saved. ZipForge creates real ZIP (DEFLATE), 7Z (LZMA2) and GZ archives, right from Explorer's right-click menu.",
  ["ZIP, 7Z and GZ compression","Before → after size proof for every archive","Explorer right-click integration","Fast, honest compression — no fake ratios"]),
 ("cleanforge","CleanForge","CLF-007","System & Performance",140,"Junk cleaner, safe registry cleaner and startup manager.",
  "A calm CCleaner alternative: clear junk files, tidy the registry (always with a backup first), uninstall programs properly, and control what starts with Windows — every change reversible.",
  ["Junk-file cleaning for Windows and browsers","Registry cleaner that always writes a .reg backup first","Proper uninstaller","Reversible startup manager"]),
 ("keyforge","KeyForge","KYF-008","Productivity",220,"A dedicated global hotkey for every application.",
  "Give every app its own shortcut key and launch or summon it from anywhere in Windows. KeyForge checks combinations are actually free before you assign them, so nothing clashes.",
  ["One global hotkey per application","Clash detection — taken combos are excluded first","Suggest Free Key finds an unused combination","Brings running apps to front instead of reopening"]),
 ("tubeforge","TubeForge","TBF-009","Downloads & Sharing",0,"Download videos and audio for offline watching.",
  "Save videos and audio to your PC for offline use, in the quality you choose. TubeForge handles the fiddly parts — formats, merging, naming — so you just paste a link.",
  ["Paste a link, pick quality, download","Video or audio-only saves","Sensible file naming, your choice of folder","No browser extension needed"]),
 ("deskforge","DeskForge","DSF-010","Downloads & Sharing",190,"Control another PC on your home network — fast and private.",
  "AnyDesk-style remote control that never leaves your home network: stream the full PC or a single app window, transfer files both ways, share the clipboard, and even control from your phone's browser. No account, no time limit.",
  ["Full-PC or single-app streaming over your LAN","File transfer both ways + clipboard sharing","Phone-browser viewer with QR-code sign-in","Wake-on-LAN and saved connections","Optional AES-256 encrypted sessions"]),
 ("snapforge","SnapForge","SNF-011","Media & Creativity",300,"Screenshots with annotation and text extraction (OCR).",
  "Capture any part of your screen, mark it up, and pull the text straight out of the image with built-in OCR. SnapForge lives in the tray, ready the moment you need it.",
  ["Region, window and full-screen capture","Annotation tools for quick mark-ups","OCR: extract text from any screenshot","Tray-resident, one hotkey away"]),
 ("pdfforge","PDFForge","PDF-012","Files & Folders",10,"Merge, split, rotate and convert PDFs — locally.",
  "The PDF jobs you actually do every week, done on your own PC: merge files, split pages, rotate, and convert — without uploading private documents to a stranger's website.",
  ["Merge and split PDFs in seconds","Rotate and reorder pages","Convert between PDF and images","Everything local — documents never leave your PC"]),
 ("audioforge","AudioForge","ADF-013","Media & Creativity",320,"Convert, trim and tidy audio files.",
  "Convert between audio formats, trim the parts you don't want, and clean up recordings. AudioForge is the small, honest audio toolbox for everyday jobs.",
  ["Convert between common audio formats","Trim and cut recordings","Batch processing for whole folders","Works fully offline"]),
 ("gameboostforge","GameBoostForge","GBF-014","System & Performance",120,"Free up resources so your game gets the whole PC.",
  "Before you play, GameBoostForge quiets background noise — pausing non-essential work and freeing memory — so your frames go to the game, not to Windows housekeeping.",
  ["One-click boost before gaming","Frees RAM and calms background tasks","Restores everything when you're done","Lightweight — no overlay bloat"]),
 ("shareforge","ShareForge","SHF-015","Downloads & Sharing",210,"Share files between your devices without the cloud.",
  "Move files between your PCs and phone over your own network — no uploads, no accounts, no size-limit surprises. ShareForge keeps your files at home.",
  ["Direct device-to-device file sharing","No cloud upload, no account","Works on your home network","Simple enough for anyone to use"]),
 ("authforge","AuthForge","ATF-016","Security & Privacy",265,"Two-factor codes in an encrypted vault that opens directly.",
  "Your TOTP, HOTP and Steam Guard codes on your desktop, in a vault encrypted at rest and protected by your Windows account — no master password to type, nothing in the cloud. Add accounts by QR, link or manual key, and back up to an encrypted file.",
  ["TOTP, HOTP and Steam Guard codes","Add by QR drag-and-drop, otpauth link or manual key","Encrypted vault, protected by your Windows account","Encrypted .eauth backup export and import","Click any account to copy its code"]),
 ("resetforge","ResetForge","RSF-017","System & Performance",180,"Reset stuck Windows settings back to sane defaults.",
  "When Windows settings get tangled — file associations, icons, defaults — ResetForge puts them back the way they should be, one safe reset at a time.",
  ["One-click resets for common Windows tangles","Shows what will change before it changes it","Safe, targeted fixes — no shotgun approach","Handy after big Windows updates"]),
 ("menuforge","MenuForge","MNF-018","Productivity",240,"Your own custom menus, one shortcut away.",
  "Build personal menus of the apps, folders, files and links you use all day, and summon them with a hotkey or a click. MenuForge is your desktop, organised your way.",
  ["Custom menus of apps, folders and links","Summon from a hotkey or tray click","Group items the way you think","Lightweight and always ready"]),
 ("uninstallforge","UninstallForge","UNF-019","System & Performance",25,"Uninstall programs properly — leftovers included.",
  "Windows' uninstaller leaves folders, registry entries and junk behind. UninstallForge closes the running program, removes it, then cleans its exact leftovers — with registry backups, and your personal files kept unless you say otherwise.",
  ["Closes running programs before uninstalling","Removes exact-match leftover files and registry entries","Registry backups before any change","Your files kept by default"]),
 ("contextforge","ContextForge","CTX-020","Productivity",255,"Take control of the Explorer right-click menu.",
  "The right-click menu fills up with entries you never asked for. ContextForge lets you see, tidy and customise Explorer's context menu so it shows what you actually use.",
  ["See every context-menu entry in one place","Enable, disable or remove clutter","Add your own useful entries","Changes are reversible"]),
 ("sheetsyncforge","SheetSyncForge","SSF-021","Productivity",150,"Reconcile spreadsheets against reports, matched by order number.",
  "Compare your own sheet against an exported report and find what matches, what's missing and what differs — matched by order number, with fuzzy heading matching so column-name differences don't break the sync.",
  ["Matches rows by order number","Fuzzy heading matching — renamed columns still sync","Clear matched / missing / different results","Built for seller earnings reconciliation"]),
 ("taskforge","TaskForge","TSK-022","Productivity",95,"Reminders that actually get your attention.",
  "Simple, reliable reminders for Windows: set them in seconds, get a clear popup when they're due, snooze or dismiss. TaskForge lives quietly in the tray until it matters.",
  ["Fast reminder creation","Clear due-time popups with snooze","Recurring reminders for routines","Tray-resident, negligible footprint"]),
 ("downloadforge","DownloadForge","DLF-023","Downloads & Sharing",205,"Segmented multi-connection downloads with pause and resume.",
  "An IDM-style download manager: files arrive over multiple connections at once, pause and resume survive restarts, and servers without range support fall back gracefully to a single stream.",
  ["Multi-connection segmented downloading (default 8)","Pause/resume that survives restarts","Single-stream fallback for stubborn servers","Clean, always-light interface"]),
 ("wakeforge","WakeForge","WKF-024","Downloads & Sharing",175,"Diagnose and fix Wake-on-LAN so your PC wakes when called.",
  "Wake-on-LAN fails silently for a dozen small reasons. WakeForge checks the settings that matter on the target PC and fixes what it can, so remote wake-ups actually work.",
  ["Checks the Wake-on-LAN settings that matter","Fixes what's fixable, explains the rest","Pairs perfectly with DeskForge remote control","Clear pass/fail report, no jargon"]),
 ("macroforge","MacroForge","MAF-025","Automation & Control",285,"Record mouse and keyboard macros, play them back exactly.",
  "Record what you do once — clicks, movement, scrolling, drags, keys — and replay it on demand. MacroForge even shows a ghost mouse during playback so you can see what's happening.",
  ["Records clicks, movement, scroll, drag and keys","Faithful playback with ghost-mouse preview","Save macros for repetitive jobs","Start/stop from hotkeys"]),
 ("foldersizeforge","FolderSizeForge","FSF-026","Files & Folders",45,"See folder sizes, sorted biggest first — Explorer can't.",
  "Explorer shows file sizes but never folder sizes. FolderSizeForge lists every subfolder with the total size of everything inside it, biggest first, so you can find what's eating your disk in seconds.",
  ["Recursive folder sizes, sorted biggest first","Exact bytes plus friendly KB/MB/GB","Drill in, go up, open in Explorer","Background scanning with cancel"]),
 ("cleansweepforge","CleanSweepForge","CSF-027","System & Performance",135,"All-in-one PC cleaner and maintenance toolbox.",
  "Junk cleaning for Windows and browsers, a conservative registry cleaner with full backups, plus uninstall, startup control, disk analysis, duplicate finding, restore points and a free-space drive wiper — one toolbox, no scare tactics.",
  ["Custom clean for Windows and popular browsers","Conservative registry cleaner, always with backups","Duplicate finder and disk analysis","Startup control, restore points, drive wiper"]),
 ("unlockforge","UnlockForge","ULF-028","Files & Folders",15,"Delete the folder Windows says is 'in use'.",
  "Give UnlockForge the file or folder Windows refuses to delete. It finds exactly which programs are locking it, shows you, and — only after asking — closes them and deletes it for you. Critical system processes are never touched.",
  ["Finds the programs locking your file or folder","Shows exact locked files before acting","Asks before closing anything","Never terminates critical system processes"]),
 ("paintforge","PaintForge","PNF-029","Media & Creativity",330,"A friendly image editor with layers and editable text.",
  "The tools of Windows Paint, made easier — plus what Paint never had: a real layer system with ordering controls, text that stays editable forever, every font on your PC, and a project format that remembers it all.",
  ["Layers with bring-forward / send-backward ordering","Text layers you can re-edit any time","All your Windows fonts, built in","Two erasers: transparent and white",".pfproj projects preserve layers and text"]),
 ("textforge","TextForge","TXF-030","Productivity",230,"Type a shortcut, press Space, get the full text — in any app.",
  "A system-wide text expander: type /sig anywhere — Word, browser, chat — press Space, and your full signature appears. Snippets sync with the Masoom Text Expander browser extension's format, and keystrokes are never logged or sent anywhere.",
  ["Expands shortcuts in every Windows app","{date}, {time} and {clipboard} placeholders","Imports/exports the browser extension's JSON","Private by design — nothing is logged"]),
 ("screenrecforge","ScreenRecForge","SRF-031","Media & Creativity",355,"Screen recording with a live drawing layer, MP4 or WebM.",
  "Record full screen or a region, your microphone and your PC's sound — and draw over the real desktop with pencil, highlighter and eraser while you record, so notes land in the video exactly as drawn. Everything stays on your PC.",
  ["Full-screen or region capture, MP4 or WebM","Microphone + system sound, independently toggled","Live annotation toolbar captured in the video","Floating REC bar, pause that truly cuts, hotkeys"]),
 ("voiceforge","VoiceForge","VCF-032","Automation & Control",270,"Control your mouse and keyboard entirely by voice.",
  "Speak and it happens: move the pointer, click anything on screen by its name ('click stop'), point precisely with a numbered grid, dictate text into any window. Commands work in English and Roman Urdu, tolerate small wording differences, and an optional AI Assist can interpret free-form sentences via your own local AI router.",
  ["Click-by-name: say it, VoiceForge finds and clicks it","English + Roman Urdu commands","Numbered grid for precise pointing","Dictation mode types what you say","Optional AI Assist via your local router"]),
 ("extforge","ExtForge","EXT-033","Productivity",195,"Find where any browser extension lives on your PC — instantly.",
  "No more digging through AppData by extension ID. ExtForge scans Chrome, Edge and Brave — every profile — and lists each extension with its real name, ID, version and folder. Search, double-click, and the folder opens in Explorer.",
  ["Scans Chrome, Edge and Brave, all profiles","Store and unpacked/developer extensions both shown","Instant search by name or ID","One click opens the extension's folder"]),
]
CATEGORIES = [
 ("Productivity","⚡","Work faster every day — clipboard, shortcuts, reminders and text expansion."),
 ("Files & Folders","🗂️","Archives, PDFs, folder sizes and stubborn locked files, handled."),
 ("Media & Creativity","🎨","Record, capture, paint and polish audio and video."),
 ("System & Performance","🛠️","Clean, monitor, boost and maintain your PC."),
 ("Security & Privacy","🔐","Your codes and data, kept on your machine."),
 ("Downloads & Sharing","⬇️","Faster downloads, remote control and sharing without the cloud."),
 ("Automation & Control","🤖","Macros and voice control — let the PC do the repetitive parts."),
]
FEATURED = ["voiceforge","screenrecforge","authforge","deskforge","paintforge","downloadforge"]

def load_site_plans():
    """Default plans for new tools, from site.json (fallback: PLANS)."""
    global SITE_PLANS
    path = os.path.join(ROOT, "site.json")
    if os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                plans = json.load(f).get("plans")
            if plans:
                SITE_PLANS = [{"key": p["key"], "label": p["label"], "price": p["price"]} for p in plans]
        except Exception:
            pass
    return SITE_PLANS

def tool_plans(t):
    """This tool's own plans; site defaults fill any missing plan."""
    own = {p.get("key"): p for p in (t.get("plans") or [])}
    out = []
    for d in SITE_PLANS:
        p = own.get(d["key"]) or {}
        price = p.get("price", d["price"])
        out.append({"key": d["key"], "label": p.get("label") or d["label"], "price": price})
    return out

def money(price):
    try:
        v = float(price)
    except (TypeError, ValueError):
        return "$" + str(price)
    return "$" + (str(int(v)) if v == int(v) else ("%g" % v))

def plan_price(t, key):
    for p in tool_plans(t):
        if p["key"] == key:
            return p["price"]
    return None

def price_range(tools, key):
    """(min, max) price for a plan across published tools."""
    vals = [float(plan_price(t, key)) for t in tools if t.get("status") != "draft"]
    return (min(vals), max(vals)) if vals else (0, 0)

def range_text(tools, key):
    lo, hi = price_range(tools, key)
    return money(lo) if lo == hi else f"{money(lo)}–{money(hi)}"

def load_tools():
    load_site_plans()
    path = os.path.join(ROOT, "tools.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            tools = json.load(f)
        for t in tools:
            t.setdefault("featured", t["slug"] in FEATURED)
            t.setdefault("status", "published")
            t.setdefault("plans", [dict(p) for p in SITE_PLANS])
            t.setdefault("downloadExe", "")
            t.setdefault("downloadZip", "")
        return tools
    tools = [dict(slug=s, name=n, product_id=p, category=c, hue=h, tagline=t,
                  description=f"<p>{html.escape(d)}</p>", features=fe, featured=(s in FEATURED), status="published",
                  downloadExe="", downloadZip="",
                  plans=[dict(x) for x in SITE_PLANS]) for s, n, p, c, h, t, d, fe in TOOLS]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(tools, f, indent=2, ensure_ascii=False)
    return tools

def esc(s): return html.escape(str(s), quote=True)

def strip_tags(s):
    """Plain-text view of rich HTML (meta descriptions, llms.txt)."""
    text = re.sub(r"<[^>]+>", " ", str(s or ""))
    return re.sub(r"\s+", " ", html.unescape(text)).strip()

def clean_rich(s):
    """Light cleanup of owner-authored HTML: drop script-like elements,
    event handlers and javascript: URLs; tag images for responsive CSS."""
    s = re.sub(r"<(script|iframe|object|embed|form|link|meta|base)\b[^>]*>.*?</\1\s*>", "", s, flags=re.I | re.S)
    s = re.sub(r"<(link|meta|base|embed)\b[^>]*>", "", s, flags=re.I)
    s = re.sub(r"\son\w+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", s, flags=re.I)
    s = re.sub(r"(href|src)\s*=\s*(\")\s*javascript:[^\"]*\"", r"\1=\2#\2", s, flags=re.I)
    s = re.sub(r"(href|src)\s*=\s*(')\s*javascript:[^']*'", r"\1=\2#\2", s, flags=re.I)
    def _img(m):
        tag = m.group(0)
        if "rich-img" not in tag:
            if re.search(r'class\s*=', tag, re.I):
                tag = re.sub(r'(class\s*=\s*")', r'\1rich-img ', tag, count=1, flags=re.I)
            else:
                tag = tag.replace("<img", '<img class="rich-img"', 1)
        if "loading=" not in tag:
            tag = tag.replace("<img", '<img loading="lazy"', 1)
        return tag
    return re.sub(r"<img\b[^>]*>", _img, s, flags=re.I)

def rich_html(value):
    """Render a stored rich-text value. New values are HTML strings;
    legacy values (article body arrays, plain-text descriptions)
    convert to equivalent HTML so nothing looks different."""
    if isinstance(value, list):
        out, in_list = [], False
        for para in value:
            para = str(para).strip()
            if not para:
                continue
            if para.startswith("- "):
                if not in_list:
                    out.append("<ul>"); in_list = True
                out.append(f"<li>{esc(para[2:].strip())}</li>")
                continue
            if in_list:
                out.append("</ul>"); in_list = False
            if para.startswith("### "):
                out.append(f"<h3>{esc(para[4:].strip())}</h3>")
            elif para.startswith("## "):
                out.append(f"<h2>{esc(para[3:].strip())}</h2>")
            elif para.startswith("# "):
                out.append(f"<h2>{esc(para[2:].strip())}</h2>")
            else:
                out.append(f"<p>{esc(para)}</p>")
        if in_list:
            out.append("</ul>")
        return clean_rich("\n".join(out))
    s = str(value or "").strip()
    if not s:
        return ""
    if re.search(r"</?[a-z][^>]*>", s, re.I):
        return clean_rich(s)
    return "\n".join(f"<p>{esc(p.strip()).replace(chr(10), '<br>')}</p>"
                      for p in re.split(r"\n\s*\n", s) if p.strip())


def download_url(u):
    """Safe direct-download URL, or "" — Dropbox share links are
    normalised to dl=1 (direct download, no preview page); other
    hosts are left untouched. Mirrors assets/hydrate.js."""
    u = str(u or "").strip()
    if not re.match(r"https?://", u, re.I):
        return ""
    m = re.match(r"https?://([^/]+)", u, re.I)
    host = m.group(1).lower() if m else ""
    if host == "dropbox.com" or host.endswith(".dropbox.com"):
        if re.search(r"[?&]dl=0(?=&|$)", u):
            u = re.sub(r"([?&])dl=0(?=&|$)", r"\g<1>dl=1", u)
        elif not re.search(r"[?&](dl|raw)=", u):
            u += ("&" if "?" in u else "?") + "dl=1"
    return u

def download_buttons_html(t, side=False):
    exe = download_url(t.get("downloadExe"))
    zp = download_url(t.get("downloadZip"))
    if not exe and not zp:
        return "" if side else '<div class="tool-downloads" id="tool-downloads" hidden></div>'
    out = ""
    if exe:
        out += f'<a class="btn btn-primary" href="{esc(exe)}" rel="noopener">⬇ Download Setup (.exe)</a>'
    if zp:
        out += f'<a class="btn {"btn-ghost" if exe else "btn-primary"}" href="{esc(zp)}" rel="noopener">⬇ Download Zip</a>'
    out += '<p class="dl-note">Free 30-day trial included — full features, no card, no account.</p>'
    return out if side else f'<div class="tool-downloads" id="tool-downloads">{out}</div>'

def initials(name):
    caps = [ch for ch in name if ch.isupper()]
    return "".join(caps[:2]) if len(caps) >= 2 else name[:2]

def head(title, desc, path, prefix=""):
    url = SITE + path
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MasoomDev Store">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/assets/logo.svg">
<meta name="twitter:card" content="summary">
<link rel="icon" href="{prefix}favicon.svg" type="image/svg+xml">
<link rel="manifest" href="{prefix}manifest.webmanifest">
<meta name="theme-color" content="#6c2bc4">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="MasoomDev">
<link rel="apple-touch-icon" href="{prefix}assets/icons/apple-touch-icon.png">
<link rel="stylesheet" href="{prefix}assets/style.css">
<link rel="stylesheet" href="{prefix}assets/rebuild.css">
</head>
<body>
<header class="nav"><div class="nav-in">
<a class="brand" href="{prefix}index.html"><img src="{prefix}assets/logo.svg" alt="MasoomDev logo">MasoomDev&nbsp;<span class="store">Store</span></a>
<nav id="main-nav">
<a href="{prefix}tools.html" data-nav="tools">All Tools</a>
<a href="{prefix}pricing.html" data-nav="pricing">Pricing</a>
<a href="{prefix}blog.html" data-nav="blog">Blog</a>
<a href="{prefix}support.html" data-nav="support">Support</a>
<a href="{prefix}support.html#contact" data-nav="contact">Contact</a>
<a href="https://masoomdev.online">masoomdev.online</a>
<a class="nav-cta" href="{TRIAL_URL}">Free 30-day trial</a>
</nav>
<button class="theme-btn" id="theme-btn" aria-label="Toggle dark mode">🌙</button>
<button class="menu-btn" id="menu-btn" aria-label="Open menu" aria-expanded="false" aria-controls="main-nav">☰</button>
</div></header>
"""

def foot(prefix=""):
    year = datetime.date.today().year
    return f"""
<footer><div class="wrap"><div class="foot-grid">
<div><a class="brand" href="{prefix}index.html"><img src="{prefix}assets/logo.svg" alt="" width="32" height="32">MasoomDev&nbsp;<span class="store">Store</span></a>
<p class="small" style="margin-top:12px">Lightweight Windows tools, made by MasoomDev.<br>Every tool starts with a free 30-day trial.</p></div>
<div><h4>Store</h4><a href="{prefix}tools.html">All Tools</a><a href="{prefix}pricing.html">Pricing</a><a href="{prefix}blog.html">Blog</a><a href="{TRIAL_URL}">Free Trials</a></div>
<div><h4>Help</h4><a href="{prefix}support.html">Support</a><a href="{prefix}support.html#contact">Contact</a><a href="{prefix}terms.html">Terms</a><a href="{prefix}privacy.html">Privacy</a></div>
<div><h4>MasoomDev</h4><a href="https://masoomdev.online">masoomdev.online</a><a href="https://masoomdev.online/apps/">Android Apps</a><a href="mailto:{EMAIL1}">{EMAIL1}</a><a href="mailto:{EMAIL2}">{EMAIL2}</a><a href="{WHATSAPP_URL}" target="_blank" rel="noopener">WhatsApp {WHATSAPP_DISPLAY}</a></div>
</div>
<p class="small" style="margin-top:28px">© {year} MasoomDev · masoomdev.store · Windows is a trademark of Microsoft. MasoomDev is not affiliated with Microsoft.</p>
</div></footer>
<script src="{prefix}assets/app.js"></script>
<script src="{prefix}assets/hydrate.js"></script>
<script src="{prefix}assets/rebuild.js"></script>
</body>
</html>
"""

def card(t, prefix=""):
    search = esc((t["name"] + " " + t["product_id"] + " " + t["category"] + " " + t["tagline"]).lower())
    return f"""<article class="card" data-cat="{esc(t['category'])}" data-search="{search}">
<div style="display:flex;gap:14px;align-items:center"><div class="tile" style="--hue:{t['hue']}">{initials(t['name'])}</div>
<div><h3><a href="{prefix}tools/{t['slug']}.html">{esc(t['name'])}</a></h3><span class="pid">{t['product_id']}</span></div></div>
<p class="tag">{esc(t['tagline'])}</p>
<div class="card-foot"><span class="chip">{esc(t['category'])}</span>{'<span class="chip dl-chip" title="Direct download available">⬇ Download</span>' if (download_url(t.get('downloadExe')) or download_url(t.get('downloadZip'))) else ''}<span class="from-price">From {money(plan_price(t, '30d'))}</span>
<a class="btn btn-ghost btn-sm" href="{prefix}tools/{t['slug']}.html">View tool →</a></div>
</article>"""

def plans_html(plans, slug=None, summary=False):
    """Plan cards. Tool page: this tool's own prices (data-tool-price,
    hydrated from tools.json). Summary (home/pricing): computed range
    across tools (data-price-summary), never a universal price."""
    out = ['<div class="plans">']
    for p in plans:
        key, label = p["key"], p["label"]
        pop = key == "lifetime"
        if summary:
            price_html = f'<span data-price-summary="{key}">{esc(p["text"])}</span>'
        else:
            price_html = f'<span data-tool-price="{key}">{money(p["price"])}</span>'
        buy = (f'<a class="btn {"btn-primary" if pop else "btn-ghost"}" href="pricing.html#price-table">See per-tool prices</a>'
               if summary else
               f'<button class="btn {"btn-primary" if pop else "btn-ghost"}" data-buy data-tool="{slug or ""}" data-plan="{key}">Buy {label}</button>')
        out.append(f"""<div class="plan{' pop' if pop else ''}">
{'<span class="badge">Best value</span>' if pop else ''}
<h3>{label}</h3>
<div class="price">{price_html} <small>USD{' · one payment' if pop else ''}</small></div>
<ul><li>{'Yours forever, every update included' if pop else f'Full licence for {label.lower()}'}</li>
<li>Activate inside the app</li><li>Licence key delivered by email</li>
<li>14-day full-refund promise</li></ul>
{buy}
</div>""")
    out.append("</div>")
    return "\n".join(out)

def summary_plans(tools):
    return [{"key": p["key"], "label": p["label"], "text": range_text(tools, p["key"])} for p in SITE_PLANS]

def price_table_html(tools):
    rows = []
    for t in tools:
        if t.get("status") == "draft":
            continue
        search = esc((t["name"] + " " + t["product_id"] + " " + t["category"]).lower())
        cells = "".join(f'<td>{money(plan_price(t, p["key"]))}</td>' for p in SITE_PLANS)
        rows.append(f'<tr data-search="{search}"><td><a href="tools/{t["slug"]}.html"><b>{esc(t["name"])}</b></a>'
                    f'<div class="small muted">{esc(t["product_id"])} · {esc(t["category"])}</div></td>{cells}</tr>')
    head_cells = "".join(f'<th>{esc(p["label"])}</th>' for p in SITE_PLANS)
    return ('<div class="controls"><input class="search" id="price-search" type="search" '
            'placeholder="🔍 Search tools…" aria-label="Search tool prices">'
            '<span class="muted small" id="price-count"></span></div>'
            '<div class="price-table-wrap"><table class="price-table" id="price-table">'
            f'<thead><tr><th>Tool</th>{head_cells}</tr></thead>'
            f'<tbody id="price-table-body">{"".join(rows)}</tbody></table></div>'
            '<div class="no-results" id="price-empty"><h3>No tools match that search</h3>'
            '<p>Try a shorter word.</p></div>')

FAQ = [
 ("How does the free trial work?",
  "Every tool downloads with a full 30-day free trial — no card, no account. Install it, use everything, and only buy a key if you want to keep it after the trial ends."),
 ("How do I get my licence key?",
  "After checkout, your key is emailed to you. Open the tool, go to About → Activate, paste the key, and you're done. The key is tied to the tool's Product ID shown on its page."),
 ("What are the device limits?",
  "A licence covers your own PCs up to the device limit for that key. You can deactivate a PC from inside the app (About → Deactivate) to free its slot for another machine."),
 ("What if it doesn't work for me?",
  "Every purchase has a 14-day full-refund promise — email support@masoomdev.online and we'll refund you through the payment provider and deactivate the key."),
 ("What does my PC need?",
  "Windows 10 or 11 and the .NET Framework 4.8 runtime (already included with modern Windows). Tools are small, install to C:\\Program Files, and most work fully offline."),
 ("Is checkout open yet?",
  "Checkout is opening soon. Until then, every tool is fully usable on its free 30-day trial — download from masoomdev.online and start today."),
]
def faq_html():
    return "\n".join(f'<details class="faq"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in FAQ)

def write(path, content):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(content)
    return path


def load_articles():
    path = os.path.join(ROOT, "articles.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            arts = json.load(f)
        for a in arts:
            a.setdefault("status", "published")
            a.setdefault("tags", [])
        return sorted(arts, key=lambda a: a.get("date", ""), reverse=True)
    return []

def article_body_html(body):
    return rich_html(body)

def article_card(a, prefix=""):
    tags = "".join(f'<span class="chip">{esc(t)}</span> ' for t in a.get("tags", []))
    return f"""<article class="card blog-card" data-search="{esc((a['title'] + ' ' + a.get('excerpt','') + ' ' + ' '.join(a.get('tags',[]))).lower())}">
<div class="small muted">{esc(a.get('date',''))}</div>
<h3 style="margin:6px 0"><a href="{prefix}articles/{a['slug']}.html">{esc(a['title'])}</a></h3>
<p class="tag">{esc(a.get('excerpt',''))}</p>
<div class="card-foot"><span>{tags}</span><a class="btn btn-ghost btn-sm" href="{prefix}articles/{a['slug']}.html">Read article →</a></div>
</article>"""

def build():
    tools = load_tools()
    articles = load_articles()
    published_articles = [a for a in articles if a.get("status") != "draft"]
    latest_articles = "\n".join(article_card(a) for a in published_articles[:3])
    by_slug = {t["slug"]: t for t in tools}
    pages = []

    # ---------- Home ----------
    featured = "\n".join(card(by_slug[s]) for s in FEATURED if s in by_slug)
    mini = "\n".join(
        f'<div class="mini-row"><div class="tile sm" style="--hue:{by_slug[s]["hue"]}">{initials(by_slug[s]["name"])}</div>'
        f'<div><b>{esc(by_slug[s]["name"])}</b><div class="small muted">{esc(by_slug[s]["tagline"])}</div></div></div>'
        for s in FEATURED[:4] if s in by_slug)
    cats = "\n".join(
        f'<a class="cat-card" href="tools.html?cat={esc(name)}"><div class="ico">{ico}</div><h3>{esc(name)}</h3>'
        f'<p class="muted small">{esc(desc)}</p><span class="pid">{sum(1 for t in tools if t["category"]==name)} tools</span></a>'
        for name, ico, desc in CATEGORIES)
    home = head("MasoomDev Store — Windows PC Tools with a Free 30-Day Trial",
                "33 lightweight Windows tools by MasoomDev: voice control, screen recording, PDF tools, cleaners, downloaders and more. Every tool starts with a free 30-day trial.", "/") + f"""
<main>
<div class="hero"><div class="wrap"><div class="hero-grid">
<div>
<div class="eyebrow">MasoomDev · PC Tools Store</div>
<h1>Small Windows tools.<br>Serious everyday power.</h1>
<p class="lead">{len(tools)} lightweight PC tools we built ourselves — voice control, screen recording, PDF jobs, cleaning, downloads and more. Every single one starts with a <b>free 30-day trial</b>, no card needed.</p>
<div class="hero-cta">
<a class="btn btn-primary" href="{TRIAL_URL}">Start a free 30-day trial</a>
<a class="btn btn-ghost" href="tools.html">Browse all {len(tools)} tools</a>
</div>
<div class="hero-points"><span>30-day free trial</span><span>From <span data-summary-min="30d">{money(price_range(tools, '30d')[0])}</span></span><span>14-day refunds</span><span>Works offline</span></div>
</div>
<div class="hero-card"><h3>⭐ Featured tools</h3>{mini}
<p class="small muted" style="margin-top:12px">Psst — press the 🔀 Rebuild button (bottom-right) and watch this page redesign itself. Content stays, layout shuffles.</p></div>
</div></div></div>

<section><div class="wrap">
<div class="eyebrow">Featured</div><h2>Tools people reach for daily</h2>
<p class="lead">Hand-picked from the catalogue — each with a full free trial.</p>
<div class="grid" id="featured-grid" style="margin-top:28px">{featured}</div>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="eyebrow">Browse</div><h2>Find your tool by job</h2>
<div class="cat-grid" style="margin-top:26px">{cats}</div>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="eyebrow">How it works</div><h2>From download to activated in minutes</h2>
<div class="steps" style="margin-top:26px">
<div class="step"><div class="num">1</div><h3>Download</h3><p class="muted">Grab any tool from masoomdev.online. Small installers, standard Windows setup.</p></div>
<div class="step"><div class="num">2</div><h3>30-day free trial</h3><p class="muted">Full features for 30 days. No card, no account, no watermark.</p></div>
<div class="step"><div class="num">3</div><h3>Buy a key</h3><p class="muted">From <span data-summary-min="30d">{money(price_range(tools, '30d')[0])}</span> for 30 days, or Lifetime from <span data-summary-min="lifetime">{money(price_range(tools, 'lifetime')[0])}</span> once — each tool has its own prices. Key arrives by email.</p></div>
<div class="step"><div class="num">4</div><h3>Activate in-app</h3><p class="muted">About → Activate, paste your key, done. Deactivate anytime to move PCs.</p></div>
</div></div></section>

<section style="padding-top:0"><div class="wrap">
<div class="eyebrow">Pricing</div><h2>Honest prices, per tool</h2>
<p class="lead">Four simple plans — and every tool carries its own prices, so the cards below show the range across the store. Checkout is opening soon — trials are open now.</p>
<div style="margin-top:34px">{plans_html(summary_plans(tools), summary=True)}</div>
<p class="small muted" style="margin-top:16px">Prices in USD and vary by tool. Full refund within 14 days. See the <a href="pricing.html#price-table">full per-tool price table</a>.</p>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="eyebrow">FAQ</div><h2>Questions, answered</h2>
<div style="margin-top:24px;max-width:820px">{faq_html()}</div>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="eyebrow">Blog</div><h2>Latest articles</h2>
<p class="lead">Guides and news from the developer.</p>
<div class="grid" id="latest-articles" style="margin-top:28px">{latest_articles}</div>
<p style="margin-top:18px"><a class="btn btn-ghost" href="blog.html">All articles →</a></p>
</div></section>

<section style="padding-top:0"><div class="wrap"><div class="cta-band">
<h2>Try any tool free for 30 days</h2>
<p>No card. No account. Just download and use it.</p>
<a class="btn" href="{TRIAL_URL}">Get your free trial</a>
</div></div></section>
</main>
""" + foot()
    pages.append(write("index.html", home))

    # ---------- Catalogue ----------
    filters = '<button class="filter-btn active" data-cat="All">All</button>' + "".join(
        f'<button class="filter-btn" data-cat="{esc(n)}">{ico} {esc(n)}</button>' for n, ico, _ in CATEGORIES)
    catalogue = head(f"All {len(tools)} PC Tools — MasoomDev Store",
                     "Browse every MasoomDev Windows tool: search by name, filter by category. Each starts with a free 30-day trial.", "/tools.html") + f"""
<main><section><div class="wrap">
<div class="eyebrow">Catalogue</div><h1 style="font-size:clamp(1.9rem,4.4vw,2.8rem)">All {len(tools)} PC tools</h1>
<p class="lead">Search by name or Product ID, or filter by the job you need done. Every tool includes a free 30-day trial.</p>
<div class="controls">
<input class="search" id="tool-search" type="search" placeholder="🔍 Search tools… try “pdf”, “voice”, “VCF-032”" aria-label="Search tools">
<span class="muted small" id="tool-count"></span>
</div>
<div class="filters">{filters}</div>
<div class="grid" id="tool-grid" style="margin-top:26px">
{chr(10).join(card(t) for t in tools)}
</div>
<div class="no-results" id="no-results"><h3>No tools match that search</h3><p>Try a shorter word, or clear the category filter.</p></div>
</div></section></main>
""" + foot()
    pages.append(write("tools.html", catalogue))

    # ---------- Tool pages ----------
    for t in tools:
        related = [x for x in tools if x["category"] == t["category"] and x["slug"] != t["slug"]][:3]
        feats = "\n".join(f"<li>{esc(f)}</li>" for f in t["features"])
        rel = "\n".join(card(x, "../") for x in related)
        dl_block = download_buttons_html(t)
        side_dl = download_buttons_html(t, side=True) or f'<a class="btn btn-primary" href="{TRIAL_URL}">Free 30-day trial</a>'
        page = head(f"{t['name']} ({t['product_id']}) — {t['tagline']} | MasoomDev Store",
                    f"{t['name']}: {t['tagline']} Free 30-day trial, plans from {money(plan_price(t, '30d'))}, Lifetime {money(plan_price(t, 'lifetime'))}. Windows 10/11.",
                    f"/tools/{t['slug']}.html", "../") + f"""
<main data-tool-slug="{t['slug']}"><section><div class="wrap">
<div class="crumb"><a href="../index.html">Store</a> › <a href="../tools.html">All Tools</a> › <a href="../tools.html?cat={esc(t['category'])}">{esc(t['category'])}</a> › {esc(t['name'])}</div>
<div class="tool-head">
<div>
<div class="tool-title"><div class="tile" style="--hue:{t['hue']}">{initials(t['name'])}</div>
<div><h1 id="tool-name" style="font-size:clamp(1.8rem,4vw,2.6rem);margin:0">{esc(t['name'])}</h1>
<span class="pid">Product ID {t['product_id']}</span> · <span class="chip">{esc(t['category'])}</span></div></div>
<p class="lead" id="tool-tagline">{esc(t['tagline'])}</p>
{dl_block}
<div id="tool-desc" class="rich-content">{rich_html(t['description'])}</div>
<h2 style="margin-top:30px">What it does</h2>
<ul class="feat" id="tool-features">{feats}</ul>
<h2 style="margin-top:30px">System requirements</h2>
<div class="kv"><span>Operating system</span><b>Windows 10 / 11 (64-bit)</b></div>
<div class="kv"><span>Runtime</span><b>.NET Framework 4.8 (included with Windows)</b></div>
<div class="kv"><span>Install location</span><b>C:\\Program Files (changeable)</b></div>
<div class="kv"><span>Internet</span><b>Only for activation &amp; updates</b></div>
<h2 style="margin-top:34px">Plans for {esc(t['name'])}</h2>
<p class="muted">Start free for 30 days. Keep it from <span data-tool-price="30d">{money(plan_price(t, '30d'))}</span> — or own it forever for <span data-tool-price="lifetime">{money(plan_price(t, 'lifetime'))}</span>.</p>
<div style="margin-top:30px">{plans_html(tool_plans(t), t['slug'])}</div>
</div>
<aside class="side-card">
<h3>Get {esc(t['name'])}</h3>
<p class="muted small">Full features free for 30 days. No card, no account.</p>
<div id="side-downloads">{side_dl}</div>
<button class="btn btn-ghost" data-buy data-tool="{t['slug']}" data-plan="lifetime">Buy Lifetime — <span data-tool-price="lifetime">{money(plan_price(t, 'lifetime'))}</span></button>
<div class="kv"><span>Product ID</span><b>{t['product_id']}</b></div>
<div class="kv"><span>Trial</span><b>30 days, full features</b></div>
<div class="kv"><span>Plans</span><b>{' · '.join(f'<span data-tool-price="{p["key"]}">{money(p["price"])}</span>' for p in tool_plans(t))}</b></div>
<div class="kv"><span>Refund</span><b>14 days, full</b></div>
<div class="kv"><span>Support</span><b>support@masoomdev.online</b></div>
</aside>
</div>
{'<h2 style="margin-top:52px">More in ' + esc(t['category']) + '</h2><div class="grid" style="margin-top:22px">' + rel + '</div>' if related else ''}
</div></section></main>
""" + foot("../")
        pages.append(write(f"tools/{t['slug']}.html", page))


    # ---------- Blog ----------
    blog = head("Blog — MasoomDev Store",
                "Guides, news and honest notes from the MasoomDev developer: trials, licensing, VoiceForge and more.",
                "/blog.html") + f"""
<main><section><div class="wrap">
<div class="eyebrow">Blog</div><h1 style="font-size:clamp(1.9rem,4.4vw,2.8rem)">Articles &amp; guides</h1>
<p class="lead">How the tools work, how licensing works, and what's new — written by the developer.</p>
<div class="controls">
<input class="search" id="blog-search" type="search" placeholder="🔍 Search articles…" aria-label="Search articles">
<span class="muted small" id="blog-count"></span>
</div>
<div class="grid" id="blog-grid" style="margin-top:10px">
{chr(10).join(article_card(a) for a in published_articles)}
</div>
<div class="no-results" id="blog-empty"><h3>No articles match that search</h3><p>Try a shorter word.</p></div>
</div></section></main>
""" + foot()
    pages.append(write("blog.html", blog))

    # Article reader template (article.html?slug=...) — hydrates from articles.json
    article_tpl = head("Article — MasoomDev Store Blog",
                       "Read guides and news from the MasoomDev developer.",
                       "/article.html") + """
<main data-article-template="1"><section><div class="wrap"><div class="prose article-prose" id="article-root">
<div class="crumb"><a href="index.html">Store</a> › <a href="blog.html">Blog</a></div>
<p class="lead">Loading article…</p>
</div></div></section></main>
""" + foot()
    pages.append(write("article.html", article_tpl))

    # Static article pages (SEO) — body hydrates from articles.json at runtime
    os.makedirs(os.path.join(ROOT, "articles"), exist_ok=True)
    for a in published_articles:
        tags = "".join(f'<span class="chip">{esc(t)}</span> ' for t in a.get("tags", []))
        page = head(f"{a['title']} — MasoomDev Blog", strip_tags(a.get("excerpt", "")), f"/articles/{a['slug']}.html", "../") + f"""
<main data-article-slug="{a['slug']}"><section><div class="wrap"><div class="prose article-prose">
<div class="crumb"><a href="../index.html">Store</a> › <a href="../blog.html">Blog</a> › {esc(a['title'])}</div>
<div class="eyebrow">Blog · {esc(a.get('date',''))}</div>
<h1 id="article-title" style="font-size:clamp(1.8rem,4vw,2.6rem);margin:8px 0">{esc(a['title'])}</h1>
<p class="lead" id="article-excerpt">{esc(a.get('excerpt',''))}</p>
<div id="article-tags" style="margin:10px 0 4px">{tags}</div>
<div id="article-body" class="rich-content">{article_body_html(a.get('body'))}</div>
<hr style="border:0;border-top:1px solid var(--border);margin:36px 0">
<p><a class="btn btn-primary" href="{TRIAL_URL}">Try a tool free for 30 days</a>
<a class="btn btn-ghost" href="../blog.html">← All articles</a></p>
</div></div></section></main>
""" + foot("../")
        pages.append(write(f"articles/{a['slug']}.html", page))

    # ---------- Pricing ----------
    pricing = head("Pricing — MasoomDev Store",
                   f"Per-tool pricing for MasoomDev Windows tools: 30 Days from {money(price_range(tools, '30d')[0])}, Lifetime from {money(price_range(tools, 'lifetime')[0])}. Free 30-day trial first, 14-day refunds.", "/pricing.html") + f"""
<main><section><div class="wrap">
<div class="eyebrow">Pricing</div><h1 style="font-size:clamp(1.9rem,4.4vw,2.8rem)">Simple plans, priced per tool</h1>
<p class="lead">Every tool offers the same four plans — 30 Days, 90 Days, 180 Days and Lifetime — but each tool has its own prices. The cards show the range across the store; the table below lists every tool. Try free for 30 days first — buy only if it earns its place on your PC.</p>
<div style="margin-top:40px">{plans_html(summary_plans(tools), summary=True)}</div>
<h2 style="margin-top:52px">Price list — every tool</h2>
<p class="muted">All prices in USD. Open a tool's page to buy its plan.</p>
{price_table_html(tools)}
<div class="steps" style="margin-top:44px">
<div class="step"><h3>🎁 Free trial first</h3><p class="muted">30 days, full features, no card. The trial is the real tool, not a demo.</p></div>
<div class="step"><h3>✉️ Key by email</h3><p class="muted">Checkout sends your licence key straight to your inbox. Activate inside the app in seconds.</p></div>
<div class="step"><h3>💻 Your PCs</h3><p class="muted">Licences cover your own PCs up to the key's device limit. Deactivate in-app to move a slot.</p></div>
<div class="step"><h3>↩️ 14-day refunds</h3><p class="muted">Changed your mind within 14 days? Full refund through the payment provider, key deactivated.</p></div>
</div>
<p class="muted" style="margin-top:30px"><b>Checkout opening soon:</b> we're finishing payment setup. Until then every tool is fully usable on its free trial — <a href="{TRIAL_URL}">download and start today</a>, and your trial time won't be wasted.</p>
<h2 style="margin-top:44px">Pricing FAQ</h2>
<div style="margin-top:20px;max-width:820px">{faq_html()}</div>
</div></section></main>
""" + foot()
    pages.append(write("pricing.html", pricing))

    # ---------- Support / Terms / Privacy / 404 ----------
    support = head("Support & Contact — MasoomDev Store", f"Get help with any MasoomDev PC tool: email {EMAIL1} or {EMAIL2}, or WhatsApp {WHATSAPP_DISPLAY}.", "/support.html") + f"""
<main><section><div class="wrap"><div class="prose">
<div class="eyebrow">Support</div><h1 style="font-size:2.4rem">We're here to help</h1>
<p class="lead">Questions about a tool, your trial, a licence key or a refund? Contact us — a human (the developer) reads every message.</p>
<h2 id="contact">Developer contact</h2>
<div class="contact-grid">
<a class="contact-card" href="mailto:{EMAIL1}"><span class="ico">✉️</span><b>{EMAIL1}</b><span class="small muted">Main support email</span></a>
<a class="contact-card" href="mailto:{EMAIL2}"><span class="ico">✉️</span><b>{EMAIL2}</b><span class="small muted">Store support email</span></a>
<a class="contact-card" href="{WHATSAPP_URL}" target="_blank" rel="noopener"><span class="ico">💬</span><b>WhatsApp {WHATSAPP_DISPLAY}</b><span class="small muted">Chat with the developer</span></a>
</div>
<h2>Before you write</h2>
<p>Most answers are already here: <a href="pricing.html">pricing &amp; refunds</a>, each tool's page for features and requirements, and the FAQ on the <a href="index.html">home page</a>. If a tool misbehaves, tell us its name, Product ID, your Windows version, and what you clicked — a screenshot helps a lot.</p>
<h2>Licence help</h2>
<p>Lost your key, moved to a new PC, or hit a device limit? Email from the address you bought with and we'll sort it out. You can also deactivate a PC yourself inside the app: About → Deactivate.</p>
<h2>More from MasoomDev</h2>
<p>Android apps, free online tools and downloads live at <a href="https://masoomdev.online">masoomdev.online</a>.</p>
</div></div></section></main>
""" + foot()
    pages.append(write("support.html", support))

    terms = head("Terms — MasoomDev Store", "Terms for buying and using MasoomDev PC tools from masoomdev.store.", "/terms.html") + f"""
<main><section><div class="wrap"><div class="prose">
<div class="eyebrow">Legal</div><h1 style="font-size:2.4rem">Terms of Sale &amp; Use</h1>
<p class="muted">Short version below. The full terms live at <a href="https://masoomdev.online/terms/">masoomdev.online/terms</a> and apply to every MasoomDev tool.</p>
<h2>Trials</h2><p>Every tool includes a free 30-day trial with full features. After the trial, the tool asks for a licence key to keep working.</p>
<h2>Licences</h2><p>A licence key activates one tool (by Product ID) on your own PCs up to the key's device limit. Lifetime means the lifetime of the product, including updates. Keys are for your use — please don't share or resell them.</p>
<h2>Refunds</h2><p>Full refund within 14 days of purchase, no questions asked: email <a href="mailto:support@masoomdev.online">support@masoomdev.online</a>. Refunded keys are deactivated.</p>
<h2>Payments</h2><p>Checkout is handled by our payment provider (Paddle) as merchant of record; taxes may apply by country. Your licence key is delivered by email after payment.</p>
<h2>Software</h2><p>Tools are provided as-is for Windows 10/11. We work hard to keep them safe and honest, but to the extent the law allows, MasoomDev isn't liable for indirect losses from using them. Keep backups of important files — several tools can delete or modify files at your direction.</p>
</div></div></section></main>
""" + foot()
    pages.append(write("terms.html", terms))

    privacy = head("Privacy — MasoomDev Store", "How MasoomDev handles your data: tools run locally, minimal data, no selling.", "/privacy.html") + f"""
<main><section><div class="wrap"><div class="prose">
<div class="eyebrow">Legal</div><h1 style="font-size:2.4rem">Privacy Policy</h1>
<p class="muted">Short version below. The full policy lives at <a href="https://masoomdev.online/privacy/">masoomdev.online/privacy</a>.</p>
<h2>Tools run on your PC</h2><p>MasoomDev PC tools do their work locally. Your files, clipboard, recordings, codes and documents stay on your machine unless a feature you explicitly use sends something (for example, a download you start).</p>
<h2>Licensing</h2><p>Activation contacts our licence server with your key and a device identifier so we can enforce device limits and let you deactivate PCs. That's it — no usage tracking, no advertising IDs in the PC tools.</p>
<h2>Buying</h2><p>Payments are processed by Paddle; we receive your email and order details so we can deliver your key and support you. We never see your card number, and we never sell your data.</p>
<h2>This website</h2><p>masoomdev.store is a static site. Your theme and 🔀 Rebuild layout choices are stored only in your own browser (localStorage) and never sent to us.</p>
<h2>Contact</h2><p>Privacy questions: <a href="mailto:support@masoomdev.online">support@masoomdev.online</a>.</p>
</div></div></section></main>
""" + foot()
    pages.append(write("privacy.html", privacy))

    nf = head("Page not found — MasoomDev Store", "That page doesn't exist. Browse the MasoomDev PC tools catalogue instead.", "/404.html") + f"""
<main><section><div class="wrap" style="text-align:center;padding:40px 20px">
<div style="font-size:3.4rem">🧭</div><h1>Page not found</h1>
<p class="lead" style="margin-inline:auto">That page wandered off. The tools, however, are all right here.</p>
<p><a class="btn btn-primary" href="tools.html">Browse all tools</a> <a class="btn btn-ghost" href="index.html">Go home</a></p>
</div></section></main>
""" + foot()
    pages.append(write("404.html", nf))

    # ---------- SEO / meta files ----------
    today = datetime.date.today().isoformat()
    urls = ["/", "/tools.html", "/pricing.html", "/blog.html", "/support.html", "/terms.html", "/privacy.html"] + \
           [f"/tools/{t['slug']}.html" for t in tools] + \
           [f"/articles/{a['slug']}.html" for a in published_articles]
    sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + \
        "\n".join(f"  <url><loc>{SITE}{u}</loc><lastmod>{today}</lastmod></url>" for u in urls) + "\n</urlset>\n"
    write("sitemap.xml", sitemap)
    write("robots.txt", f"User-agent: *\nAllow: /\nDisallow: /admin.html\nSitemap: {SITE}/sitemap.xml\n")
    llms = f"# MasoomDev Store (masoomdev.store)\n\n> Store for MasoomDev Windows PC tools. Every tool has a free 30-day trial and its own prices for four plans (30 Days, 90 Days, 180 Days, Lifetime; USD) — 30 Days from {money(price_range(tools, '30d')[0])}, Lifetime from {money(price_range(tools, 'lifetime')[0])} — with 14-day refunds. Full price list: {SITE}/pricing.html · Downloads: https://masoomdev.online/apps/ · Support: support@masoomdev.online / support@masoomdev.store · WhatsApp: +92-3414928858\n\n## Tools\n" + \
        "\n".join(f"- [{t['name']}]({SITE}/tools/{t['slug']}.html) ({t['product_id']}, {t['category']}): {t['tagline']} Plans: " + ", ".join(f"{p['label']} {money(p['price'])}" for p in tool_plans(t)) + "." for t in tools) + \
        f"\n\n## Blog\n" + "\n".join(f"- [{a['title']}]({SITE}/articles/{a['slug']}.html) ({a.get('date','')}): {a.get('excerpt','')}" for a in published_articles) + \
        f"\n\n## Pages\n- [All tools]({SITE}/tools.html)\n- [Pricing]({SITE}/pricing.html)\n- [Blog]({SITE}/blog.html)\n- [Support & Contact]({SITE}/support.html)\n"
    write("llms.txt", llms)
    write("vercel.json", json.dumps({"cleanUrls": False, "trailingSlash": False,
        "headers": [{"source": "/assets/(.*)", "headers": [{"key": "Cache-Control", "value": "public, max-age=86400"}]}]}, indent=2))
    write("README.md", f"""# MasoomDev Store — masoomdev.store

Static store website for the {len(tools)} MasoomDev Windows PC tools. No build step:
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
""")
    site = {"storeName": "MasoomDev Store", "supportEmail": "support@masoomdev.online",
            "supportEmail2": "support@masoomdev.store", "whatsapp": "+92-3414928858",
            "githubRepo": "airtronunitedkingdom-byte/masoomdev-store",
            "apiBase": "https://api.masoomdev.store",
            "plans": [{"key": k, "label": l, "price": p} for k, l, p in PLANS]}
    if not os.path.exists(os.path.join(ROOT, "site.json")):
        write("site.json", json.dumps(site, indent=2))
    print(f"Built {len(pages)} HTML pages ({len(tools)} tools) + sitemap/robots/llms/vercel.json")
    return pages

if __name__ == "__main__":
    build()
