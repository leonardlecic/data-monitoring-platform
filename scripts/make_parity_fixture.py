"""Build the deterministic parity fixture and its expected export for the TypeScript port.

Writes parity.sqlite3 and parity-geo.json, then runs the Python exporter into expected/.
Run from the repository root: python scripts/make_parity_fixture.py
"""

import json
import shutil
import sqlite3
import sys
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path

from data_monitoring.export.dashboard import export_dashboard
from data_monitoring.storage.snapshots import CREATE_SNAPSHOTS

FIXTURE_DIR = Path(__file__).resolve().parents[1] / "web" / "src" / "test-fixtures" / "parity"
START = datetime(2026, 10, 24, 12, 0, tzinfo=UTC)  # 3 days across the 2026-10-25 DST change
SNAPSHOTS = 289  # every 15 minutes, 72 hours inclusive
GEO = {  # station 106 deliberately has no coordinates
    "101": {"lat": 45.8131, "lng": 15.9775},
    "102": {"lat": 45.8003, "lng": 16.0112},
    "103": {"lat": 45.7894, "lng": 15.9321},
    "104": {"lat": 45.8402, "lng": 15.9888},
    "105": {"lat": 45.7711, "lng": 15.9456},
}


def station_row(station_id: int, i: int) -> tuple[str, int, int | None, int] | None:
    """Return (name, bikes, free_racks, maintenance) or None when the station has a gap."""
    if station_id == 101:
        bikes = (i * 7 + 3) % 12
        return "Centar", bikes, 12 - bikes, 0
    if station_id == 102:
        return "Šumska ŽĆ", (i // 4) % 5, None, 0  # zero bikes a fifth of the time, no racks
    if station_id == 103:
        name = "Stara postaja" if i < 150 else "Nova postaja ĐČ"  # renamed midway
        return name, (i * 5) % 9, 9 - (i * 5) % 9, 0
    if station_id == 104:
        return "Servis", 0, 0, 1  # maintenance only
    if station_id == 105:
        return "Povremeno", i % 3, 3 - i % 3, int(100 <= i < 160)
    if 200 <= i < 210:
        return None  # station-specific gap
    return "Bez koordinata", int(i % 10 == 0), None, 0


def build_rows() -> list[tuple]:
    rows = []
    for i in range(SNAPSHOTS):
        if 60 <= i < 76:
            continue  # gap in all stations
        captured = (START + timedelta(minutes=15 * i)).isoformat(timespec="microseconds")
        for station_id in range(101, 107):
            if (data := station_row(station_id, i)) is not None:
                rows.append((captured, station_id, *data))
    return rows


def build_database(path: Path) -> None:
    path.unlink(missing_ok=True)
    with closing(sqlite3.connect(path)) as connection:
        with connection:
            connection.execute(CREATE_SNAPSHOTS)
            connection.executemany(
                "INSERT INTO station_snapshots VALUES (?, ?, ?, ?, ?, ?)", build_rows()
            )
        connection.execute("VACUUM")


def main() -> int:
    FIXTURE_DIR.mkdir(parents=True, exist_ok=True)
    database, geo = FIXTURE_DIR / "parity.sqlite3", FIXTURE_DIR / "parity-geo.json"
    build_database(database)
    geo.write_text(json.dumps(GEO, indent=1) + "\n", encoding="utf-8")
    expected = FIXTURE_DIR / "expected"
    shutil.rmtree(expected, ignore_errors=True)
    export_dashboard(database, geo, expected)
    print(f"Wrote fixture to {FIXTURE_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
