"""GeoNames -> one compact, gzipped list. Lines: name|region|cc|tz|search words. Biggest places first."""
import sys, gzip, unicodedata, collections
src, out = sys.argv[1], sys.argv[2]
def flat(s): return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()
clean = lambda s: s.replace("|", " ").strip()
countries = {}
for l in open(f"{src}/countryInfo.txt", encoding="utf-8"):
    if l.startswith("#"): continue
    c = l.rstrip("\n").split("\t")
    if len(c) > 7 and int(c[7] or 0) > 0: countries[c[0]] = ({"The Netherlands": "Netherlands"}.get(c[4], c[4]), int(c[7]))
for old in ("AN", "CS"): countries.pop(old, None)
admin = {}
for l in open(f"{src}/admin1CodesASCII.txt", encoding="utf-8"):
    c = l.rstrip("\n").split("\t"); admin[c[0]] = c[1].removesuffix(" Department")
SKIP = {"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"}
rows, tzs, regpop, regtz = [], collections.Counter(), collections.Counter(), {}
for l in open(f"{src}/cities500.txt", encoding="utf-8"):
    c = l.rstrip("\n").split("\t")
    if c[7] in SKIP or c[8] not in countries: continue
    key = f"{c[8]}.{c[10]}"; pop = int(c[14] or 0); region = admin.get(key, "")
    regpop[key] += pop; regtz.setdefault(key, collections.Counter())[c[17]] += pop + 1; tzs[c[17]] += 1
    alt = []
    if pop >= 50000:
        base = flat(c[1])
        for a in c[3].split(","):
            f = flat(a)
            if len(a) > 3 and f.replace(" ","").replace("-","").isalpha() and f.isascii() and f != base and f not in alt: alt.append(f)
    rows.append((pop, clean(c[1]), clean(region), c[8], c[17], alt))
# Regions people search for by name: Bali, Tuscany, Goa.
towns = {(r[1], r[3]) for r in rows}
for key, name in admin.items():
    cc = key[:2]
    if cc in countries and regpop[key] and (name, cc) not in towns:
        rows.append((min(regpop[key], 400000), clean(name), "", cc, regtz[key].most_common(1)[0][0], []))
# Well-known areas that aren't a town or an official region.
AREAS = """Algarve,Silver Coast,Alentejo Coast,Douro Valley|PT|Europe/Lisbon
Costa Brava,Costa Blanca,Costa del Sol,Costa de la Luz,Costa Tropical,Pyrenees,Picos de Europa,Sierra Nevada|ES|Europe/Madrid
Tenerife,Gran Canaria,Lanzarote,Fuerteventura,La Palma,La Gomera|ES|Atlantic/Canary
Mallorca,Menorca,Formentera|ES|Europe/Madrid
Amalfi Coast,Dolomites,Lake Como,Lake Garda,Cinque Terre|IT|Europe/Rome
Provence,Dordogne,French Riviera,French Alps,French Pyrenees|FR|Europe/Paris
Cyclades,Dodecanese,Peloponnese,Halkidiki,Corfu,Lefkada,Zakynthos,Kefalonia,Santorini,Paros,Naxos|GR|Europe/Athens
Cornwall,Devon,Somerset,Dorset,Sussex,Kent,Norfolk,Suffolk,Yorkshire,Lake District,Peak District,Cotswolds,New Forest,Snowdonia (Eryri),Pembrokeshire,Brecon Beacons (Bannau Brycheiniog),Scottish Highlands,Isle of Skye,Isle of Wight|GB|Europe/London
Connemara,West Cork,Wild Atlantic Way|IE|Europe/Dublin
Dalmatian Coast,Istria|HR|Europe/Zagreb
Cappadocia,Turquoise Coast|TR|Europe/Istanbul
Atlas Mountains,Agafay Desert,Sahara Desert|MA|Africa/Casablanca
Nusa Penida,Nusa Lembongan,Lombok,Gili Islands|ID|Asia/Makassar
Koh Phangan,Koh Samui,Koh Tao,Koh Lanta,Phuket Island|TH|Asia/Bangkok
Himalayas|IN|Asia/Kolkata
Annapurna Region|NP|Asia/Kathmandu
Sacred Valley|PE|America/Lima
Nicoya Peninsula,Osa Peninsula|CR|America/Costa_Rica
Riviera Maya|MX|America/Cancun
Baja California Peninsula|MX|America/Mazatlan"""
for line in AREAS.split("\n"):
    names, cc, tz = line.split("|"); tzs[tz] += 1
    rows += [(150000, n, "", cc, tz, []) for n in names.split(",") if (n, "", cc) not in {(r[1], r[2], r[3]) for r in rows if r[3] == cc}]
rows.sort(key=lambda r: (-r[0], r[1]))
zones = [z for z, _ in tzs.most_common()]; zi = {z: i for i, z in enumerate(zones)}
seen, lines = set(), []
for pop, name, region, cc, tz, alt in rows:
    if (name, region, cc) in seen: continue
    seen.add((name, region, cc))
    lines.append("|".join([name, "" if region == name else region, cc, str(zi[tz]), ";".join(alt)]))
head = "\t".join(zones) + "\n" + "\t".join(f"{k}={v[0]}" for k, v in sorted(countries.items(), key=lambda x: x[1][0])) + "\n"
body = (head + "\n".join(lines)).encode()
open(out, "wb").write(gzip.compress(body, 9, mtime=0))
print(len(lines), "places", len(countries), "countries", len(body)/1e6, "MB raw")
