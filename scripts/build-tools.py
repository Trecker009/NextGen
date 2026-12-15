"""Write one page per tool and one page per category from tools.html.

tools.html is the only place a review is edited. After changing a price, a
score or a review there, run:

    python scripts/build-tools.py
    python scripts/sync-shell.py

Pages written: tool-<name>.html (153) and tools-<category>.html (19).
The long "What it does" text lives in the tool page itself, between the
what:start and what:end comments. It is kept when the pages are rebuilt.
"""
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://nextgensales.io/"
ARROW = '<svg class="arrow" width="15" height="15"><use href="#i-arrow"/></svg>'
TICKS = '<i class="bk tl"></i><i class="bk tr"></i><i class="bk bl"></i><i class="bk br"></i>'

# number: (file name, words used in "The best ... tools for 2027", related categories, page that shows the category at work)
CATEGORIES = {
    1: ("data-list-building", "data and list building", (2, 4), "service-outbound.html"),
    2: ("email-mobile-finders", "email and mobile finder", (3, 1), "service-outbound.html"),
    3: ("email-phone-verification", "email and phone verification", (2, 6), "service-outbound.html"),
    4: ("buying-signals", "buying signal and intent", (5, 19), "service-outbound.html"),
    5: ("visitor-identification", "website visitor identification", (4, 18), "service-abm.html"),
    6: ("cold-email", "cold email", (7, 3), "service-outbound.html"),
    7: ("mailbox-infrastructure", "mailbox and domain", (6, 3), "service-outbound.html"),
    8: ("linkedin-outreach", "LinkedIn outreach", (6, 17), "service-outbound.html"),
    9: ("dialling-calling", "dialling and calling", (10, 2), "service-sdrs.html"),
    10: ("conversation-intelligence", "conversation intelligence", (9, 11), "service-sdrs.html"),
    11: ("crm", "CRM", (12, 15), "service-sdrs.html"),
    12: ("sales-engagement", "sales engagement", (6, 11), "service-outbound.html"),
    13: ("automation-ai-agents", "automation and AI agent", (19, 4), "claude-code.html"),
    14: ("scheduling", "scheduling and meeting booking", (11, 9), "service-sdrs.html"),
    15: ("reporting-revops", "reporting and RevOps", (11, 16), "service-paid-media.html"),
    16: ("linkedin-ads", "LinkedIn ads and paid media", (18, 17), "service-paid-media.html"),
    17: ("linkedin-content", "LinkedIn content", (8, 16), "service-content.html"),
    18: ("abm-platforms", "ABM", (5, 16), "service-abm.html"),
    19: ("web-scraping", "web scraping and AI research", (13, 4), "claude-code.html"),
}
# names in the stack and top-3 tables that differ from the review's own name
ALSO = {"Anthropic API": "Claude API (Anthropic)", "Clay + custom scrapers": "Clay", "Google Workspace / M365 direct": "Google Workspace", "Dealfront": "Dealfront (Leadfeeder)"}


def text(markup):
    return html.unescape(re.sub(r"<[^>]+>", "", markup)).strip()


def first(pattern, where, default=""):
    m = re.search(pattern, where, re.S)
    return m.group(1) if m else default


def rows_of(page, section):
    start = page.index(f'id="{section}"')
    part = page[start:page.index("</section>", start)]
    return [re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r, re.S) for r in re.findall(r"<tr>(.*?)</tr>", part, re.S)][1:]


