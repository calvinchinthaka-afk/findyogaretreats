#!/usr/bin/env python3
"""Build the FindYogaRetreats static site.

Each page lives in src/<name>.html and starts with a meta comment, e.g.
  <!--meta {"title": "...", "description": "...", "css": ["pages"], "js": ["search"],
            "header": "solid" | "hero", "body_class": "...", "nav": "search", "footer": true} -->
The rest of the file is the page body (usually a <main> element).

The script wraps every page in partials/ (head, icon sprite, header, footer) and
writes the result to <name>.html in the project root. Edit src/ and partials/,
never the generated root .html files, then run:  python3 build.py
"""
import html
import json
import re
import shutil
import sys
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
PARTIALS = ROOT / "partials"
NAV_KEYS = ["search", "teachers", "destinations", "teacher-training", "magazine", "journal"]

HEAD = """<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{description}">
{seo}
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..500;1,6..72,300&family=Figtree:wght@400;500;600&display=swap" rel="stylesheet">
{styles}
</head>
<body{body_class}>

"""


PREVIEW_BAR = """<div class="preview-bar" role="note"><b>Preview</b><span class="pv-long"> · This is a preview of FindYogaRetreats. Retreats, prices and reviews are examples, and bookings aren’t open yet.</span><span class="pv-short"> · Example content, bookings not open yet</span></div>
"""


def money(n: int) -> str:
    return f"£{n:,}"


def card(rid: str, data: dict, compare: bool) -> str:
    r = data[rid]
    badge = f'\n          <span class="card-badge">{r["badge"]}</span>' if r.get("badge") else ""
    incl = "".join(f"<span>{i}</span>" for i in r["incl"])
    if r["free"]:
        policy = f'<p class="policy"><svg class="icon"><use href="#i-check"/></svg> {r["policy"]} <small>· {r["note"]}</small></p>'
    else:
        policy = f'<p class="policy is-flex"><svg class="icon"><use href="#i-calendar"/></svg> {r["policy"]} <small>· {r["note"]}</small></p>'
    cmp = (f'\n          <label class="compare-tick"><input type="checkbox" data-compare="{rid}"> Compare</label>' if compare else "")
    return f"""      <article class="card" data-id="{rid}" data-tags="{r['tags']}" data-price="{r['price']}" data-rating="{r['rating']}">
        <div class="card-media">
          <img loading="lazy" src="https://images.unsplash.com/{r['img']}?auto=format&fit=crop&w=800&q=70" alt="{r['alt']}">{badge}
          <button class="heart" aria-pressed="false" aria-label="Save to wishlist"><svg class="icon"><use href="#i-heart"/></svg></button>
        </div>
        <div class="card-body">
          <div class="card-meta"><span class="loc"><svg class="icon"><use href="#i-pin"/></svg> {r['loc']}</span></div>
          <h3><a href="{r['href']}">{r['title']}</a></h3>
          <div class="inclusions">{incl}</div>
          {policy}
          <div class="card-foot">
            <div class="price"><small>{r['days']} days · from</small><strong>{money(r['price'])} <span>/ person</span></strong></div>
            <div class="deposit">Deposit today <b>{money(r['deposit'])}</b><br>{r['rest']}</div>
          </div>{cmp}
        </div>
      </article>"""


def expand_cards(body: str, data: dict) -> str:
    def repl(m: re.Match) -> str:
        ids, _, opt = m.group(1).partition("|")
        return "\n".join(card(i.strip(), data, opt == "compare") for i in ids.split(","))
    return re.sub(r"\{\{cards:([^}]+)\}\}", repl, body)


def read_meta(path: Path) -> tuple[dict, str]:
    raw = path.read_text()
    m = re.match(r"\s*<!--meta (\{.*?\}) -->\n", raw, re.S)
    if not m:
        raise SystemExit(f"{path.name}: missing <!--meta {{...}} --> line")
    return json.loads(m.group(1)), raw[m.end():]


def page_url(site: dict, stem: str) -> str:
    base = site["site_url"].rstrip("/")
    return base + "/" if stem == "index" else f"{base}/{stem}.html"


