"""Offline checks of the dashboard export on small synthetic SQLite databases."""

import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

from data_monitoring import __version__
from data_monitoring.cli import main
from data_monitoring.export import dashboard
from data_monitoring.export.dashboard import ExportError, export_dashboard
from data_monitoring.storage.snapshots import CREATE_SNAPSHOTS

MON_0800 = "2026-11-09T08:00:00+00:00"  # Monday 09:00 local (CET)
MON_0805 = "2026-11-09T08:05:00+00:00"
MON_0900 = "2026-11-09T09:00:00+00:00"  # Monday 10:00 local


def make_db(path: Path, rows: list[tuple]) -> Path:
    with closing(sqlite3.connect(path)) as connection, connection:
        connection.execute(CREATE_SNAPSHOTS)
        connection.executemany("INSERT INTO station_snapshots VALUES (?, ?, ?, ?, ?, ?)", rows)
    return path


def base_rows() -> list[tuple]:
    return [
        (MON_0800, 1, "Alpha", 0, 5, 0),
        (MON_0805, 1, "Alpha", 4, 1, 0),
        (MON_0900, 1, "Alpha", 2, None, 1),
        (MON_0800, 2, "Beta", 3, 2, 0),
        (MON_0805, 2, "Beta", 3, 2, 0),
        (MON_0900, 2, "Beta Novi", 0, None, 0),
        (MON_0800, 3, "Gamma", 0, 0, 1),
        (MON_0805, 3, "Gamma", 0, 0, 1),
        (MON_0900, 3, "Gamma", 5, 0, 1),
    ]


def run(tmp_path, rows, geo=None, **options):
    database = make_db(tmp_path / "db.sqlite3", rows)
    geo_path = tmp_path / "geo.json"
    geo_path.write_text(json.dumps(geo or {}), encoding="utf-8")
    out = tmp_path / "out"
    meta = export_dashboard(database, geo_path, out, **options).meta
    return meta, out


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def stations_by_id(out: Path) -> dict:
    return {s["id"]: s for s in load(out / "stations.json")["stations"]}


def slot(detail: dict, dow: int, hour: int) -> dict:
    return detail["profile"][dow * 24 + hour]


def test_happy_path_numbers(tmp_path):
    geo = {"1": {"lat": 45.8, "lng": 15.9}}
    meta, out = run(tmp_path, base_rows(), geo)
    assert meta == {
        "version": __version__,
        "timezone": "Europe/Zagreb",
        "from": MON_0800,
        "to": MON_0900,
        "snapshots": 3,
        "stations": 3,
    }
    assert load(out / "meta.json") == meta
    alpha = stations_by_id(out)[1]
    assert alpha["name"] == "Alpha"
    assert (alpha["lat"], alpha["lng"]) == (45.8, 15.9)
    assert alpha["latest"] == {
        "capturedAt": MON_0900,
        "bikes": 2,
        "racks": None,
        "maintenance": True,
    }
    # maintenance row excluded: 2 samples (0 and 4 bikes), 1 empty
    assert (alpha["samples"], alpha["emptyRate"], alpha["avgBikes"]) == (2, 0.5, 2.0)
    assert alpha["maintenanceShare"] == 0.3333


def test_station_without_geo_has_null_coordinates(tmp_path):
    _, out = run(tmp_path, base_rows(), {"1": {"lat": 45.8, "lng": 15.9}})
    beta = stations_by_id(out)[2]
    assert (beta["lat"], beta["lng"]) == (None, None)


def test_renamed_station_uses_latest_name_and_zero_bikes_are_counted(tmp_path):
    _, out = run(tmp_path, base_rows())
    beta = stations_by_id(out)[2]
    assert beta["name"] == "Beta Novi"
    assert load(out / "stations" / "2.json")["name"] == "Beta Novi"
    assert (beta["samples"], beta["emptyRate"], beta["avgBikes"]) == (3, 0.3333, 2.0)
    assert beta["latest"]["racks"] is None  # NULL free_racks survives


