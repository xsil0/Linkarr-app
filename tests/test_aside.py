"""1.3.0: Keep aside. A link downloads as-is to _Linkarr Hold and stays there until you move it."""
import json

import httpx

from conftest import MOVIE_URL, SHOW_S1, Sent, run
from linkarr import files, jobs, prefs
from linkarr.telegram import Telegram
from linkarr.worker import Worker
from test_flow import drive, job


def test_aside_library_is_made_once_and_never_picked(ctx, libs):
    jobs.ensure_aside(ctx.db)
    jobs.ensure_aside(ctx.db)
    aside = [x for x in jobs.libraries(ctx.db) if x["aside"]]
    assert len(aside) == 1 and aside[0]["path"] == "_Linkarr Hold" and aside[0]["name"] == "Keep aside"
    assert aside[0]["position"] > max(x["position"] for x in libs.values())  # last in the list
    assert jobs.pick_library(ctx.db, "movie", False)["name"] == "Movies"
    assert jobs.pick_library(ctx.db, "movie", True)["name"] == "Documentaries"


def test_no_aside_library_before_you_have_a_real_one(ctx):
    jobs.ensure_aside(ctx.db)
    assert jobs.libraries(ctx.db) == []


def test_aside_folder_link_lands_as_is(ctx, libs, mega):
    mega.add(SHOW_S1, "Severance Specials", [("Severance Specials/Behind the Scenes.mkv", 300),
                                            ("Severance Specials/Extras/Table read.mp4", 200),
                                            ("Severance Specials/notes.txt", 10)])

    async def go():
        j = await jobs.add_link(ctx, SHOW_S1, kind_hint="aside")
        assert j["library"]["aside"] and j["folder_name"] == "Severance Specials"
        assert j["tmdb_id"] is None and jobs.open_question(j) == ""
        jobs.start_job(ctx, j["id"])
        await drive(Worker(ctx))
        return j["id"]

    jid = run(go())
    assert job(ctx, jid)["status"] == "done"
    base = ctx.cfg.media_dir / "_Linkarr Hold" / "Severance Specials"
    assert (base / "Behind the Scenes.mkv").exists()           # not renamed
    assert (base / "Extras" / "Table read.mp4").exists()       # its own folders kept
    assert not (ctx.cfg.media_dir / "TV Shows" / "Severance Specials").exists()
    assert ctx.db.one("SELECT count(*) AS n FROM shows")["n"] == 0  # not tracked as a show


def test_aside_file_link_keeps_its_name(ctx, libs, mega):
    mega.add(MOVIE_URL, "Dune.Part.Two.2024.2160p.mkv", [("Dune.Part.Two.2024.2160p.mkv", 2000)], kind="file")

    async def go():
        j = await jobs.add_link(ctx, MOVIE_URL, kind_hint="aside")
        assert j["folder_name"] == "Dune.Part.Two.2024.2160p"
        jobs.start_job(ctx, j["id"])
        await drive(Worker(ctx))

    run(go())
    assert (ctx.cfg.media_dir / "_Linkarr Hold" / "Dune.Part.Two.2024.2160p" / "Dune.Part.Two.2024.2160p.mkv").exists()


def test_switching_a_draft_to_keep_aside_drops_matching(ctx, libs, mega):
    mega.add(MOVIE_URL, "Dune.Part.Two.2024.2160p.mkv", [("Dune.Part.Two.2024.2160p.mkv", 2000)], kind="file")
    have = ctx.cfg.media_dir / "Movies" / "Dune - Part Two (2024)"
    have.mkdir(parents=True)
    (have / "Dune - Part Two (2024).mkv").write_bytes(b"x" * 10)

    async def go():
        j = await jobs.add_link(ctx, MOVIE_URL)
        assert j["conflict"] == "exists"
        aside = jobs.aside_library(ctx.db)
        j = await jobs.update_job(ctx, j["id"], {"library_id": aside["id"]})
        assert j["conflict"] == "" and j["match_state"] == "none" and jobs.open_question(j) == ""
        assert j["folder_name"] == "Dune.Part.Two.2024.2160p"
        jobs.start_job(ctx, j["id"])
        await drive(Worker(ctx))

    run(go())
    assert (have / "Dune - Part Two (2024).mkv").read_bytes() == b"x" * 10  # what you had is untouched
    assert (ctx.cfg.media_dir / "_Linkarr Hold" / "Dune.Part.Two.2024.2160p" / "Dune.Part.Two.2024.2160p.mkv").exists()