def seo_tags(meta: dict, stem: str, site: dict, body: str = "") -> str:
    """Canonical, social sharing, robots, Search Console and (consent-gated) Analytics tags."""
    esc = lambda s: html.escape(s, quote=True)
    url = page_url(site, stem)
    lines = []
    if meta.get("private") or site.get("preview_mode"):
        lines.append('  <meta name="robots" content="noindex, nofollow">')
    if not meta.get("private"):
        lines.append(f'  <link rel="canonical" href="{url}">')
    lines += [
        f'  <meta property="og:site_name" content="{site["site_name"]}">',
        f'  <meta property="og:type" content="{meta.get("og_type", "website")}">',
        f'  <meta property="og:title" content="{esc(meta["title"])}">',
        f'  <meta property="og:description" content="{esc(meta.get("description", ""))}">',
        f'  <meta property="og:url" content="{url}">',
        f'  <meta property="og:image" content="{meta.get("image", site["default_share_image"])}">',
        '  <meta name="twitter:card" content="summary_large_image">',
        '  <meta name="theme-color" content="#33383c">',
    ]
    if site.get("search_console_verification"):
        lines.append(f'  <meta name="google-site-verification" content="{site["search_console_verification"]}">')
    # Google Analytics 4: only the settings go in the page. assets/consent.js loads
    # Google's script *after* the visitor accepts analytics cookies (UK PECR / GDPR).
    lines.append(f'  <script>window.FYR_GA_ID = "{site.get("ga_measurement_id", "")}";</script>')
    if not meta.get("private"):
        lines.append(structured_data(meta, stem, body, site))
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Structured data (schema.org JSON-LD). Every public page gets Organization,
# WebSite, WebPage and BreadcrumbList; FAQPage and ItemList are taken from the
# page itself; page-specific nodes come from the "schema" key in the meta line.
# ---------------------------------------------------------------------------
def _text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def structured_data(meta: dict, stem: str, body: str, site: dict) -> str:
    base = site["site_url"].rstrip("/")
    url = page_url(site, stem)
    org = {"@type": "Organization", "@id": f"{base}/#organization", "name": site["site_name"], "url": f"{base}/",
           "logo": {"@type": "ImageObject", "url": f"{base}/assets/favicon.svg"},
           "description": "A marketplace to find and book yoga retreats, with honest prices, plain-number cancellation terms and verified hosts."}
    website = {"@type": "WebSite", "@id": f"{base}/#website", "url": f"{base}/", "name": site["site_name"], "inLanguage": "en-GB",
               "publisher": {"@id": f"{base}/#organization"},
               "potentialAction": {"@type": "SearchAction", "target": {"@type": "EntryPoint", "urlTemplate": f"{base}/search.html?q={{search_term_string}}"},
                                   "query-input": "required name=search_term_string"}}
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", body, re.S)
    name = meta.get("crumb") or (_text(h1.group(1)) if h1 else meta["title"].split(" | ")[0])
    graph = [org, website]
    page = {"@type": meta.get("page_type", "WebPage"), "@id": f"{url}#webpage", "url": url, "name": meta["title"],
            "description": meta.get("description", ""), "isPartOf": {"@id": f"{base}/#website"}, "inLanguage": "en-GB",
            "primaryImageOfPage": {"@type": "ImageObject", "url": meta.get("image", site["default_share_image"])}}
    if meta.get("updated"):
        page["dateModified"] = meta["updated"]
    if stem != "index":
        crumbs = [("Home", f"{base}/")] + [(n, f"{base}/{u}") for n, u in meta.get("crumbs", [])] + [(name, url)]
        graph.append({"@type": "BreadcrumbList", "@id": f"{url}#breadcrumb", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(crumbs)]})
        page["breadcrumb"] = {"@id": f"{url}#breadcrumb"}
    else:
        page["about"] = {"@id": f"{base}/#organization"}
    graph.append(page)
    # Questions and answers written on the page (<details><summary>Q</summary><p>A</p></details>).
    faqs = [(_text(q), _text(a)) for q, a in re.findall(r"<details[^>]*>\s*<summary>(.*?)</summary>(.*?)</details>", body, re.S)]
    faqs = [(q, a) for q, a in faqs if q.endswith("?") and a]
    if len(faqs) >= 2:
        graph.append({"@type": "FAQPage", "@id": f"{url}#faq", "isPartOf": {"@id": f"{url}#webpage"}, "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]})
    # Retreat cards on the page become an ItemList.
    cards = re.findall(r'<article class="card[^"]*"[^>]*>.*?<h3><a href="([^"]+)">(.*?)</a></h3>', body, re.S)
    if len(cards) >= 2:
        graph.append({"@type": "ItemList", "@id": f"{url}#retreats", "name": meta.get("list_name", "Yoga retreats"), "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": _text(t), "url": f"{base}/{h}"} for i, (h, t) in enumerate(cards)]})
    for i, extra in enumerate(meta.get("schema", [])):
        node = json.loads(json.dumps(extra).replace("{base}", base).replace("{url}", url))
        node.setdefault("mainEntityOfPage", {"@id": f"{url}#webpage"})
        if i == 0 and node.get("@id"):
            page["mainEntity"] = {"@id": node["@id"]}   # e.g. the Person on a ProfilePage
        graph.append(node)
    data = {"@context": "https://schema.org", "@graph": graph}
    return '  <script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script>"