def test_station_with_only_maintenance_rows(tmp_path):
    _, out = run(tmp_path, base_rows())
    gamma = stations_by_id(out)[3]
    assert (gamma["samples"], gamma["emptyRate"], gamma["avgBikes"]) == (0, None, None)
    assert gamma["maintenanceShare"] == 1.0
    detail = load(out / "stations" / "3.json")
    assert detail["history"] == []
    assert all(entry["n"] == 0 and entry["emptyRate"] is None for entry in detail["profile"])


def test_profile_is_complete_sorted_and_correct(tmp_path):
    _, out = run(tmp_path, base_rows())
    profile = load(out / "stations" / "1.json")["profile"]
    assert len(profile) == 168
    assert [(e["dow"], e["hour"]) for e in profile] == [(d, h) for d in range(7) for h in range(24)]
    assert slot(load(out / "stations" / "1.json"), 0, 9) == {
        "dow": 0,
        "hour": 9,
        "avgBikes": 2.0,
        "emptyRate": 0.5,
        "n": 2,
    }
    assert slot(load(out / "stations" / "1.json"), 0, 10)["n"] == 0  # only maintenance there
    assert slot(load(out / "stations" / "1.json"), 3, 3)["avgBikes"] is None


def test_gaps_are_not_counted_as_samples(tmp_path):
    rows = [
        ("2026-11-09T08:00:00+00:00", 1, "A", 0, 1, 0),
        ("2026-11-12T08:00:00+00:00", 1, "A", 2, 1, 0),
    ]
    meta, out = run(tmp_path, rows)
    assert meta["snapshots"] == 2
    assert stations_by_id(out)[1]["samples"] == 2


@pytest.mark.parametrize(
    ("utc", "dow", "hour", "bucket"),
    [
        ("2026-10-25T00:00:00+00:00", 6, 2, "2026-10-25T02:00:00+02:00"),  # before fall-back
        ("2026-10-25T01:00:00+00:00", 6, 2, "2026-10-25T02:00:00+01:00"),  # repeated hour 2
        ("2026-03-29T00:59:00+00:00", 6, 1, "2026-03-29T01:00:00+01:00"),  # before spring forward
        ("2026-03-29T01:00:00+00:00", 6, 3, "2026-03-29T03:00:00+02:00"),  # hour 2 is skipped
        (
            "2026-11-09T23:30:00+00:00",
            1,
            0,
            "2026-11-10T00:00:00+01:00",
        ),  # UTC Monday, local Tuesday
        ("2026-07-12T22:30:00+00:00", 0, 0, "2026-07-13T00:00:00+02:00"),  # summer time
    ],
)
def test_local_time_conversion(tmp_path, utc, dow, hour, bucket):
    _, out = run(tmp_path, [(utc, 1, "A", 0, 1, 0)])
    detail = load(out / "stations" / "1.json")
    assert slot(detail, dow, hour)["n"] == 1
    assert [entry["t"] for entry in detail["history"]] == [bucket]


def test_fall_back_hours_stay_separate_in_history(tmp_path):
    rows = [
        ("2026-10-25T00:00:00+00:00", 1, "A", 4, 1, 0),
        ("2026-10-25T01:00:00+00:00", 1, "A", 0, 1, 0),
    ]
    _, out = run(tmp_path, rows)
    history = load(out / "stations" / "1.json")["history"]
    assert [(e["t"], e["bikes"], e["empty"]) for e in history] == [
        ("2026-10-25T02:00:00+02:00", 4.0, 0.0),
        ("2026-10-25T02:00:00+01:00", 0.0, 1.0),
    ]


def test_history_window_cutoff_and_hour_buckets(tmp_path):
    rows = [
        ("2026-11-01T12:00:00+00:00", 1, "A", 9, 1, 0),  # outside the window
        ("2026-11-02T09:00:00+00:00", 1, "A", 6, 1, 0),  # exactly at the cutoff
        (MON_0800, 1, "A", 0, 1, 0),
        (MON_0805, 1, "A", 4, 1, 0),
        (MON_0900, 1, "A", 1, 1, 1),
    ]  # maintenance, not in history
    _, out = run(tmp_path, rows, history_days=7)
    history = load(out / "stations" / "1.json")["history"]
    assert history == [
        {"t": "2026-11-02T10:00:00+01:00", "bikes": 6.0, "empty": 0.0, "n": 1},
        {"t": "2026-11-09T09:00:00+01:00", "bikes": 2.0, "empty": 0.5, "n": 2},
    ]
    assert stations_by_id(out)[1]["samples"] == 4  # statistics use all data, not the window


