"""1.5.0: SABnzbd's completed folder is watched like the Inbox, and only finished downloads are taken."""
import errno
import os
import time

import pytest

from conftest import run
from linkarr import files, jobs, prefs
from linkarr.worker import Worker, sab_folders, sab_skip
from test_flow import drive, job
from test_v1 import H, client, sign_up  # noqa: F401  (client is a fixture)


def _sab(ctx, tmp_path, cats=""):
    root = tmp_path / "downloads" / "complete"
    root.mkdir(parents=True)
    prefs.set_many(ctx.db, {"sab_enabled": True, "sab_dir": str(root), "sab_categories": cats})
    return root


def _age(p, seconds=600):
    old = time.time() - seconds
    for f in [p, *files.walk_files(p)] if p.is_dir() else [p]:
        os.utime(f, (old, old))


async def _scans(w, n=4):
    for _ in range(n):
        await w.scan_inbox()


def test_finished_sab_download_becomes_a_draft_and_files(ctx, libs, tmp_path):
    root = _sab(ctx, tmp_path)
    item = root / "Free.Solo.2018.1080p.WEB"
    item.mkdir()
    (item / "free.solo.2018.1080p.mkv").write_bytes(b"x" * 300)
    _age(item)

    async def go():
        w = Worker(ctx)
        await _scans(w)
        row = ctx.db.one("SELECT id FROM jobs")
        j = job(ctx, row["id"])
        assert j["source"] == "sab" and j["status"] == "draft" and j["library"]["name"] == "Documentaries"
        a = jobs.open_alerts(ctx.db)[0]
        assert a["kind"] == "inbox" and a["title"] == "New from SABnzbd"
        jobs.start_job(ctx, j["id"])
        await drive(w)
        return j["id"]

    jid = run(go())
    assert job(ctx, jid)["status"] == "done"
    assert (ctx.cfg.media_dir / "Documentaries" / "Free Solo (2018)" / "Free Solo (2018).mkv").exists()
    assert not item.exists()


def test_unfinished_sab_items_are_left_alone(ctx, libs, tmp_path):
    root = _sab(ctx, tmp_path)
    for name in ("_UNPACK_Dune.2021.1080p", "_FAILED_Dune.2021.1080p"):
        (root / name).mkdir()
        (root / name / "dune.mkv").write_bytes(b"x" * 300)
        _age(root / name)
    busy = root / "Dune.2021.2160p"
    busy.mkdir()
    (busy / "__ADMIN__").mkdir()
    (busy / "dune.mkv").write_bytes(b"x" * 300)
    _age(busy)
    fresh = root / "Dune.Part.Two.2024.1080p"  # written to just now: SABnzbd may still be moving files in
    fresh.mkdir()
    (fresh / "dune2.mkv").write_bytes(b"x" * 300)
    (root / "Dune.2021.nzb").write_bytes(b"<nzb/>")

    run(_scans(Worker(ctx)))
    assert ctx.db.one("SELECT count(*) n FROM jobs")["n"] == 0
    assert fresh.exists() and busy.exists()


def test_growing_item_waits_until_it_stops(ctx, libs, tmp_path):
    root = _sab(ctx, tmp_path)
    item = root / "Free.Solo.2018.1080p"
    item.mkdir()
    f = item / "free.solo.2018.1080p.mkv"

    async def go():
        w = Worker(ctx)
        for i in range(4):
            f.write_bytes(b"x" * (100 * (i + 1)))
            _age(item)
            await w.scan_inbox()
        assert ctx.db.one("SELECT count(*) n FROM jobs")["n"] == 0
        await _scans(w, 3)
        assert ctx.db.one("SELECT count(*) n FROM jobs")["n"] == 1

    run(go())


def test_categories_scan_inside_their_folders(ctx, libs, tmp_path):
    root = _sab(ctx, tmp_path, cats="linkarr, /tv/")
    assert prefs.get(ctx.db, "sab_categories") == "linkarr, tv"
    folders, problem = sab_folders(ctx)
    assert not problem and folders == [root / "linkarr", root / "tv"]
    (root / "movies").mkdir()  # Radarr's category: not ours
    (root / "movies" / "Free.Solo.2018.mkv").write_bytes(b"x" * 300)
    (root / "linkarr").mkdir()
    (root / "linkarr" / "Free.Solo.2018.mkv").write_bytes(b"x" * 300)
    _age(root / "movies" / "Free.Solo.2018.mkv")
    _age(root / "linkarr" / "Free.Solo.2018.mkv")
    run(_scans(Worker(ctx)))
    assert ctx.db.one("SELECT count(*) n FROM jobs")["n"] == 1
    assert (root / "movies" / "Free.Solo.2018.mkv").exists()
    assert not (root / "linkarr" / "Free.Solo.2018.mkv").exists()


