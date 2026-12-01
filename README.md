# FindYogaRetreats.com: website prototype

> **The live marketplace (accounts, hosts, bookings, payments, moderation) is in [`web/`](web/).** See [web/SETUP.md](web/SETUP.md). This folder's static pages are still used for its content pages: after editing `src/`, run `python3 build.py --web` to copy them into the web app.

A static HTML/CSS/JS design prototype of the whole site. **All retreats, hosts, people, prices, reviews and statistics are sample data.** Replace them with real data before launch. The legal page contains placeholder text only.

## Editing

Pages are built from parts so the header, footer and icons only live in one place:

| Folder / file | What it is |
|---|---|
| `src/*.html` | The content of each page. **Edit these.** |
| `partials/header.html`, `partials/footer.html`, `partials/sprite.svg` | Shared header, footer and icons |
| `partials/retreats.json` | Sample retreat cards, used with `{{cards:id,id}}` in any page |
| `assets/styles.css` | Design tokens and homepage styles |
| `assets/pages.css`, `assets/retreat.css` | Inner-page styles |
| `assets/main.js`, `assets/pages.js`, `assets/retreat.js` | Interactions |
| `*.html` in the root | **Generated.** Don't edit; run the build instead |

After changing anything in `src/` or `partials/`, rebuild:

```bash
python3 build.py
```

## Previewing

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open http://127.0.0.1:8765

## Publishing (GitHub Pages)

The live site is served by GitHub Pages from the `docs/` folder of the `main` branch, at **findyogaretreats.com**. To publish changes:

```bash
python3 build.py --package
```

```bash
git add -A && git commit -m "Describe the change" && git push
```

GitHub redeploys in about a minute. `build.py --package` also writes `findyogaretreats-upload.zip` (not committed) in case you ever move to other hosting.

**Preview mode** is on (`"preview_mode": true` in `partials/site.json`): every page shows a "Preview" bar and asks search engines not to index it. Turn it off only when the sample content has been replaced with real retreats and reviews.

### DNS for findyogaretreats.com (set at one.com)

| Type | Host | Value |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | calvinchinthaka-afk.github.io |

Once the domain loads, tick **Enforce HTTPS** under the repository's Settings → Pages.

## Pages

Home · Search results · Destinations · Destination guide (Bali) · Teacher training · Retreat detail · Booking & checkout · Match quiz · Compare · Wishlist · Account (trips, messages, reviews, settings) · Sign in · Journal · Article · About · How it works · Cancellation policies · How reviews work · Help centre · Contact · Gift cards · Group retreats · List your retreat · Host dashboard · Host profile · Teacher profile · Legal · 404

## SEO check

```bash
python3 tools/seo_audit.py docs/*.html
```

Checks every page for title and description length, canonical, Open Graph, exactly one H1, heading order (no skipped levels), structured data (JSON-LD) and image alt text. Add `--outline` to print each page's headings. To check the web app, run it and use `python3 tools/seo_audit.py --url http://127.0.0.1:3000 / /search …`.