def test_move_to_takes_it_out_of_keep_aside(ctx, libs, mega):
    mega.add(SHOW_S1, "Severance Specials", [("Severance Specials/Behind the Scenes.mkv", 300)])

    async def go():
        j = await jobs.add_link(ctx, SHOW_S1, kind_hint="aside")
        jobs.start_job(ctx, j["id"])
        await drive(Worker(ctx))
        return j["id"]

    jid = run(go())
    hid = ctx.db.one("SELECT id FROM history WHERE job_id=?", (jid,))["id"]
    res = jobs.refile(ctx, hid, libs["TV Shows"]["id"], "Severance (2022)")
    assert res["moved"] == 1
    assert (ctx.cfg.media_dir / "TV Shows" / "Severance (2022)" / "Behind the Scenes.mkv").exists()
    assert not (ctx.cfg.media_dir / "_Linkarr Hold" / "Severance Specials").exists()
    j = job(ctx, jid)
    assert j["kind"] == "series" and j["library"]["name"] == "TV Shows"
    moves = json.loads(ctx.db.one("SELECT moves FROM history WHERE id=?", (hid,))["moves"])
    assert moves[0]["to"].endswith("Severance (2022)/Behind the Scenes.mkv")


def test_aside_is_left_out_of_owned_and_library_search(ctx, libs):
    jobs.ensure_aside(ctx.db)
    (ctx.cfg.media_dir / "_Linkarr Hold" / "Dune (2021)").mkdir(parents=True)
    hits = run(jobs.search_library(ctx, "Dune"))
    assert not any("_Linkarr Hold" in json.dumps(h) for h in hits)


def test_plan_asis_keeps_each_links_folder_when_there_are_several(tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    (a / "Pack 1").mkdir(parents=True)
    (b / "Pack 2").mkdir(parents=True)
    fa, fb = a / "Pack 1" / "x.mkv", b / "Pack 2" / "x.mkv"
    plan = files.plan_asis([(fa, a), (fb, b)], tmp_path / "out")
    assert [str(d.relative_to(tmp_path / "out")) for _s, d in plan] == ["Pack 1/x.mkv", "Pack 2/x.mkv"]


def test_telegram_aside_command(ctx, libs, mega):
    sent = Sent()
    ctx.vault.set("telegram_token", "123456:" + "T" * 35)
    prefs.set_many(ctx.db, {"telegram_chats": ["42"]})
    tg = Telegram(ctx, httpx.AsyncClient(transport=httpx.MockTransport(sent.handler)))
    mega.add(MOVIE_URL, "Dune.Part.Two.2024.2160p.mkv", [("Dune.Part.Two.2024.2160p.mkv", 2000)], kind="file")

    async def go():
        await tg.on_message({"chat": {"id": 42}, "text": "/aside"})
        assert "_Linkarr Hold" in sent.calls[-1][1]["text"]
        await tg.on_message({"chat": {"id": 42}, "text": "keep aside " + MOVIE_URL})
        msg = sent.calls[-1][1]
        assert "Not renamed or added to Plex." in msg["text"] and "_Linkarr Hold/Dune.Part.Two.2024.2160p" in msg["text"]
        labels = [b["text"] for row in msg["reply_markup"]["inline_keyboard"] for b in row]
        assert "✓ Keep aside" in labels

    run(go())
    assert job(ctx, ctx.db.one("SELECT id FROM jobs")["id"])["library"]["aside"]


def test_telegram_card_offers_keep_aside(ctx, libs, mega):
    sent = Sent()
    ctx.vault.set("telegram_token", "123456:" + "T" * 35)
    prefs.set_many(ctx.db, {"telegram_chats": ["42"]})
    tg = Telegram(ctx, httpx.AsyncClient(transport=httpx.MockTransport(sent.handler)))
    mega.add(MOVIE_URL, "Dune.Part.Two.2024.2160p.mkv", [("Dune.Part.Two.2024.2160p.mkv", 2000)], kind="file")

    async def go():
        await tg.on_message({"chat": {"id": 42}, "text": MOVIE_URL})
        labels = [b["text"] for row in sent.calls[-1][1]["reply_markup"]["inline_keyboard"] for b in row]
        assert "📦 Keep aside" in labels

    run(go())
