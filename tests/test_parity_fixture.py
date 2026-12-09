"""The committed parity fixture must always equal what the Python exporter produces."""

import importlib.util
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from data_monitoring.export.dashboard import export_dashboard

ROOT = Path(__file__).resolve().parents[1]
PARITY = ROOT / "web" / "src" / "test-fixtures" / "parity"
spec = importlib.util.spec_from_file_location(
    "make_parity_fixture", ROOT / "scripts" / "make_parity_fixture.py"
)
make_parity_fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(make_parity_fixture)


def files(root: Path) -> dict[str, bytes]:
    return {
        p.relative_to(root).as_posix(): p.read_bytes()
        for p in sorted(root.rglob("*"))
        if p.is_file()
    }


def test_expected_output_matches_committed_files_byte_for_byte(tmp_path):
    export_dashboard(PARITY / "parity.sqlite3", PARITY / "parity-geo.json", tmp_path / "out")
    assert files(tmp_path / "out") == files(PARITY / "expected")


def test_committed_database_matches_generator(tmp_path):
    rebuilt = tmp_path / "rebuilt.sqlite3"
    make_parity_fixture.build_database(rebuilt)
    query = "SELECT * FROM station_snapshots ORDER BY captured_at_utc, station_id"
    with (
        closing(sqlite3.connect(rebuilt)) as a,
        closing(sqlite3.connect(f"{(PARITY / 'parity.sqlite3').as_uri()}?mode=ro", uri=True)) as b,
    ):
        assert a.execute(query).fetchall() == b.execute(query).fetchall()


def test_fixture_covers_the_intended_cases():
    expected = PARITY / "expected"
    listing = json.loads((expected / "stations.json").read_text(encoding="utf-8"))
    stations = {s["id"]: s for s in listing["stations"]}
    assert len(stations) == 6
    assert stations[106]["lat"] is None
    assert stations[104]["emptyRate"] is None and stations[104]["maintenanceShare"] == 1.0
    assert stations[103]["name"] == "Nova postaja ĐČ"
    assert stations[102]["latest"]["racks"] is None
    assert (PARITY / "parity.sqlite3").stat().st_size < 300_000