def test_croatian_characters_are_not_escaped(tmp_path):
    name = "ŠPANSKO ĐAKOVAČKA ČAČAK ĆŽ"
    _, out = run(tmp_path, [(MON_0800, 1, name, 0, 1, 0)])
    for path in (out / "stations.json", out / "stations" / "1.json"):
        raw = path.read_text(encoding="utf-8")
        assert name in raw and "\\u" not in raw
    assert stations_by_id(out)[1]["name"] == name


def digests(root: Path) -> dict[str, str]:
    return {
        str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in sorted(root.rglob("*"))
        if p.is_file()
    }


def test_double_run_is_byte_identical_and_source_is_untouched(tmp_path):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    before = hashlib.sha256(database.read_bytes()).hexdigest()
    geo = tmp_path / "geo.json"
    geo.write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    export_dashboard(database, geo, out)
    first = digests(out)
    export_dashboard(database, geo, out)
    assert digests(out) == first
    assert len(first) == 6  # meta, city, stations and one file per station
    assert hashlib.sha256(database.read_bytes()).hexdigest() == before


def test_failed_run_keeps_previous_output(tmp_path, monkeypatch):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    export_dashboard(database, geo, out)
    before = digests(out)
    original = dashboard._dump

    def failing(path, data):
        if path.parent.name == "stations":
            raise OSError("disk full")
        original(path, data)

    monkeypatch.setattr(dashboard, "_dump", failing)
    with pytest.raises(OSError):
        export_dashboard(database, geo, out)
    assert digests(out) == before
    assert [p.name for p in out.iterdir() if p.name.startswith(".")] == []


def test_stale_station_files_are_replaced(tmp_path):
    _, out = run(tmp_path, base_rows())
    (out / "stations" / "999.json").write_text("{}", encoding="utf-8")
    export_dashboard(tmp_path / "db.sqlite3", tmp_path / "geo.json", out)
    assert not (out / "stations" / "999.json").exists()


def test_empty_database_is_rejected(tmp_path):
    with pytest.raises(ExportError, match="empty"):
        run(tmp_path, [])
    assert not (tmp_path / "out").exists()


def test_missing_table_is_rejected(tmp_path):
    database = tmp_path / "db.sqlite3"
    with closing(sqlite3.connect(database)) as connection, connection:
        connection.execute("CREATE TABLE other (x INTEGER)")
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ExportError, match="station_snapshots is missing"):
        export_dashboard(database, tmp_path / "geo.json", tmp_path / "out")


def test_missing_database_file_is_rejected(tmp_path):
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ExportError, match="Cannot open"):
        export_dashboard(tmp_path / "none.sqlite3", tmp_path / "geo.json", tmp_path / "out")
    assert not (tmp_path / "none.sqlite3").exists()  # read-only open never creates a file


def test_missing_column_is_rejected(tmp_path):
    database = tmp_path / "db.sqlite3"
    with closing(sqlite3.connect(database)) as connection, connection:
        connection.execute("CREATE TABLE station_snapshots (captured_at_utc TEXT, station_id INT)")
        connection.execute("INSERT INTO station_snapshots VALUES ('x', 1)")
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ExportError, match="lacks columns: available_bikes"):
        export_dashboard(database, tmp_path / "geo.json", tmp_path / "out")


