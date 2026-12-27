#!/usr/bin/env python3
"""Writes a plain-HTML copy of the site into index.html, plus llms.txt and sitemap.xml.

The live page is drawn by JavaScript from data.json. Search engines that run JavaScript see
that page; crawlers and AI tools that do not (and link previews) only see the HTML file, so
this script puts the same content into index.html as simple text between <!--pre:app-->
markers. Browsers with JavaScript hide it (the `.js .pre` rule) and draw the real page.
It also fills the menu and the CV link, so the header has its final height before the
script runs, and makes a WebP copy of any photo in img/ that does not have one yet.

Run from the repository root after data.json is refreshed:  python3 scripts/prerender.py
"""
import datetime, glob, html, json, os, re

SITE = "https://shak-nayem-uddin.github.io/"
D = json.load(open("data.json", encoding="utf-8"))
S = D.get("site", {})
P = D.get("programmes") or {}
MONTHS = "January February March April May June July August September October November December".split()


def prog(m):
    key, fallback = m.group(1), m.group(2) or ""
    v = P.get(key)
    if v in (None, "", 0):
        return fallback
    if key == "through":
        y, mo = str(v).split("-")[:2]
        return f"{MONTHS[int(mo) - 1]} {y}"
    v = int(v)
    if key in ("inperson", "online"):
        return f"{v // 100 * 100:,}+"
    return f"{v:,}"


def months(n):
    """The same wording as the page: "3 years 1 month", "4 months"."""
    y, r = divmod(int(n), 12)
    return " ".join(f"{v} {u}{'' if v == 1 else 's'}" for v, u in ((y, "year"), (r, "month")) if v)


def since(m):
    y, mo = int(m.group(1)), int(m.group(2))
    t = datetime.date.today()
    n = (t.year - y) * 12 + t.month - mo
    return months(n)


ENTRIES = str(len([i for i in D.get("items", []) if i.get("ach")]))


def clean(t):
    t = str(t or "")
    t = re.sub(r"\{prog:(count|attendance|inperson|online|through)(?:\|([^}]*))?\}", prog, t)
    t = re.sub(r"\{since:(\d{4})-(\d{1,2})\}", since, t)
    t = t.replace("{entries}", ENTRIES)
    t = re.sub(r"\{[a-z]+(:[^}]*)?\}", "", t)
    return t.replace("*", "").strip()


def e(t):
    return html.escape(clean(t), quote=False)


def lines(t):
    return [l.strip() for l in str(t or "").split("\n") if l.strip()]


def tokens(t):
    t = re.sub(r"\{prog:(count|attendance|inperson|online|through)(?:\|([^}]*))?\}", prog, str(t or ""))
    return re.sub(r"\{since:(\d{4})-(\d{1,2})\}", since, t).replace("{entries}", ENTRIES)


def cells(l):
    return [c.strip() for c in tokens(l).split("|")]


pages = D.get("pages", [])
secs = [s for s in D.get("sections", []) if str(s.get("show", "Yes")).strip().lower() != "no"]
order = {p["id"]: i for i, p in enumerate(pages)}
secs.sort(key=lambda s: (order.get(s.get("page"), 99), float(s.get("order") or 0)))
SKIP_ITEMS = {"preview", "featured", "latest", "years", "record", "stats", "gallery", "photo", "meet", "message", "contact", "card"}

out = []
name = S.get("name") or "Sk Nayem Uddin"
out.append(f'<div class="pre"><header><h1>{e(name)}</h1><p>{e(S.get("positioning") or S.get("role"))} · {e(S.get("degrees"))} · {e(S.get("location"))}</p>'
           f'<p>{e(S.get("current"))}</p></header>')
for p in pages:
    ps = [s for s in secs if s.get("page") == p["id"]]
    if not ps:
        continue
    out.append(f'<section id="pre-{html.escape(p["id"])}"><h2>{e(p.get("label"))}</h2>')
    for s in ps:
        if s.get("heading") and s.get("type") not in ("hero",):
            out.append(f"<h3>{e(s['heading'])}</h3>")
        elif s.get("type") == "hero":
            out.append(f"<p><strong>{e(s.get('heading'))}</strong></p>")
        for para in lines(s.get("body")):
            if s.get("type") in ("featured", "latest", "stats", "system") or re.fullmatch(r"\d+", para):
                continue
            out.append(f"<p>{e(para)}</p>")
        if s.get("type") in SKIP_ITEMS or s.get("type") == "hero":
            continue
        li = []
        if s.get("type") == "projects" and re.search(r"(?m)^Project\s+\d+\s*\|", s.get("items") or ""):
            # case studies in blocks: "Project 01 | photo tag", then "Label: text" and "- bullet" lines
            ul = False
            for l in lines(s["items"]):
                bullet = l.startswith("- ")
                if ul != bullet:
                    out.append("<ul>" if bullet else "</ul>")
                    ul = bullet
                k = re.match(r"([A-Z][A-Za-z&' ]{2,40}):\s*(.*)$", l)
                no = re.match(r"(Project\s+\d+)\s*\|", l)
                if no:
                    case = no[1]
                elif bullet:
                    out.append(f"<li>{e(l[2:])}</li>")
                elif k and k[1] == "Title":
                    out.append(f"<h3>{e(case)} — {e(k[2])}</h3>")
                elif k:
                    out.append(f"<p><strong>{e(k[1])}</strong>{': ' + e(k[2]) if k[2] else ''}</p>")
                else:
                    out.append(f"<p>{e(l)}</p>")
            if ul:
                out.append("</ul>")
            continue
        for l in lines(s.get("items")):
            if l.startswith("---"):
                c = cells(l)
                li.append("<li><strong>" + " — ".join(e(x) for x in c[1:] if x) + "</strong></li>")
                continue
            c = [x for x in cells(l) if x and not x.startswith("#") and not x.startswith("http")]
            if s.get("type") == "work" and len(c) > 3:  # Number | Title | Category | Text
                c = c[1:]
            if s.get("type") == "system":
                c = c[:2]
            if s.get("type") == "career":  # the last cell is a bare number of months
                c = [months(x) if x.isdigit() else x for x in c]
            if not c:
                continue
            if s.get("type") in ("roles", "projects"):
                head, rest = " — ".join(e(x) for x in c[:3]), c[3:]
                body = " ".join(e(x).replace("; ", ". ") for x in rest if not re.fullmatch(r"[\w, -]*", x) or len(x) > 60)
                li.append(f"<li><strong>{head}</strong>. {body}</li>")
            else:
                li.append("<li>" + " — ".join(e(x) for x in c) + "</li>")
        if li:
            out.append("<ul>" + "".join(li) + "</ul>")
    if p["id"] == "record":
        items = [i for i in D.get("items", []) if i.get("ach")]
        mon = lambda i: next((k for k, m in enumerate(MONTHS) if str(i.get("date", "")).lower().startswith(m[:3].lower())), 0)
        items.sort(key=lambda i: (str(i.get("year")), mon(i)), reverse=True)
        out.append("<ul>" + "".join(f"<li>{e(i.get('date') or i.get('year'))}: {e(i['ach'])}</li>" for i in items[:40]) + "</ul>")
    out.append("</section>")