def sized_photos(body: str) -> str:
    """Give every Unsplash photo several widths, so phones download small files and big screens stay sharp.

    data-crop="16:11" asks for the photo in the shape of its frame. data-crop="3:4 4:3" gives phones the first
    shape and wider screens (761px up, or "3:2 4:5@901" for another width) the second. data-sizes says how wide it is shown, if not the usual."""
    def one(m: re.Match) -> str:
        tag = m[0]
        if "srcset=" in tag:
            return tag
        w = int(re.search(r"[?&]w=(\d+)", tag)[1])
        url = re.search(r'src="([^"]+)"', tag)[1]
        crop = (re.search(r' data-crop="([^"]+)"', tag) or [None, ""])[1].split()
        sizes = (re.search(r' data-sizes="([^"]+)"', tag) or [None, ""])[1]
        tag = re.sub(r' data-(crop|sizes)="[^"]*"', "", tag)
        widths = [x for x in (160, 320, 480, 640, 800, 1200, 1600, 2000) if x <= max(w * 1.5, 480)]
        sizes = sizes or ("100vw" if w >= 1400 else f"(max-width: 700px) {'94vw' if w >= 600 else '50vw'}, {'46vw' if w >= 1000 else '400px'}")

        def at(x: int, shape: str) -> str:   # cs=tinysrgb leaves out a 3 KB colour profile
            return re.sub(r"([?&])w=\d+", rf"\g<1>w={x}", url) + (f"&ar={shape}" if shape else "") + "&cs=tinysrgb"

        def srcset(shape: str) -> str:
            return ", ".join(f"{at(x, shape)} {x}w" for x in widths)
        first = crop[0] if crop else ""
        img = tag.replace(f'src="{url}"', f'src="{at(w, first)}" srcset="{srcset(first)}" sizes="{sizes}"', 1)
        if len(crop) < 2:
            return img
        wide, _, start = crop[1].partition("@")
        return f'<picture><source media="(min-width: {start or 761}px)" srcset="{srcset(wide)}" sizes="{sizes}">{img}</picture>'
    return re.sub(r'<img [^>]*src="https://images\.unsplash\.com/[^"]*[?&]w=\d+[^"]*"[^>]*>', one, body)