@pytest.mark.parametrize(
    "row",
    [
        (MON_0800, 1, "A", "many", 1, 0),  # text instead of integer
        (MON_0800, 1, "A", -1, 1, 0),  # negative bikes
        (MON_0800, 1, "A", 1, 1, 2),  # maintenance outside 0/1
        (MON_0800, 1, None, 1, 1, 0),  # NULL name
        ("not a date", 1, "A", 1, 1, 0),  # unparsable timestamp
        ("2026-11-09T08:00:00", 1, "A", 1, 1, 0),  # naive timestamp
    ],
)
def test_wrong_values_are_rejected(tmp_path, row):
    database = tmp_path / "db.sqlite3"
    with closing(sqlite3.connect(database)) as connection, connection:
        connection.execute(
            "CREATE TABLE station_snapshots (captured_at_utc, station_id, name, "
            "available_bikes, free_racks, maintenance)"
        )
        connection.execute("INSERT INTO station_snapshots VALUES (?, ?, ?, ?, ?, ?)", row)
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ExportError):
        export_dashboard(database, tmp_path / "geo.json", tmp_path / "out")
    assert not (tmp_path / "out").exists()


def test_invalid_options_are_rejected(tmp_path):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text("{}", encoding="utf-8")
    with pytest.raises(ExportError, match="timezone"):
        export_dashboard(database, geo, tmp_path / "out", timezone="Mars/Olympus")
    with pytest.raises(ExportError, match="geo file"):
        export_dashboard(database, tmp_path / "missing.json", tmp_path / "out")
    geo.write_text("[1]", encoding="utf-8")
    with pytest.raises(ExportError, match="object"):
        export_dashboard(database, geo, tmp_path / "out")


def test_cli_exports_and_reports_failures(tmp_path, capsys):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    args = ["export-dashboard", "--database", str(database), "--geo", str(geo), "--out", str(out)]
    assert main(args) == 0
    assert "Exported 3 stations" in capsys.readouterr().out
    assert (out / "meta.json").exists()

    empty = make_db(tmp_path / "empty.sqlite3", [])
    bad_out = tmp_path / "bad-out"
    code = main(
        ["export-dashboard", "--database", str(empty), "--geo", str(geo), "--out", str(bad_out)]
    )
    captured = capsys.readouterr()
    assert code == 1
    assert captured.err.startswith("Export failed:") and captured.err.count("\n") == 1
    assert not bad_out.exists()


@pytest.mark.parametrize("days", [0, -1, 10**9, 3651])
def test_history_days_out_of_range_is_rejected(tmp_path, days):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ExportError, match="history_days"):
        export_dashboard(database, tmp_path / "geo.json", tmp_path / "out", history_days=days)
    assert not (tmp_path / "out").exists()


def test_history_days_upper_bound_is_accepted(tmp_path):
    meta, _ = run(tmp_path, base_rows(), history_days=3650)
    assert meta["snapshots"] == 3


def test_cli_rejects_huge_history_days_cleanly(tmp_path, capsys):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    code = main(
        [
            "export-dashboard",
            "--database",
            str(database),
            "--geo",
            str(tmp_path / "geo.json"),
            "--out",
            str(tmp_path / "out"),
            "--history-days",
            str(10**9),
        ]
    )
    assert code == 1
    assert "history_days" in capsys.readouterr().err


def test_dump_refuses_nan(tmp_path):
    with pytest.raises(ValueError):
        dashboard._dump(tmp_path / "x.json", {"v": float("nan")})
    with pytest.raises(ValueError):
        dashboard._dump(tmp_path / "x.json", {"v": float("inf")})


@pytest.mark.parametrize(
    "entry",
    [
        "text",
        None,
        [1, 2],
        {"lat": 1.0},
        {"lat": "45", "lng": 15.0},
        {"lat": True, "lng": 15.0},
        {"lat": float("nan"), "lng": 15.0},
        {"lat": 45.0, "lng": float("inf")},
        {"lat": 90.1, "lng": 15.0},
        {"lat": 45.0, "lng": -180.5},
    ],
)
def test_malformed_geo_entry_is_skipped(tmp_path, entry):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text(json.dumps({"1": entry, "2": {"lat": 45.0, "lng": 16}}), encoding="utf-8")
    result = export_dashboard(database, geo, tmp_path / "out")
    stations = stations_by_id(tmp_path / "out")
    assert result.skipped_geo == 1
    assert (stations[1]["lat"], stations[1]["lng"]) == (None, None)
    assert (stations[2]["lat"], stations[2]["lng"]) == (45.0, 16.0)