contact = []
if S.get("email"):
    contact.append(f'<a href="mailto:{html.escape(S["email"])}">{html.escape(S["email"])}</a>')
if S.get("phone"):
    contact.append(html.escape(S["phone"]))
if S.get("linkedin"):
    contact.append(f'<a href="{html.escape(S["linkedin"])}">LinkedIn</a>')
if S.get("cv_url"):
    contact.append(f'<a href="{html.escape(S["cv_url"])}">Download CV</a>')
out.append(f'<footer><p>{" · ".join(contact)}</p></footer></div>')
app = "".join(out)

nav = "".join(f'<a href="{"#" + html.escape(p["id"]) if i else "#"}" data-go="{html.escape(p["id"])}"{"" if i else " class=\"home-link\""}>{e(p.get("label"))}</a>'
              for i, p in enumerate(pages))
cv = (f'<a class="hcv" id="hcv" href="{html.escape(S["cv_url"])}" target="_blank" rel="noopener">' if S.get("cv_url")
      else '<a class="hcv" id="hcv" href="#" target="_blank" rel="noopener" hidden>')

ix = open("index.html", encoding="utf-8").read()
new = ix
for key, val in (("app", app), ("nav", nav), ("cv", cv)):
    new = re.sub(rf"<!--pre:{key}-->.*?<!--/pre:{key}-->", lambda m: f"<!--pre:{key}-->{val}<!--/pre:{key}-->", new, count=1, flags=re.S)
if new != ix:
    open("index.html", "w", encoding="utf-8").write(new)
    print("index.html: static copy updated")

# llms.txt: a short plain-text profile for AI assistants
L = [f"# {name}", "", f"> {clean(S.get('positioning'))}. {clean(S.get('current'))}. Based in {clean(S.get('location'))}.", ""]
for sid in ("home-meet", "pro-about"):
    s = next((x for x in secs if x["id"] == sid), None)
    if s:
        L += [clean(b) for b in lines(s.get("body")) if not clean(b).lower().startswith("assalamu")] + [""]
for sid, title in (("exp-career", "Career"), ("pro-edu", "Education"), ("pro-cert", "Certifications"), ("pro-research", "Research"), ("pro-awards", "Awards"), ("proj-numbers", "Programmes at Imam Bukhari Trust")):
    s = next((x for x in secs if x["id"] == sid), None)
    if s:
        L.append(f"## {title}")
        for l in lines(s.get("items")):
            if l.startswith("---"):  # a part's title, so that courses in progress are not read as completed
                L.append(" — ".join(clean(c) for c in cells(l)[1:] if c) + ":")
                continue
            L.append("- " + " — ".join(clean(c) for c in cells(l) if c and not re.fullmatch(r"\d+|\{since:[^}]*\}", c)))
        L.append("")
L += ["## Links", f"- Website: {SITE}", f"- LinkedIn: {S.get('linkedin', '')}", f"- CV: {S.get('cv_url', '')}", f"- Email: {S.get('email', '')}", ""]
txt = "\n".join(L)
if not os.path.exists("llms.txt") or open("llms.txt", encoding="utf-8").read() != txt:
    open("llms.txt", "w", encoding="utf-8").write(txt)
    print("llms.txt updated")

# sitemap: last-modified date follows the content
today = datetime.date.today().isoformat()
sm = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url><loc>{SITE}</loc><lastmod>{today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority><image:image><image:loc>{SITE}img/og.jpg</image:loc></image:image><image:image><image:loc>{SITE}img/hero.jpg</image:loc></image:image></url>
</urlset>
"""
if new != ix or not os.path.exists("sitemap.xml"):
    open("sitemap.xml", "w", encoding="utf-8").write(sm)

# WebP copies for photos added later
try:
    from PIL import Image, ImageOps
    for f in glob.glob("img/*.jpg") + glob.glob("img/*.jpeg") + glob.glob("img/*.png"):
        w = os.path.splitext(f)[0] + ".webp"
        if os.path.basename(f).startswith("og.") or os.path.exists(w):
            continue
        im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
        im.thumbnail((1800, 1800))
        im.save(w, "WEBP", quality=78, method=6)
        print("made", w)
except ImportError:
    print("Pillow not installed: WebP step skipped")
