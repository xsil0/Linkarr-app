"""Reads a whole post you paste or share: every MEGA link in it, what each one is, and which ones
to tick by default. Linkarr never opens the page the text came from; it only reads what you give it.

Posts usually come in one of two shapes: one link per season, or the same thing in several
qualities. So links are grouped by title and season, and in each group only the best quality is
ticked. Links Linkarr can't tell apart stay ticked, so "Add" on an ordinary post takes everything.
"""
import asyncio
import re

from . import captcha, decode
from .mega import MegaError, find_links
from .parse import parse_name

MAX_LINKS = 250
MAX_TEXT = 400_000  # a long forum thread copied whole
MAX_CODES = 1000  # Base64 codes decoded per post
_RES_ORDER = {"2160p": 4, "1080p": 3, "720p": 2, "576p": 1, "480p": 0}
_RES = re.compile(r"\b(2160p|1080p|720p|576p|480p|4k|uhd)\b", re.I)
_PASSWORD = re.compile(r"\b(?:password|passwd|pass|pw|pwd)\b\s*(?:is\b|[:=\-])\s*([^\s<>\"]{1,100})", re.I)
_TOKEN = re.compile(r"(?<![A-Za-z0-9+/_=-])[A-Za-z0-9+/_-]{24,}={0,2}(?![A-Za-z0-9+/_=-])")
_URL = re.compile(r"https?://\S+", re.I)


def _norm_res(text: str) -> str | None:
    m = _RES.search(text or "")
    if not m:
        return None
    r = m.group(1).lower()
    return "2160p" if r in ("4k", "uhd") else r


def find_password(text: str) -> str:
    """The archive password a post mentions ('Password: abc'), or ''. Only ever a suggestion."""
    m = _PASSWORD.search(text or "")
    return m.group(1).strip(".,;") if m else ""


def _labels(text: str, urls: list[str]) -> dict[str, str]:
    """What the post says next to each link: the words before it on its line, or the line above."""
    out: dict[str, str] = {}
    lines = (text or "").splitlines()
    prev = ""
    for line in lines:
        hits = find_links(decode._with_scheme(line))
        words = _URL.sub(" ", line)
        words = re.sub(r"[#\w/.-]*mega(?:\.co)?\.nz\S*", " ", words, flags=re.I)
        words = re.sub(r"\s+", " ", words).strip(" :-–|>*[]")
        for u in hits:
            if u in urls and u not in out:
                out[u] = (words or prev)[:80]
        if not hits and line.strip():
            prev = re.sub(r"\s+", " ", line).strip(" :-–|>*[]")
        elif not line.strip():
            prev = ""
    return out


def unescape(text: str) -> str:
    """Reddit's Markdown (and some forums) put a backslash before _ * # in a pasted link: mega.nz/folder/ab\\_cd#…
    The backslash isn't part of the link."""
    return re.sub(r"\\([_*#!~\-])", r"\1", text or "")


def _base(host: str) -> str:
    """'fora.example.eu' → 'example.eu': the part sites share across their subdomains."""
    return ".".join(host.split(".")[-2:])


def page_note(text: str, hosts: list[str]) -> str:
    """What to say when the text is a link to a web page (a forum thread, a Reddit post) with no MEGA link,
    no captcha link and no code in it. '' when it isn't one. Linkarr never opens the page to look.

    hosts are the captcha sites in use ([] when captcha links are off). When the page is on the same site
    as one of them (a forum on fora.example.eu, its captcha links on lnk.example.eu), the note says which
    links to copy from the post."""
    m = _URL.search(text or "")
    if not m:
        return ""
    site = re.sub(r"^[a-z]+://", "", m.group(0), flags=re.I).split("/")[0].split(":")[0].lower().removeprefix("www.")
    if not site:
        return ""
    lines = [f"That's a page on {site}, not a download link. Linkarr doesn't open pages."]
    sibling = next((h for h in hosts if h != site and _base(h) == _base(site)), "")
    if sibling:
        lines.append(f"Open the post and copy its {sibling} link (or its Base64 code), then paste that here.")
    else:
        lines.append("Open the post and copy its MEGA link, Base64 code, or text with the links, then paste that.")
        if not hosts:
            lines.append("If the post's links open a captcha page, add that site in Settings → Downloads → Captcha sites.")
    return "\n".join(lines)