def build_page(path: Path, sprite: str, header: str, footer: str, data: dict, site: dict, banner: str) -> str:
    meta, body = read_meta(path)
    body = sized_photos(expand_cards(body, data))
    body = re.sub(r'href="journal/[^"]+"', 'href="article.html"', body)  # real articles live only on the app
    body, footer = (x.replace('href="report.html"', 'href="contact.html"') for x in (body, footer))  # so does the report form

    css = ["styles"] + meta.get("css", [])
    styles = "\n".join(f'  <link rel="stylesheet" href="assets/{c}.css">' for c in css)
    classes = [meta.get("body_class", "")] + (["preview"] if site.get("preview_mode") else [])
    body_class = f' class="{" ".join(c for c in classes if c)}"' if any(classes) else ""
    preview_bar = PREVIEW_BAR if site.get("preview_mode") else ""

    hdr = header.replace("{{header_class}}", "" if meta.get("header") == "hero" else " always-solid")
    current = meta.get("nav", path.stem)
    for key in NAV_KEYS:
        hdr = hdr.replace("{{cur_%s}}" % key, ' aria-current="page"' if key == current else "")

    scripts = "\n".join(f'<script src="assets/{j}.js"></script>' for j in ["consent", "main"] + meta.get("js", []))
    parts = [
        HEAD.format(title=meta["title"], description=meta.get("description", ""),
                    seo=seo_tags(meta, path.stem, site, body), styles=styles, body_class=body_class),
        "<!-- Generated by build.py from src/%s. Edit that file, not this one. -->\n" % path.name,
        sprite, "\n", preview_bar, hdr, "\n", body.rstrip(), "\n\n",
        footer if meta.get("footer", True) else "",
        "\n" + banner + "\n" + scripts + "\n</body>\n</html>\n",
    ]
    return "".join(parts)


def write_sitemap_and_robots(pages: list[Path], site: dict) -> int:
    today = date.today().isoformat()
    public = []
    for p in pages:
        meta, _ = read_meta(p)
        if not meta.get("private"):
            prio = "1.0" if p.stem == "index" else meta.get("priority", "0.6")
            public.append(f"  <url><loc>{page_url(site, p.stem)}</loc><lastmod>{today}</lastmod><priority>{prio}</priority></url>")
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(public) + "\n</urlset>\n")
    # Private pages (account, booking…) are kept out of Google with a noindex tag, not
    # Disallow: Google has to be allowed to crawl a page to see its noindex tag.
    robots = ["User-agent: *", "Allow: /", ""]
    if not site.get("preview_mode"):
        robots += [f"Sitemap: {site['site_url'].rstrip('/')}/sitemap.xml", ""]
    (ROOT / "robots.txt").write_text("\n".join(robots))
    return len(public)


def main() -> None:
    site = json.loads((PARTIALS / "site.json").read_text())
    sprite = (PARTIALS / "sprite.svg").read_text()
    header = (PARTIALS / "header.html").read_text()
    footer = (PARTIALS / "footer.html").read_text()
    banner = (PARTIALS / "cookie-banner.html").read_text()
    data = json.loads((PARTIALS / "retreats.json").read_text())
    pages = sorted(SRC.glob("*.html"))
    for page in pages:
        (ROOT / page.name).write_text(build_page(page, sprite, header, footer, data, site, banner))
    n = write_sitemap_and_robots(pages, site)
    print(f"Built {len(pages)} pages ({n} in sitemap.xml): " + ", ".join(p.name for p in pages))
    for key, label in (("ga_measurement_id", "Google Analytics ID"), ("search_console_verification", "Search Console code")):
        if not site.get(key):
            print(f"Note: {label} is empty in partials/site.json (see SETUP-GOOGLE.md).")
    if "--package" in sys.argv:
        package(pages, site)
    if "--web" in sys.argv:
        export_web(pages, data)


# Pages the Next.js app (web/) builds itself, with real data. Everything else is
# exported as content for web/app/[page] to show inside the live site's layout.
WEB_DYNAMIC = {"search", "booking", "signin", "account", "host-dashboard", "contact", "404"}


