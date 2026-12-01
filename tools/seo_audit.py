#!/usr/bin/env python3
"""SEO and structure audit for built HTML pages.

Checks each page for: <html lang>, <title> (30–60 chars), meta description (70–160),
canonical, robots, Open Graph, exactly one <h1>, no skipped heading levels (h2 → h4),
no empty headings, JSON-LD that parses and has @context/@type, images without alt,
a <main> landmark, and duplicate titles/descriptions across pages.

Usage: python3 tools/seo_audit.py docs/*.html        (static site)
       python3 tools/seo_audit.py --url http://127.0.0.1:3100 / /search …   (live app)
"""
import json, re, sys, urllib.request
from html.parser import HTMLParser

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lang = None; self.title = ""; self.in_title = False; self.meta = {}; self.links = {}
        self.headings = []; self.cur = None; self.buf = ""; self.jsonld = []; self.in_ld = False; self.ld = ""
        self.imgs_no_alt = 0; self.mains = 0; self.hidden_depth = 0; self.stack = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html": self.lang = a.get("lang")
        if tag == "title": self.in_title = True
        if tag == "meta":
            k = a.get("name") or a.get("property")
            if k: self.meta[k.lower()] = a.get("content", "")
        if tag == "link" and a.get("rel"): self.links[a["rel"]] = a.get("href")
        if re.fullmatch(r"h[1-6]", tag): self.cur = tag; self.buf = ""
        if tag == "script" and a.get("type") == "application/ld+json": self.in_ld = True; self.ld = ""
        if tag == "img" and "alt" not in a: self.imgs_no_alt += 1
        if tag == "main": self.mains += 1
    def handle_endtag(self, tag):
        if tag == "title": self.in_title = False
        if self.cur and tag == self.cur:
            self.headings.append((int(tag[1]), re.sub(r"\s+", " ", self.buf).strip())); self.cur = None
        if tag == "script" and self.in_ld:
            self.in_ld = False; self.jsonld.append(self.ld)
    def handle_data(self, d):
        if self.in_title: self.title += d
        if self.cur: self.buf += d
        if self.in_ld: self.ld += d

def audit(name, html):
    p = Page(); p.feed(html)
    issues = []
    t = p.title.strip(); d = p.meta.get("description", "")
    if not p.lang: issues.append("no <html lang>")
    if not t: issues.append("no <title>")
    elif not 30 <= len(t) <= 65: issues.append(f"title {len(t)} chars (aim 30–65): {t!r}")
    if not d: issues.append("no meta description")
    elif not 70 <= len(d) <= 165: issues.append(f"description {len(d)} chars (aim 70–165)")
    noindex = "noindex" in p.meta.get("robots", "")
    if not p.links.get("canonical") and not noindex: issues.append("no canonical")
    for k in ("og:title", "og:description", "og:image"):
        if k not in p.meta: issues.append(f"no {k}")
    h1 = [h for h in p.headings if h[0] == 1]
    if len(h1) != 1: issues.append(f"{len(h1)} <h1> (need exactly 1)")
    prev = 0
    for lvl, text in p.headings:
        if not text: issues.append(f"empty <h{lvl}>")
        if prev and lvl > prev + 1: issues.append(f"heading jumps h{prev}→h{lvl} at {text[:40]!r}")
        prev = lvl
    if p.headings and p.headings[0][0] != 1: issues.append(f"first heading is h{p.headings[0][0]} ({p.headings[0][1][:40]!r})")
    types = []
    for raw in p.jsonld:
        try:
            j = json.loads(raw)
            for item in (j if isinstance(j, list) else j.get("@graph", [j]) if "@graph" in j else [j]):
                types.append(item.get("@type"))
            if "@context" not in (j[0] if isinstance(j, list) else j): issues.append("JSON-LD without @context")
        except Exception as e:
            issues.append(f"JSON-LD does not parse: {e}")
    if not p.jsonld and p.links.get("canonical"): issues.append("no structured data (JSON-LD)")
    if p.imgs_no_alt: issues.append(f"{p.imgs_no_alt} <img> without alt")
    if p.mains != 1: issues.append(f"{p.mains} <main> elements")
    return {"page": name, "title": t, "desc": d, "noindex": noindex, "h1": h1[0][1] if h1 else None,
            "outline": p.headings, "schema": types, "issues": issues}

def main():
    args = [a for a in sys.argv[1:] if a != "--outline"]
    results = []
    if args and args[0] == "--url":
        base = args[1].rstrip("/")
        for path in args[2:]:
            with urllib.request.urlopen(base + path) as r: results.append(audit(path, r.read().decode("utf8")))
    else:
        for f in args: results.append(audit(f.split("/")[-1], open(f, encoding="utf8").read()))
    for k in ("title", "desc"):
        seen = {}
        for r in results:
            if r[k] and not r["noindex"]: seen.setdefault(r[k], []).append(r["page"])
        for v, pages in seen.items():
            if len(pages) > 1:
                for r in results:
                    if r["page"] in pages: r["issues"].append(f"duplicate {k} with {', '.join(x for x in pages if x != r['page'])}")
    verbose = "--outline" in sys.argv
    total = 0
    for r in results:
        flag = "OK " if not r["issues"] else "FIX"
        total += len(r["issues"])
        print(f"{flag} {r['page']:<28} schema={r['schema']} {'(noindex)' if r['noindex'] else ''}")
        for i in r["issues"]: print(f"     - {i}")
        if verbose:
            for lvl, text in r["outline"]: print(f"       {'  ' * (lvl - 1)}h{lvl} {text[:70]}")
    print(f"\n{len(results)} pages, {total} issues")
    sys.exit(1 if total else 0)

if __name__ == "__main__":
    main()