def test_geo_with_invalid_json_is_an_error(tmp_path):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text("{not json", encoding="utf-8")
    with pytest.raises(ExportError, match="geo file"):
        export_dashboard(database, geo, tmp_path / "out")


def test_cli_reports_skipped_geo_entries(tmp_path, capsys):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text(json.dumps({"1": "bad", "2": {"lat": 999, "lng": 0}}), encoding="utf-8")
    code = main(
        [
            "export-dashboard",
            "--database",
            str(database),
            "--geo",
            str(geo),
            "--out",
            str(tmp_path / "out"),
        ]
    )
    assert code == 0
    assert "skipped 2 invalid geo entries" in capsys.readouterr().err


def test_foreign_directory_is_never_overwritten(tmp_path):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    (out / "stations").mkdir(parents=True)
    (out / "stations" / "precious.txt").write_text("keep", encoding="utf-8")
    with pytest.raises(ExportError, match="not a BajsUI export"):
        export_dashboard(database, tmp_path / "geo.json", out)
    assert (out / "stations" / "precious.txt").read_text(encoding="utf-8") == "keep"
    (out / "meta.json").write_text('{"version": "1"}', encoding="utf-8")  # wrong keys
    with pytest.raises(ExportError, match="not a BajsUI export"):
        export_dashboard(database, tmp_path / "geo.json", out)
    assert (out / "stations" / "precious.txt").exists()


def test_output_path_that_is_a_file_is_rejected(tmp_path):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    target = tmp_path / "out"
    target.write_text("x", encoding="utf-8")
    with pytest.raises(ExportError, match="not a directory"):
        export_dashboard(database, tmp_path / "geo.json", target)


def test_empty_existing_directory_and_stale_temp_dirs_are_accepted(tmp_path):
    database = make_db(tmp_path / "db.sqlite3", base_rows())
    (tmp_path / "geo.json").write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    (out / ".export-crashed").mkdir(parents=True)
    (out / ".export-crashed" / "junk.json").write_text("{}", encoding="utf-8")
    export_dashboard(database, tmp_path / "geo.json", out)
    assert not (out / ".export-crashed").exists()
    (out / ".export-again").mkdir()
    export_dashboard(database, tmp_path / "geo.json", out)  # now a real previous export
    assert [p.name for p in out.iterdir() if p.name.startswith(".")] == []


def test_failed_swap_restores_previous_output(tmp_path, monkeypatch):
    database = make_db(tmp_path / "old.sqlite3", base_rows())
    geo = tmp_path / "geo.json"
    geo.write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    export_dashboard(database, geo, out)
    before = digests(out)
    newer = make_db(tmp_path / "new.sqlite3", [(MON_0800, 7, "Other", 1, 1, 0)])
    original = Path.replace

    def failing(self, target):
        if self.name == "stations.json" and self.parent.name.startswith(".export-"):
            raise OSError("swap failed")
        return original(self, target)

    monkeypatch.setattr(Path, "replace", failing)
    with pytest.raises(OSError):
        export_dashboard(newer, geo, out)
    monkeypatch.undo()
    assert digests(out) == before
    assert [p.name for p in out.iterdir() if p.name.startswith(".")] == []