def read_directory(page):
    tools = []
    for m in re.finditer(r'<article class="tool-card" id="([^"]+)" data-c="[^"]*" data-k="(\d+)">(.*?)</article>', page, re.S):
        slug, cat, card = m.groups()
        lines = dict(re.findall(r"<dt>(.*?)</dt><dd>(.*?)</dd>", card, re.S))
        tools.append({
            "slug": slug, "cat": int(cat), "file": f"tool-{slug}.html",
            "name": re.sub(r"</?a[^>]*>", "", first(r"<b>(.*?)</b>", card)),
            "logo": first(r'(<span class="logo-tile">.*?</span>)(?=<div>)', card),
            "score": first(r'class="score"[^>]*>([\d.]+)<', card),
            "what": first(r"</div><p>(.*?)</p>", card), "verdict": first(r'<p class="verdict">(.*?)</p>', card),
            "pick": 'class="pick"' in card, "lines": lines,
        })
    cats = {}
    for m in re.finditer(r'<div class="cat-intro" data-cat-intro="(\d+)" hidden><h3 class="h3">(.*?)</h3>(.*?)</div>', page, re.S):
        paras = re.findall(r"<p>(.*?)</p>", m.group(3), re.S)
        cats[int(m.group(1))] = {"title": m.group(2), "intro": paras[0], "notes": [p for p in paras[1:] if 'href="tools-' not in p]}
    return tools, cats


def document(head, title, desc, schema, closing, main):
    h = re.sub(r"<title>.*?</title>", lambda _: f"<title>{title}</title>", head)
    h = re.sub(r'(<meta name="description" content=").*?">', lambda m: m.group(1) + html.escape(html.unescape(desc)) + '">', h)
    h = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', "", h, flags=re.S)
    h = h.replace("</head>", f'<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>\n</head>')
    return f"{h}<!-- shell:top --><!-- /shell:top -->\n<!-- closing: {closing} -->\n<main id=\"main\" tabindex=\"-1\">\n\n{main}\n\n<!-- shell:foot --><!-- /shell:foot -->\n</body>\n</html>\n"


def hero(crumb, h1, lead, acts, aside):
    return f'''<section class="page-hero lock-dark" id="top">
  <canvas class="fx-field fx-page" data-fx="beams" data-vx="0.8" aria-hidden="true"></canvas>
  <div class="wrap"><div class="grid"><div class="copy"><span class="crumb fade-in" style="--d:0ms">{crumb}</span><h1 class="display-l fade-in" style="--d:60ms">{h1}</h1><p class="lead fade-in" style="--d:150ms">{lead}</p><div class="acts fade-in" style="--d:240ms">{acts}</div></div>
    <div class="mini fade-in" style="--d:260ms">{aside}</div></div></div>
</section>'''


def section(body, kind="", anchor=""):
    return f'<section class="sec{" " + kind if kind else ""}"{f" id={chr(34)}{anchor}{chr(34)}" if anchor else ""}>\n  <div class="wrap">\n{body}\n  </div>\n</section>'


def heading(title, lead=""):
    return f'<div class="sec-head rv"><h2 class="h2 split">{title}</h2>{f"<p class={chr(34)}lead{chr(34)}>{lead}</p>" if lead else ""}</div>'


def button(label, href):
    return f'<a href="{href}" class="btn btn-primary">{TICKS}{label}</a>'


def ghost(label, href):
    return f'<a href="{href}" class="btn btn-ghost"><span>{label}</span>{ARROW}</a>'


def slot(label, why):
    return f'<span class="tbc" title="{why}">{label}</span>'


def ln(label, value):
    return f'<div class="ln"><span>{label}</span><span class="data">{value}</span></div>'


def card(t, cats, full=False):
    """a tool in a grid; full=True prints every line of the review"""
    lines = t["lines"] if full else {}
    body = "".join(f"<div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in lines.items())
    verdict = f'<p class="verdict">{t["verdict"]}</p>' if t["verdict"] else ""
    pick = '<span class="pick">NextGen pick</span>' if t["pick"] else ""
    where = "" if full else f'<span class="cat">{cats[t["cat"]]["title"]}</span>'
    return (f'<article class="tool-card"{f" id={chr(34)}{t["slug"]}{chr(34)}" if full else ""}><div class="top">{t["logo"]}<div><b><a href="{t["file"]}">{t["name"]}</a></b>{where}</div>'
            f'<span class="score" aria-label="Score {t["score"]} out of 5">{t["score"]}<i>/5</i></span></div><p>{t["what"]}</p>{verdict}{f"<dl>{body}</dl>" if body else ""}{pick}</article>')


def row(href, title, body):
    return f'<a class="row rv" href="{href}"><h3 class="h4">{title} {ARROW}</h3><p>{body}</p></a>'


def crumbs(*items):
    return {"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": text(n), "item": SITE + f} for i, (n, f) in enumerate(items)]}


