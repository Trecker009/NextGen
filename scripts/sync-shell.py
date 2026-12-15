"""Copy the shared header and footer from index.html into every other page,
and write the search data each page needs in its head.

The site has no build step. Pages are plain HTML and can be edited by hand;
only the blocks between the shell:top and shell:foot markers are shared.
After changing the header, menus, closing panel or footer in index.html, run:

    python scripts/sync-shell.py

A page can keep its own headline on the closing panel with a comment such as
<!-- closing: Put a named SDR on your accounts. --> after its header block.

The head:auto block holds the canonical link, the font preload and the
breadcrumb, FAQ and article data. All of it is read from the page itself, so
edit the page and run this again; never edit the block.
"""
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOP = re.compile(r"<!-- shell:top.*?<!-- /shell:top -->", re.S)
CLOSING = re.compile(r"<!-- closing: (.+?) -->")
FOOT = re.compile(r"<!-- shell:foot -->.*?<!-- /shell:foot -->", re.S)

SITE = "https://nextgensales.io/"
HEAD = re.compile(r"<!-- head:auto.*?<!-- /head:auto -->\r?\n", re.S)
GOOGLE_FONTS = re.compile(r'<link [^>]*href="https://fonts\.(?:googleapis|gstatic)\.com[^>]*>\r?\n')
PARENTS = {  # page name prefix: (breadcrumb name, parent page)
    "service-": ("The package", "services.html"), "case-": ("Case studies", "case-studies.html"),
    "playbook-": ("Playbooks", "playbooks.html"), "post-": ("Blog", "blog.html"),
}
MONTHS = "January February March April May June July August September October November December".split()


def text(fragment):
    """plain text of a piece of HTML"""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", fragment))).strip()


def breadcrumb(name, title):
    hubs = {page: label for label, page in PARENTS.values()}
    trail = [("Home", "")]
    for prefix, (label, parent) in PARENTS.items():
        if name.startswith(prefix) and name != parent:
            trail.append((label, parent))
    own = re.sub(r"^Playbook: | (?:\||—) NextGen(?: Sales)?$", "", title)
    trail.append((hubs.get(name, own), name))
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": label, "item": SITE + page} for i, (label, page) in enumerate(trail)]}


def faq(page):
    pairs = re.findall(r'<button class="faq-q"[^>]*>(.*?)<span class="plus">.*?<div class="faq-a"><div>(.*?)</div></div>', page, re.S)
    return {"@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": text(q), "acceptedAnswer": {"@type": "Answer", "text": text(a)}} for q, a in pairs]} if pairs else None


def article(name, title, desc, page):
    """a blog post; the byline and month are the ones printed at the top of the post"""
    who, month, year = re.search(r"<aside><b>(.*?)</b><span[^>]*>(\w+) (\d{4})</span>", page).groups()
    org = {"@type": "Organization", "name": "NextGen Sales", "url": SITE}
    return {"@type": "Article", "headline": text(re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S).group(1)), "description": desc,
            "datePublished": f"{year}-{MONTHS.index(month) + 1:02d}", "author": org if who == "NextGen team" else {"@type": "Person", "name": who},
            "publisher": org, "mainEntityOfPage": SITE + name}


def with_head(page, name):
    """canonical, font preload and whatever structured data the page does not already carry"""
    page = GOOGLE_FONTS.sub("", HEAD.sub("", page))
    title = text(re.search(r"<title>(.*?)</title>", page, re.S).group(1))
    desc = html.unescape(re.search(r'<meta name="description" content="(.*?)"', page).group(1))
    url = SITE + ("" if name == "index.html" else name)
    data = []
    if name == "index.html":
        data.append({"@type": "Organization", "name": "NextGen Sales", "url": SITE, "description": desc})
    elif name != "404.html" and '"BreadcrumbList"' not in page:
        data.append(breadcrumb(name, title))
    if '"FAQPage"' not in page and faq(page):
        data.append(faq(page))
    if name.startswith("post-"):
        data.append(article(name, title, desc, page))
    lines = ["<!-- head:auto · written by scripts/sync-shell.py -->"]
    if name != "404.html":
        lines.append(f'<link rel="canonical" href="{url}">')
    lines.append('<link rel="preload" href="assets/fonts/geist.woff2" as="font" type="font/woff2" crossorigin>')
    if data:
        graph = json.dumps({"@context": "https://schema.org", "@graph": data}, ensure_ascii=False).replace("</", "<\\/")
        lines.append(f'<script type="application/ld+json">{graph}</script>')
    lines.append("<!-- /head:auto -->")
    return page.replace('<link rel="icon"', "\n".join(lines) + '\n<link rel="icon"', 1)


def for_subpage(html):
    """Anchors that live on the homepage need its file name in front."""
    def fix(m):
        before, anchor = m.group(1), m.group(2)
        if anchor in ("book", "main"):
            return m.group(0)  # every page has its own content and booking panel
        if anchor in ("", "top"):
            return before + 'index.html"'
        if anchor == "calculator":
            return before + 'index.html#calculator"'
        return f'{before}index.html#{anchor}"'
    return re.sub(r'(<a\b[^>]*?href=")#([\w-]*)"', fix, html)


def with_closing(foot, page):
    """The closing panel, with the page's own headline where it has one."""
    own = CLOSING.search(page)
    if not own:
        return foot
    return re.sub(r'(<h2 class="h2 split">).*?(</h2>)', lambda m: m.group(1) + own.group(1) + m.group(2), foot, count=1)


def main():
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    top = for_subpage(TOP.search(index).group(0))
    foot = for_subpage(FOOT.search(index).group(0))
    count = 0
    for page in sorted(ROOT.glob("*.html")):
        old = new = page.read_text(encoding="utf-8")
        # index.html is the source of the shell; ad landing pages have no menus and a legal-only footer
        if page.name != "index.html" and "<!-- shell:top" in old:
            new = FOOT.sub(lambda _: with_closing(foot, old), TOP.sub(lambda _: top, old))
        new = with_head(new, page.name)
        if new != old:
            page.write_text(new, encoding="utf-8", newline="\r\n")
            count += 1
    print(f"{count} pages updated")


if __name__ == "__main__":
    main()