def links_in(text: str, hosts: list[str]) -> tuple[list[str], list[str]]:
    """(MEGA links, captcha links) in a post, in order. Base64 codes in the text are decoded too."""
    text = unescape((text or "")[:MAX_TEXT])
    mega = find_links(decode._with_scheme(text))
    caps = captcha.find(text, hosts)
    for tok in list(dict.fromkeys(_TOKEN.findall(text)))[:MAX_CODES]:
        if "mega" in tok.lower() and "/" in tok:
            continue  # part of a link, not a code
        got = decode.unwrap(tok, hosts=hosts)
        for u in got["links"]:
            if u not in mega:
                mega.append(u)
        for u in got["captcha"]:
            if u not in caps:
                caps.append(u)
    return mega, caps


def choose(items: list[dict]) -> None:
    """Ticks the links to add: everything, except that where one title and season comes in several
    qualities only the best is ticked. Sets 'group' (rows that are alternatives share one) and 'selected'."""
    groups: dict[tuple, list[dict]] = {}
    for it in items:
        if it.get("error") or it.get("queued") or it.get("have"):
            it["selected"] = False
            it["group"] = ""
            continue
        seasons = ",".join(str(s) for s in it.get("seasons") or [])
        key = (re.sub(r"[^a-z0-9]+", "", (it.get("title") or "").lower()), it.get("year") if not seasons else None, seasons)
        groups.setdefault(key, []).append(it)
    n = 0
    for key, rows in groups.items():
        quals = {r.get("resolution") for r in rows}
        alternatives = len(rows) > 1 and key[0] and len(quals) == len(rows) and None not in quals
        if alternatives:
            n += 1
            best = max(rows, key=lambda r: _RES_ORDER.get(r["resolution"], -1))
            for r in rows:
                r["group"] = f"g{n}"
                r["selected"] = r is best
        else:
            for r in rows:
                r["group"] = ""
                r["selected"] = True


def _shelf(ctx) -> list[tuple[dict, str, set]]:
    """Every folder in your libraries: (library, folder, season numbers found as 'Season N' folders)."""
    from . import files, jobs
    out = []
    for lib in jobs.libraries(ctx.db):
        if lib["aside"]:
            continue  # kept-aside downloads aren't part of what you own
        base = jobs.lib_dir(ctx.cfg, lib)
        for f in files.list_folders(base):
            seasons = set()
            if lib["kind"] == "series":
                try:
                    seasons = {int(m.group(1)) for p in (base / f).iterdir() if p.is_dir()
                               for m in [re.match(r"(?i)^(?:season|series|staffel|saison|temporada)\s*0*(\d{1,3})$", p.name)] if m}
                except OSError:
                    pass
            out.append((lib, f, seasons))
    return out


def _have(shelf: list, item: dict) -> str:
    """'In Movies: Free Solo (2018)' when a folder in your library has this title (and, for a show, every
    season in the link). Only near-exact names count, so a remake or a spinoff stays ticked."""
    from . import naming
    title = item.get("title") or ""
    if not title or len(title) < 3:
        return ""
    for lib, folder, seasons in shelf:
        if naming.score(title, folder, item.get("year")) < naming.EXACT:
            continue
        if item.get("seasons"):
            if lib["kind"] != "series" or not set(item["seasons"]) <= seasons:
                continue
            return f"You have {'these seasons' if len(item['seasons']) > 1 else 'this season'} in {lib['name']}: {folder}."
        return f"You have it in {lib['name']}: {folder}."
    return ""


