"""1.4.0: the files in a link with the names they'll get, the next episode's number for Coming up, and
whether a monitored link already brings a tracked show."""
import json
import time

from conftest import MOVIE_URL, SHOW_S1, run
from linkarr import jobs, prefs, tracker
from test_v1 import H, client, sign_up  # noqa: F401  (client is a fixture)


def test_next_ep_reads_tmdb_numbers():
    assert tracker.next_ep({"next_season": 3, "next_episode": 7}) == "S03E07"
    assert tracker.next_ep({"next_season": 12, "next_episode": 104}) == "S12E104"
    assert tracker.next_ep({"next_season": None, "next_episode": 2}) == ""
    assert tracker.next_ep({}) == ""


def test_movie_preview_names_the_file_after_the_title(ctx, libs, mega):
    mega.add(MOVIE_URL, "xq7_final_upl", [("xq7_final_upl/movie.mkv", 2000), ("xq7_final_upl/notes.nfo", 1),
                                         ("xq7_final_upl/extras.rar", 50)])
    prefs.set_many(ctx.db, {"clean_junk": True})
    j = run(jobs.add_link(ctx, MOVIE_URL, hint="Dune Part Two 2024"))
    r = jobs.file_preview(ctx, j["id"])
    by = {f["path"]: f for f in r["files"]}
    assert r["target"].startswith("Movies/")
    assert by["xq7_final_upl/movie.mkv"]["to"].startswith(r["target"] + "/")
    assert by["xq7_final_upl/movie.mkv"]["to"].endswith(".mkv")
    assert by["xq7_final_upl/notes.nfo"]["why"] == "Deleted as junk"
    assert "Unpacked" in by["xq7_final_upl/extras.rar"]["why"]


def test_series_preview_uses_season_folders_and_unticked_files_say_so(ctx, libs, mega):
    mega.add(SHOW_S1, "Severance S01", [("Severance S01/Severance.S01E01.mkv", 100), ("Severance S01/Severance.S01E02.mkv", 100)])
    j = run(jobs.add_link(ctx, SHOW_S1))
    link = j["links"][0]
    fl = json.loads(ctx.db.one("SELECT files FROM links WHERE id=?", (link["id"],))["files"])
    fl[1]["selected"] = False
    ctx.db.run("UPDATE links SET files=? WHERE id=?", (json.dumps(fl), link["id"]))
    r = jobs.file_preview(ctx, j["id"])
    assert r["files"][0]["to"].endswith("Season 1/Severance - S01E01.mkv")
    assert r["files"][1]["why"] == "Not ticked, so not downloaded" and r["files"][1]["to"] == ""


def test_files_endpoint_and_shows_say_monitored(client):
    sign_up(client)
    db = client.app.state.ctx.db
    lib = client.post("/api/libraries", json={"name": "TV", "kind": "series", "path": "TV"}, headers=H)
    lib_id = lib.json()["id"] if lib.status_code == 200 else 1
    db.run("INSERT INTO shows (tmdb_id, name, folder, library_id, poster) VALUES (201,'Severance','Severance (2022)',?,'')", (lib_id,))
    db.run("INSERT INTO shows (tmdb_id, name, folder, library_id, poster) VALUES (202,'Slow Horses','Slow Horses (2022)',?,'')", (lib_id,))
    db.run("INSERT INTO shows (tmdb_id, name, folder, library_id, poster) VALUES (203,'Eric','Eric',?,'')", (lib_id,))
    db.run("UPDATE shows SET next_ep='S02E05' WHERE tmdb_id=201")
    t = int(time.time())
    db.run("INSERT INTO watches (url, title, tmdb_id, library_id, folder, created_at) VALUES ('u1','Severance',201,?,'Severance (2022)',?)", (lib_id, t))
    # No TMDB id on this one: it's found by its folder.
    db.run("INSERT INTO watches (url, title, library_id, folder, status, created_at) VALUES ('u2','Slow Horses',?,'Slow Horses (2022)','stopped',?)", (lib_id, t))
    rows = {s["tmdb_id"]: s for s in client.get("/api/shows", headers=H).json()}
    assert rows[201]["monitored"] == "active" and rows[201]["next_ep"] == "S02E05"
    assert rows[202]["monitored"] == "stopped"
    assert rows[203]["monitored"] == ""
    assert client.get("/api/jobs/9999/files", headers=H).status_code == 404


# ---- 1.4.1: a show picked for one folder must not claim another ----------------------------------

def _row(db, tid):
    r = db.one("SELECT folder, watching FROM shows WHERE tmdb_id=?", (tid,))
    return (r["folder"], r["watching"]) if r else None


def test_picking_a_show_for_a_folder_releases_a_wrong_claim(client):
    sign_up(client)
    db = client.app.state.ctx.db
    db.run("INSERT INTO shows (tmdb_id, name, folder, library_id, watching) VALUES (900, 'Family Matters', 'Gomorra', 2, 1)")
    r = client.post("/api/shows/901/watch", json={"watching": True, "name": "Gomorrah", "folder": "Gomorra", "library_id": 2}, headers=H)
    assert r.status_code == 200
    assert _row(db, 901) == ("Gomorra", 1)
    assert _row(db, 900) == ("", 0)


def test_stop_lets_go_of_the_folder(client):
    sign_up(client)
    db = client.app.state.ctx.db
    db.run("INSERT INTO shows (tmdb_id, name, folder, library_id, watching) VALUES (900, 'Family Matters', 'Gomorra', 2, 1)")
    client.post("/api/shows/900/watch", json={"watching": False}, headers=H)
    assert _row(db, 900) == ("", 0)
    client.post("/api/shows/900/watch", json={"watching": True, "name": "Family Matters", "folder": "Family Matters (2024)", "library_id": 2}, headers=H)
    assert _row(db, 900) == ("Family Matters (2024)", 1)


def test_tracker_folder_ignored_when_plex_says_its_another_show(ctx, libs):
    from linkarr.jobs import _existing_folder
    lib = libs["TV Shows"]
    (ctx.cfg.media_dir / "TV Shows" / "Gomorra").mkdir()
    ctx.db.run("INSERT INTO shows (tmdb_id, name, folder, library_id, watching) VALUES (900, 'Family Matters', 'Gomorra', ?, 1)", (lib["id"],))
    assert _existing_folder(ctx, lib, "Family Matters", 2024, 900) == "Gomorra"
    ctx.db.set_setting("plex_index", {str(lib["id"]): {"Gomorra": {"tmdb": 901, "title": "Gomorrah"}}})
    assert _existing_folder(ctx, lib, "Family Matters", 2024, 900) == ""