def test_inbox_and_sab_rows_dont_clean_each_other(ctx, libs, tmp_path):
    root = _sab(ctx, tmp_path)
    (root / "a.mkv").write_bytes(b"x")
    run(Worker(ctx).scan_inbox())
    assert ctx.db.one("SELECT count(*) n FROM inbox_seen WHERE name LIKE 'sab:%'")["n"] == 1
    prefs.set_many(ctx.db, {"sab_enabled": False})
    run(Worker(ctx).scan_inbox())  # the Inbox scan alone must not drop the SABnzbd row
    assert ctx.db.one("SELECT count(*) n FROM inbox_seen WHERE name LIKE 'sab:%'")["n"] == 1


def test_folder_setting_refuses_the_library_and_media_folder(ctx, libs, tmp_path):
    for bad in (str(ctx.cfg.media_dir), str(ctx.cfg.media_dir / "Movies"), str(tmp_path), "/"):
        prefs.set_many(ctx.db, {"sab_enabled": True, "sab_dir": bad})
        assert sab_folders(ctx)[1], bad
    prefs.set_many(ctx.db, {"sab_dir": str(tmp_path / "nope")})
    assert "isn't there" in sab_folders(ctx)[1]
    inc = tmp_path / "incomplete"
    inc.mkdir()
    prefs.set_many(ctx.db, {"sab_dir": str(inc)})
    assert "incomplete" in sab_folders(ctx)[1]
    ok = ctx.cfg.media_dir / "downloads" / "complete"  # inside /media but not a library: fine
    ok.mkdir(parents=True)
    prefs.set_many(ctx.db, {"sab_dir": str(ok)})
    assert sab_folders(ctx) == ([ok], "")
    with pytest.raises(ValueError):
        prefs.set_many(ctx.db, {"sab_dir": "downloads/complete"})
    with pytest.raises(ValueError):
        prefs.set_many(ctx.db, {"sab_categories": "../etc"})


def test_sab_skip_rules(tmp_path):
    for n in ("_UNPACK_x", "_FAILED_x", ".hidden", "x.nzb", "x.par2"):
        assert sab_skip(tmp_path / n), n
    assert not sab_skip(tmp_path / "Show.S01E01.mkv")


def test_move_tree_across_disks(tmp_path, monkeypatch):
    src = tmp_path / "src" / "Show.S01"
    (src / "sub").mkdir(parents=True)
    (src / "a.mkv").write_bytes(b"a" * 10)
    (src / "sub" / "b.srt").write_bytes(b"b")
    real = os.rename

    def no_cross(a, b):
        if str(a) == str(src):
            raise OSError(errno.EXDEV, "cross-device")
        return real(a, b)

    monkeypatch.setattr(files.os, "rename", no_cross)
    dst = tmp_path / "dst" / "Show.S01"
    files.move_tree(src, dst)
    assert (dst / "a.mkv").read_bytes() == b"a" * 10 and (dst / "sub" / "b.srt").exists()
    assert not src.exists()


def test_setup_check_lists_the_sab_folder(client, tmp_path):
    sign_up(client)
    client.put("/api/settings", json={"sab_enabled": True, "sab_dir": str(tmp_path / "missing")}, headers=H)
    items = {i["name"]: i for i in client.get("/api/check", headers=H).json()["items"]}
    assert items["SABnzbd folder"]["ok"] is False and "Map SABnzbd" in items["SABnzbd folder"]["fix"]
    r = client.put("/api/settings", json={"sab_dir": "relative/path"}, headers=H)
    assert r.status_code == 400


def test_no_permission_leaves_the_download_alone_and_says_why(ctx, libs, tmp_path, monkeypatch):
    root = _sab(ctx, tmp_path)
    item = root / "Free.Solo.2018.1080p"
    item.mkdir()
    (item / "free.solo.2018.1080p.mkv").write_bytes(b"x" * 300)
    _age(item)
    real = os.access
    monkeypatch.setattr(files.os, "access", lambda p, m: False if str(p) == str(item) else real(p, m))

    async def go():
        w = Worker(ctx)
        await _scans(w, 6)
        assert ctx.db.one("SELECT count(*) n FROM jobs")["n"] == 0
        alerts = [a for a in jobs.open_alerts(ctx.db) if a["kind"] == "error"]
        assert len(alerts) == 1 and "777" in alerts[0]["message"]
        assert (item / "free.solo.2018.1080p.mkv").exists()
        assert not files.walk_files(jobs.work_dir(ctx))
        monkeypatch.setattr(files.os, "access", real)  # permissions fixed: picked up without doing anything
        await _scans(w, 2)
        assert ctx.db.one("SELECT count(*) n FROM jobs")["n"] == 1

    run(go())


def test_copy_that_cant_delete_the_original_keeps_no_second_copy(tmp_path, monkeypatch):
    src = tmp_path / "a" / "x.mkv"
    src.parent.mkdir()
    src.write_bytes(b"x" * 10)
    monkeypatch.setattr(files.os, "rename", lambda a, b: (_ for _ in ()).throw(OSError(errno.EXDEV, "x")))
    monkeypatch.setattr(type(src), "unlink", lambda self, missing_ok=False: (_ for _ in ()).throw(PermissionError(13, "denied"))
                        if self == src else os.remove(self))
    with pytest.raises(PermissionError):
        files.move_file(src, tmp_path / "b" / "x.mkv")
    assert src.exists() and not list((tmp_path / "b").iterdir())