async def scan(ctx, text: str, hosts: list[str]) -> dict:
    """{'links': [...], 'captcha': [...], 'password': '...', 'more': n}: what a pasted post holds."""
    mega, caps = links_in(text, hosts)
    more = max(0, len(mega) - MAX_LINKS)
    mega = mega[:MAX_LINKS]
    labels = _labels(unescape(text), mega)
    queued = {r["url"] for r in ctx.db.query(
        "SELECT l.url FROM links l JOIN jobs j ON j.id = l.job_id WHERE j.status NOT IN ('done','canceled')")}
    # Links you've already downloaded (going back to the same thread for its new links): left unticked.
    done = {r["url"]: r for r in ctx.db.query(
        "SELECT l.url, j.title, j.updated_at FROM links l JOIN jobs j ON j.id = l.job_id "
        "WHERE j.status = 'done' AND l.status IN ('moved', 'skipped', 'ready', 'downloaded')")}
    shelf = await asyncio.to_thread(_shelf, ctx)
    gate = asyncio.Semaphore(6)

    async def one(url: str) -> dict:
        label = labels.get(url, "")
        item = {"url": url, "label": label, "name": "", "size": 0, "files": 0, "kind": "movie", "title": "", "year": None,
                "seasons": [], "resolution": _norm_res(label), "error": "", "queued": url in queued, "have": ""}
        if item["queued"]:
            item["error"] = "Already in the queue."
            return item
        if url in done:
            item["have"] = "Downloaded before" + (f" as {done[url]['title']}" if done[url]["title"] else "") + "."
            item["name"] = done[url]["title"] or ""
            return item
        try:
            async with gate:
                pv = await ctx.mega.preview(url)
        except MegaError as e:
            item["error"] = str(e)
            return item
        info = parse_name(pv.name)
        from_label = parse_name(label) if label else None
        item.update({"name": pv.name, "size": pv.size, "files": len(pv.files), "kind": info["kind"], "title": info["title"],
                     "year": info["year"], "seasons": info["seasons"] or (from_label["seasons"] if from_label else []),
                     "resolution": info["resolution"] or item["resolution"]})
        if not item["resolution"]:
            for f in pv.files:
                item["resolution"] = _norm_res(f["path"])
                if item["resolution"]:
                    break
        if item["seasons"]:
            item["kind"] = "series"
        if not item["title"] and item["kind"] == "series":
            # 'Season 1' on its own: the show is in the episode files, or in the post next to the link.
            from .jobs import show_from_files, show_from_hint
            item["title"] = show_from_files(pv.files) or show_from_hint(label)
        item["have"] = _have(shelf, item)
        return item

    items = list(await asyncio.gather(*(one(u) for u in mega)))
    choose(items)
    return {"links": items, "captcha": caps[:10], "password": find_password(text), "more": more}


async def add_picked(ctx, items: list[dict], password: str = "") -> list[dict]:
    """Adds the links picked from a post, the way the app's picker does: the seasons of one show become one
    job so they're filed together, and a password found in the post goes on each new job. Returns the jobs."""
    from . import jobs
    job_for: dict[str, int] = {}
    made: list[int] = []
    errors: list[dict] = []
    for it in items:
        key = re.sub(r"[^a-z0-9]+", "", (it.get("title") or "").lower()) if it.get("kind") == "series" else ""
        try:
            job = await jobs.add_link(ctx, it["url"], job_for.get(key) if key else None, hint=it.get("label") or "")
        except jobs.JobError as e:
            errors.append({"error": str(e), "url": it["url"]})
            continue
        if key and key not in job_for:
            job_for[key] = job["id"]
        if job["id"] not in made:
            made.append(job["id"])
            if password and not job.get("has_password"):
                ctx.db.run("UPDATE jobs SET archive_password=? WHERE id=?", (password, job["id"]))
    return [jobs.job_view(ctx.db, i) for i in made] + errors