def web_links(body: str) -> str:
    """index.html → /, about.html#x → /about#x (the Next.js site has no .html in its URLs)."""
    body = re.sub(r'href="index\.html(#[^"]*)?"', lambda m: f'href="/{m.group(1) or ""}"', body)
    body = re.sub(r'href="host-dashboard\.html(#[^"]*)?"', lambda m: f'href="/host{m.group(1) or ""}"', body)
    body = body.replace('action="search.html"', 'action="/search"').replace('href="journal/', 'href="/journal/')
    body = re.sub(r'href="booking\.html[^"]*"', 'href="/search"', body)
    body = body.replace('href="advertise.html"', 'href="/magazine/advertise"')
    return re.sub(r'href="([a-z0-9-]+)\.html(\?[^"#]*)?(#[^"]*)?"', lambda m: f'href="/{m.group(1)}{m.group(2) or ""}{m.group(3) or ""}"', body)


def export_web(pages: list[Path], data: dict) -> None:
    """Write web/content/<page>.json and copy assets/ into web/public/assets."""
    out = ROOT / "web" / "content"
    out.mkdir(parents=True, exist_ok=True)
    n = 0
    for p in pages:
        meta, body = read_meta(p)
        body = re.sub(r"<!--static-->.*?<!--/static-->", "", body, flags=re.S)  # example results, only for the static preview
        samples = {m.group(0): expand_cards(m.group(0), data) for m in re.finditer(r"\{\{cards:[^}]+\}\}", body)}
        ld = ""
        if not meta.get("private"):
            raw = structured_data(meta, p.stem, expand_cards(body, data), json.loads((PARTIALS / "site.json").read_text()))
            obj = json.loads(raw[raw.index(">") + 1: raw.rindex("<")].replace("<\\/", "</"))
            obj["@graph"] = [n for n in obj["@graph"] if n.get("@type") not in ("Organization", "WebSite", "ItemList") or "#host" in n.get("@id", "")]
            ld = re.sub(r'(https://[^"/]+)/index\.html', r"\1/", json.dumps(obj, ensure_ascii=False))
            ld = re.sub(r'(https://[^"/]+/[a-z0-9-]+)\.html', r"\1", ld)
        doc = {
            "jsonld": ld,
            "title": meta["title"], "description": meta.get("description", ""), "header": meta.get("header", "solid"),
            "body_class": meta.get("body_class", ""), "nav": meta.get("nav", p.stem), "footer": meta.get("footer", True),
            "private": bool(meta.get("private")), "updated": meta.get("updated"), "js": meta.get("js", []),
            "html": web_links(sized_photos(body.strip())), "samples": {k: web_links(v) for k, v in samples.items()},
        }
        (out / f"{p.stem}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1))
        n += 1
    (out / "sprite.svg").write_text((PARTIALS / "sprite.svg").read_text())
    dest = ROOT / "web" / "public" / "assets"
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(ROOT / "assets", dest, ignore=shutil.ignore_patterns(".DS_Store"))
    print(f"Exported {n} pages to web/content/ and assets to web/public/assets/.")


def package(pages: list[Path], site: dict) -> None:
    """Copy only the files a web host needs into docs/ (what GitHub Pages serves)
    and also zip them, with one.com/Apache settings, as findyogaretreats-upload.zip."""
    out = ROOT / "docs"
    if out.exists():
        shutil.rmtree(out)
    out.mkdir()
    for p in pages:
        shutil.copy2(ROOT / p.name, out / p.name)
    for f in ("sitemap.xml", "robots.txt"):
        shutil.copy2(ROOT / f, out / f)
    shutil.copytree(ROOT / "assets", out / "assets", ignore=shutil.ignore_patterns(".DS_Store"))
    (out / ".nojekyll").write_text("")  # serve files as they are, no Jekyll processing
    if site.get("custom_domain"):
        (out / "CNAME").write_text(site["custom_domain"])  # no newline: matches what GitHub writes
    zip_path = ROOT / "findyogaretreats-upload.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(out.rglob("*")):
            if f.is_file() and f.name not in (".DS_Store", "CNAME", ".nojekyll"):
                z.write(f, f.relative_to(out))
        z.write(PARTIALS / "htaccess.txt", ".htaccess")
    files = sum(1 for f in out.rglob("*") if f.is_file())
    print(f"Packaged {files} files into docs/ (GitHub Pages) and {zip_path.name} for other hosts.")


if __name__ == "__main__":
    main()