def test_default_history_covers_whole_period(tmp_path):
    rows = [
        ("2026-06-01T10:30:00+00:00", 1, "A", 3, 1, 0),  # months before the rest, summer time
        ("2026-10-25T00:00:00+00:00", 1, "A", 0, 1, 0),
        ("2026-10-25T01:00:00+00:00", 1, "A", 2, 1, 0),
        ("2026-12-08T15:07:00+00:00", 1, "A", 5, 1, 0),
    ]
    meta, out = run(tmp_path, rows)
    history = load(out / "stations" / "1.json")["history"]
    assert [e["t"] for e in history] == [
        "2026-06-01T12:00:00+02:00",
        "2026-10-25T02:00:00+02:00",
        "2026-10-25T02:00:00+01:00",
        "2026-12-08T16:00:00+01:00",
    ]
    assert meta["from"] == rows[0][0] and meta["to"] == rows[-1][0]
    assert history[0] == {"t": "2026-06-01T12:00:00+02:00", "bikes": 3.0, "empty": 0.0, "n": 1}
    (tmp_path / "x").mkdir()
    _, limited = run(tmp_path / "x", rows, history_days=30)
    assert [e["t"] for e in load(limited / "stations" / "1.json")["history"]] == [
        "2026-12-08T16:00:00+01:00"
    ]


def test_city_profile_is_sample_weighted_and_excludes_maintenance(tmp_path):
    _, out = run(tmp_path, base_rows())
    city = load(out / "city.json")
    assert city["stations"] == 3 and len(city["profile"]) == 168
    assert [(e["dow"], e["hour"]) for e in city["profile"]] == [
        (d, h) for d in range(7) for h in range(24)
    ]
    # Monday 09:00 local: station 1 (0 and 4 bikes) and station 2 (3 and 3); station 3 excluded
    assert city["profile"][9] == {"dow": 0, "hour": 9, "avgBikes": 2.5, "emptyShare": 0.25, "n": 4}
    # Monday 10:00: station 1 is in maintenance, only station 2 with 0 bikes counts
    assert city["profile"][10] == {"dow": 0, "hour": 10, "avgBikes": 0.0, "emptyShare": 1.0, "n": 1}
    assert city["profile"][11] == {
        "dow": 0,
        "hour": 11,
        "avgBikes": None,
        "emptyShare": None,
        "n": 0,
    }


def test_city_profile_for_maintenance_only_database(tmp_path):
    _, out = run(tmp_path, [(MON_0800, 1, "A", 0, 1, 1)])
    city = load(out / "city.json")
    assert all(
        e["n"] == 0 and e["emptyShare"] is None and e["avgBikes"] is None for e in city["profile"]
    )
    assert city["stations"] == 1


def test_city_profile_uses_local_dst_hours(tmp_path):
    rows = [
        ("2026-10-25T00:00:00+00:00", 1, "A", 4, 1, 0),
        ("2026-10-25T01:00:00+00:00", 1, "A", 0, 1, 0),
    ]
    _, out = run(tmp_path, rows)
    assert load(out / "city.json")["profile"][6 * 24 + 2] == {
        "dow": 6,
        "hour": 2,
        "avgBikes": 2.0,
        "emptyShare": 0.5,
        "n": 2,
    }


def test_old_export_without_city_json_is_overwritable(tmp_path):
    _, out = run(tmp_path, base_rows())
    (out / "city.json").unlink()
    export_dashboard(tmp_path / "db.sqlite3", tmp_path / "geo.json", out)
    assert (out / "city.json").exists()


def fail_on_meta_swap(monkeypatch):
    original = Path.replace

    def failing(self, target):
        if self.name == "meta.json" and self.parent.name.startswith(".export-"):
            raise OSError("swap failed")
        return original(self, target)

    monkeypatch.setattr(Path, "replace", failing)


@pytest.mark.parametrize("had_city", [True, False])
def test_failed_swap_restores_or_removes_city_json(tmp_path, monkeypatch, had_city):
    geo = tmp_path / "geo.json"
    geo.write_text("{}", encoding="utf-8")
    out = tmp_path / "out"
    export_dashboard(make_db(tmp_path / "old.sqlite3", base_rows()), geo, out)
    if not had_city:
        (out / "city.json").unlink()
    before = digests(out)
    newer = make_db(tmp_path / "new.sqlite3", [(MON_0800, 7, "Other", 1, 1, 0)])
    fail_on_meta_swap(monkeypatch)
    with pytest.raises(OSError):
        export_dashboard(newer, geo, out)
    monkeypatch.undo()
    assert digests(out) == before
    assert (out / "city.json").exists() == had_city
