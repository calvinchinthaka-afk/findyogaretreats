# FindYogaRetreats.com: website prototype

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

## Pages

Home · Search results · Destinations · Destination guide (Bali) · Teacher training · Retreat detail · Booking & checkout · Match quiz · Compare · Wishlist · Account (trips, messages, reviews, settings) · Sign in · Journal · Article · About · How it works · Cancellation policies · How reviews work · Help centre · Contact · Gift cards · Group retreats · List your retreat · Host dashboard · Host profile · Teacher profile · Legal · 404