def main():
    directory = (ROOT / "tools.html").read_text(encoding="utf-8")
    head = directory[:directory.index("<!-- shell:top")]
    tools, cats = read_directory(directory)
    by_name = {text(t["name"]): t for t in tools}
    assert set(cats) == set(CATEGORIES), "a category is missing from tools.html"
    cat_file = {n: f"tools-{CATEGORIES[n][0]}.html" for n in cats}

    def find(name):
        name = text(name)
        name = ALSO.get(name, name)
        if name in by_name:
            return by_name[name]
        name = re.sub(r"\s*\((?!Anthropic).*?\)", "", name).strip()
        return by_name.get(ALSO.get(name, name))

    # where NextGen says it uses a tool: the stack table, the service pages and the plays
    job = {}
    for what, names, why in rows_of(directory, "our-stack"):
        for name in re.split(r",|\s\+\s", re.sub(r"\(.*?\)", "", text(names))):
            if find(name):
                job[find(name)["slug"]] = (what, why)
    plays, services = {}, {}
    for f in sorted(ROOT.glob("playbook-*.html")) + sorted(ROOT.glob("service-*.html")) + [ROOT / "claude-code.html"]:
        page = f.read_text(encoding="utf-8")
        body = page[page.index("<main"):page.index("<!-- shell:foot")]
        entry = {"title": first(r"<h1[^>]*>(.*?)</h1>", body).rstrip("."), "lead": first(r'<p class="lead[^"]*"[^>]*>(.*?)</p>', body), "uses": set(re.findall(r'href="tool-([\w-]+)\.html"', body))}
        entry["uses"] |= {by_name[text(c)]["slug"] for c in re.findall(r'<span class="chip">(.*?)</span>', body) if text(c) in by_name}
        (plays if f.name.startswith("playbook-") else services)[f.name] = entry
    layer = {"service-outbound.html": "Automated outbound", "service-sdrs.html": "SDRs on top", "service-paid-media.html": "Paid media", "service-abm.html": "Account-based marketing", "service-content.html": "Content", "claude-code.html": "Built with Claude Code"}

    top3 = {}
    for n, (_, *names) in enumerate(rows_of(directory, "top-3"), 1):
        top3[n] = [(x, find(x)) for x in names]

    written = set()

    def write(name, page):
        (ROOT / name).write_text(page, encoding="utf-8", newline="\r\n")
        written.add(name)

    for t in tools:
        c, (_, noun, _, _) = cats[t["cat"]], CATEGORIES[t["cat"]]
        old = ROOT / t["file"]
        kept = first(r"<!-- what:start -->(.*?)<!-- what:end -->", old.read_text(encoding="utf-8")) if old.exists() else ""
        what = kept or f'<p>{slot("Longer description to come", "150 to 250 words, to come from NextGen")}</p>'
        lines = {"What it is": t["what"], **t["lines"], "Verdict": f'<b>{t["score"]} out of 5.</b> {t["verdict"]}'.strip()}
        review = "".join(f"<div><dt>{k}</dt><dd>{v}{' ' + slot('Price check pending', 'Check the price on the vendor page before launch') if k == 'Price' else ''}</dd></div>" for k, v in lines.items())
        used_in = [(f, layer[f]) for f, s in services.items() if t["slug"] in s["uses"]]
        my_plays = [(f, p) for f, p in plays.items() if t["slug"] in p["uses"]]
        use = ""
        if t["slug"] in job:
            what_for, why = job[t["slug"]]
            use += f"<p><b>{what_for}.</b> {why}.</p>"
        if used_in:
            links = [f'<a href="{f}">{n}</a>' for f, n in used_in]
            use += "<p>Part of " + (", ".join(links[:-1]) + " and " if len(links) > 1 else "") + links[-1] + ".</p>"
        sections = [("review", "The review", f'<dl class="review-lines">{review}</dl>'), ("what", "What it does", f"<!-- what:start -->{what}<!-- what:end -->")]
        if use:
            sections.append(("how-we-use-it", "How NextGen uses it", use))
        toc = "".join(f'<a href="#{a}">{h}</a>' for a, h, _ in sections) + '<a href="#alternatives">Alternatives</a>'
        prose = "".join(f'<h2 id="{a}">{h}</h2>{b}' for a, h, b in sections)
        article = (f'<div class="article"><aside><b>On this page</b>{toc}<div class="case-cta"><b>Want us to run it for you?</b><span>30 minutes with an operator.</span><a href="#book" class="btn btn-secondary">Book a call</a></div></aside>'
                   f'<div class="prose">{prose}</div></div>')
        others = sorted((x for x in tools if x["cat"] == t["cat"] and x is not t), key=lambda x: (-float(x["score"]), not x["pick"]))[:3]
        alternatives = heading(f"Alternatives to {t['name']}.") + '<div class="tool-cards dir">' + "".join(card(x, cats) for x in others) + f'</div><p class="more-line">{ghost("All " + noun + " tools", cat_file[t["cat"]])}</p>'
        parts = [hero(f'<a href="tools.html">Tech stack</a> · <a href="{cat_file[t["cat"]]}">{c["title"]}</a>', f'{t["name"]} review', t["what"] + ("" if t["what"].endswith(".") else "."),
                      button("Read the review", "#review") + ghost("See alternatives", "#alternatives"),
                      f'<span class="tool-id">{t["logo"]}{t["name"]}</span>' + ln("Score", f'{t["score"]} / 5') + ln("Category", c["title"]) + ln("Price", t["lines"].get("Price", "")) + (ln("Status", "NextGen pick") if t["pick"] else "")),
                 section(article, "lock-light"), section(alternatives, anchor="alternatives")]
        if my_plays:
            parts.append(section(heading("Plays that use it.") + '<div class="rows">' + "".join(row(f, p["title"], p["lead"]) for f, p in my_plays[:3]) + "</div>", "lock-light"))
        claim = (f'<div class="two"><div class="sec-head rv"><h2 class="h2 split">Work at {t["name"]}?</h2><p class="lead">Claim this listing to send us a correction or a new price. It doesn’t change the score.</p></div><div>'
                 f'<form class="mform" data-mail-form data-subject="Claim listing: {html.escape(text(t["name"]))}" novalidate><label>Name<input type="text" name="Name" required autocomplete="name"></label>'
                 '<label>Work email<input type="email" name="Work email" required placeholder="name@company.com" autocomplete="email"></label>'
                 '<label class="full">What should we correct?<textarea name="Correction" rows="3" required></textarea></label>'
                 '<button type="submit" class="btn btn-secondary">Write the email</button><p class="caption">This opens a ready-written email in your own email app. <a class="link" href="privacy.html">Privacy policy</a></p></form><p class="form-err" role="alert"></p></div></div>')
        parts.append(section(claim, "" if my_plays else "lock-light", "claim"))
        schema = {"@context": "https://schema.org", "@graph": [
            {"@type": "SoftwareApplication", "name": text(t["name"]), "applicationCategory": "BusinessApplication", "description": text(t["what"]),
             "review": {"@type": "Review", "author": {"@type": "Organization", "name": "NextGen Sales"}, "reviewRating": {"@type": "Rating", "ratingValue": t["score"], "bestRating": "5"}, "reviewBody": text(t["verdict"] or t["lines"].get("Strengths", ""))}},
            crumbs(("Tech stack", "tools.html"), (c["title"], cat_file[t["cat"]]), (t["name"], t["file"]))]}
        write(t["file"], document(head, f'{t["name"]} review 2027: price, strengths and verdict — NextGen', f'{text(t["name"])} scores {t["score"]} out of 5 in our review: what it costs, who it suits, where it breaks and what to use instead.', schema, "Want us to run this stack for you?", "\n\n".join(parts)))

    for n, c in cats.items():
        _, noun, related, shown = CATEGORIES[n]
        mine = [t for t in tools if t["cat"] == n]
        picks = ""
        for i, (label, t) in enumerate(top3[n], 1):
            own = t is None or "custom scrapers" in label
            name = label if own or not t else f'<a href="{t["file"]}">{label}</a>'
            why = ("Our method, not a tool. Signals we build ourselves, plus people who follow up." if n == 18 else f'Our method, not a tool: <a href="{t["file"]}">Clay</a> plus custom scrapers we build with Claude Code.') if own else (t["verdict"] or t["lines"]["Strengths"])
            picks += f'<article class="mod rv"><span class="n">{i:02d}</span><h3 class="h4">{name}</h3><p>{why}</p></article>'
        best = [text(re.sub(r"\s*\(.*?\)", "", x)) for x, _ in top3[n]]
        slugs = {t["slug"] for t in mine}
        work = sorted(((len(slugs & p["uses"]), f, p) for f, p in plays.items() if slugs & p["uses"]), key=lambda x: -x[0])[:2]
        work = [(f, p) for _, f, p in work] + [(shown, services[shown])]
        notes = "".join(f"<p>{p}</p>" for p in c["notes"])
        first_para = heading("Our top 3.") + f'<div class="picks">{picks}</div>' + (f'<div class="prose cat-notes rv">{notes}</div>' if notes and n != 4 else "")
        parts = [hero('<a href="tools.html">Tech stack</a>', f"The best {noun} tools for 2027", c["intro"], button(f"See all {len(mine)} reviews", "#reviews") + ghost("Our top 3", "#top-3"),
                      f'<span class="chrome">our top 3</span>' + "".join(ln(f"{i}", html.escape(b, quote=False)) for i, b in enumerate(best, 1)) + ln("Reviewed", f"{len(mine)} tools")),
                 section(first_para, "lock-light", "top-3"),
                 section(heading("Every review.", "List prices come from public pricing pages in mid to late 2026 and change often. Check the vendor’s page before you buy.") + '<div class="tool-cards dir">' + "".join(card(t, cats, True) for t in mine) + "</div>", anchor="reviews"),
                 section(heading("How we use this category.") + '<div class="rows">' + "".join(row(f, p["title"] if f.startswith("playbook") else layer[f], p["lead"]) for f, p in work) + "</div>", "lock-light"),
                 section(heading("Related categories.") + '<div class="rows">' + "".join(row(cat_file[r], cats[r]["title"], f'{sum(t["cat"] == r for t in tools)} tools reviewed. Our first choice: {html.escape(text(top3[r][0][0]), quote=False)}.') for r in related) + "</div>")]
        schema = {"@context": "https://schema.org", "@graph": [
            {"@type": "ItemList", "name": f"The best {noun} tools for 2027", "numberOfItems": len(mine), "itemListElement": [{"@type": "ListItem", "position": i, "name": text(t["name"]), "url": SITE + t["file"]} for i, t in enumerate(mine, 1)]},
            crumbs(("Tech stack", "tools.html"), (c["title"], cat_file[n]))]}
        write(cat_file[n], document(head, f"The best {noun} tools for 2027 — NextGen", f"{len(mine)} {noun} tools reviewed line by line: price, strengths, watch-outs and whether we’d buy them again.", schema, "Want us to run this stack for you?", "\n\n".join(parts)))

    # pages for tools that are no longer in the directory
    for f in list(ROOT.glob("tool-*.html")) + list(ROOT.glob("tools-*.html")):
        if f.name not in written:
            print("no longer in tools.html, delete by hand:", f.name)

    site = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    site = re.sub(r"\s*<url><loc>[^<]*/tools?-[^<]*</loc></url>", "", site)
    site = site.replace("</urlset>", "".join(f"  <url><loc>{SITE}{f}</loc></url>\n" for f in [*cat_file.values(), *(t["file"] for t in tools)]) + "</urlset>")
    site = re.sub(r"(</url>)(\s*<url>)", r"\1\n  <url>", site)
    (ROOT / "sitemap.xml").write_text(site, encoding="utf-8", newline="\r\n")
    print(f"{len(tools)} tool pages and {len(cats)} category pages written")


if __name__ == "__main__":
    main()
