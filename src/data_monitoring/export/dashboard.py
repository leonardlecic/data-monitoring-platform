"""Export the snapshot database to static JSON for the BajsUI dashboard.

Processing rules:
1. Each DISTINCT captured_at_utc is converted ONCE to local time (zoneinfo, so DST is handled)
   and mapped to local weekday (0=Monday..6=Sunday), local hour (0-23) and local-hour bucket.
2. Rows with maintenance=1 are excluded from availability statistics (empty rate, average
   bikes) and counted only in maintenanceShare = maintenance rows / all rows of the station.
3. A row is empty when available_bikes == 0 (non-maintenance rows only).
   emptyRate = empty / non-maintenance rows, null when there are none. The sample count n is
   always exported and nothing is divided by zero.
4. No fixed number of snapshots per day is assumed: only snapshots that exist are counted.
5. History covers the whole period (hourly buckets) unless history_days limits it.
6. The table is read in streaming GROUP BY queries over a read-only connection; rows are never
   loaded into memory. Timestamps are ISO 8601 UTC strings written in one fixed format, so
   "latest" is the string maximum.

Floats are rounded to 4 decimals. Output is deterministic (no wall-clock values) and is built
in a temporary directory inside --out, so a failed run leaves the previous output intact.
"""

import json
import math
import shutil
import sqlite3
import tempfile
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import NamedTuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from data_monitoring import __version__

COLUMNS = ("captured_at_utc", "station_id", "name", "available_bikes", "free_racks", "maintenance")
BAD_TYPES_SQL = """
SELECT COUNT(*) FROM station_snapshots WHERE typeof(captured_at_utc) != 'text'
    OR typeof(station_id) != 'integer' OR typeof(name) != 'text'
    OR typeof(available_bikes) != 'integer' OR available_bikes < 0
    OR (free_racks IS NOT NULL AND typeof(free_racks) != 'integer')
    OR typeof(maintenance) != 'integer' OR maintenance NOT IN (0, 1)
"""
STATS_SQL = """
SELECT s.station_id, t.dow, t.hour, COUNT(*), SUM(s.maintenance),
       SUM(s.maintenance = 0 AND s.available_bikes = 0),
       SUM(CASE WHEN s.maintenance = 0 THEN s.available_bikes ELSE 0 END)
FROM station_snapshots s JOIN ts_map.ts t ON t.ts = s.captured_at_utc
GROUP BY s.station_id, t.dow, t.hour
"""
HISTORY_SQL = """
SELECT s.station_id, t.bucket, COUNT(*), SUM(s.available_bikes), SUM(s.available_bikes = 0)
FROM station_snapshots s JOIN ts_map.ts t ON t.ts = s.captured_at_utc
WHERE t.in_window = 1 AND s.maintenance = 0
GROUP BY s.station_id, t.bucket
"""
LATEST_SQL = """
SELECT s.station_id, s.name, s.captured_at_utc, s.available_bikes, s.free_racks, s.maintenance
FROM (SELECT station_id, MAX(captured_at_utc) AS latest FROM station_snapshots
      GROUP BY station_id) l
JOIN station_snapshots s ON s.station_id = l.station_id AND s.captured_at_utc = l.latest
"""


MAX_HISTORY_DAYS = 3650
META_KEYS = {"version", "timezone", "from", "to", "snapshots", "stations"}
TEMP_PREFIX = ".export-"
OUTPUT_NAMES = ("stations", "stations.json", "city.json", "meta.json")


class ExportError(Exception):
    """The database, geo file or options are unusable; no output was written."""


class ExportResult(NamedTuple):
    meta: dict
    skipped_geo: int


def _rate(part: int, total: int) -> float | None:
    return round(part / total, 4) if total else None


def _mean(total: int, count: int) -> float | None:
    return round(total / count, 4) if count else None


def _dump(path: Path, data: object) -> None:
    path.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True, allow_nan=False)
        + "\n",
        encoding="utf-8",
    )


def _open_readonly(database: Path) -> sqlite3.Connection:
    try:
        connection = sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)
        connection.execute("ATTACH ':memory:' AS ts_map")
        return connection
    except sqlite3.Error as exc:
        raise ExportError(f"Cannot open database {database}: {exc}") from exc


def _validate(connection: sqlite3.Connection) -> None:
    found = {row[1] for row in connection.execute("PRAGMA table_info(station_snapshots)")}
    if not found:
        raise ExportError("Table station_snapshots is missing")
    if missing := set(COLUMNS) - found:
        raise ExportError(f"Table station_snapshots lacks columns: {', '.join(sorted(missing))}")
    if connection.execute("SELECT 1 FROM station_snapshots LIMIT 1").fetchone() is None:
        raise ExportError("Table station_snapshots is empty")
    if connection.execute(BAD_TYPES_SQL).fetchone()[0]:
        raise ExportError("Table station_snapshots contains rows with invalid values or types")


def _parse_utc(value: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as exc:
        raise ExportError(f"Invalid captured_at_utc: {value!r}") from exc
    if parsed.utcoffset() is None:
        raise ExportError(f"captured_at_utc has no timezone: {value!r}")
    return parsed.astimezone(UTC)


def _build_time_map(
    connection: sqlite3.Connection, zone: ZoneInfo, history_days: int | None
) -> tuple[str, str, int]:
    """Fill ts_map.ts once per distinct timestamp; return first, last and the snapshot count."""
    distinct = connection.execute("SELECT DISTINCT captured_at_utc FROM station_snapshots")
    raw = [row[0] for row in distinct]
    parsed = {value: _parse_utc(value) for value in raw}
    first, last = min(raw, key=parsed.__getitem__), max(raw, key=parsed.__getitem__)
    cutoff = None if history_days is None else parsed[last] - timedelta(days=history_days)
    connection.execute(
        "CREATE TABLE ts_map.ts "
        "(ts TEXT PRIMARY KEY, dow INT, hour INT, bucket TEXT, in_window INT)"
    )
    rows = []
    for value, utc in parsed.items():
        local = utc.astimezone(zone)
        bucket = local.replace(minute=0, second=0, microsecond=0).isoformat()
        in_window = int(cutoff is None or utc >= cutoff)
        rows.append((value, local.weekday(), local.hour, bucket, in_window))
    connection.executemany("INSERT INTO ts_map.ts VALUES (?, ?, ?, ?, ?)", rows)
    return first, last, len(raw)


def _coordinate(value: object, limit: float) -> bool:
    return (
        isinstance(value, int | float)
        and not isinstance(value, bool)
        and math.isfinite(value)
        and abs(value) <= limit
    )


def _load_geo(path: Path) -> tuple[dict[str, dict[str, float]], int]:
    """Return valid geo entries and the number of malformed entries that were skipped."""
    try:
        raw = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as exc:
        raise ExportError(f"Cannot read geo file {path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise ExportError(f"Geo file {path} must contain an object keyed by station id")
    geo = {}
    for key, entry in raw.items():
        if (
            isinstance(entry, dict)
            and _coordinate(entry.get("lat"), 90)
            and _coordinate(entry.get("lng"), 180)
        ):
            geo[key] = {"lat": float(entry["lat"]), "lng": float(entry["lng"])}
    return geo, len(raw) - len(geo)


def _station_stats(connection: sqlite3.Connection) -> tuple[dict, dict]:
    totals: dict[int, list[int]] = {}  # rows, maintenance, samples, empty, bikes
    profiles: dict[int, dict[tuple[int, int], tuple[int, int, int]]] = {}
    for sid, dow, hour, rows, maintenance, empty, bikes in connection.execute(STATS_SQL):
        total = totals.setdefault(sid, [0, 0, 0, 0, 0])
        for index, value in enumerate((rows, maintenance, rows - maintenance, empty, bikes)):
            total[index] += value
        profiles.setdefault(sid, {})[(dow, hour)] = (rows - maintenance, empty, bikes)
    return totals, profiles


def _profile(
    slots: dict[tuple[int, int], tuple[int, int, int]], rate_key: str = "emptyRate"
) -> list[dict]:
    result = []
    for dow in range(7):
        for hour in range(24):
            n, empty, bikes = slots.get((dow, hour), (0, 0, 0))
            result.append(
                {
                    "dow": dow,
                    "hour": hour,
                    "avgBikes": _mean(bikes, n),
                    rate_key: _rate(empty, n),
                    "n": n,
                }
            )
    return result


def _city_profile(profiles: dict) -> list[dict]:
    """Sample-weighted city-wide profile: sums of n, empty rows and bikes over all stations."""
    slots: dict[tuple[int, int], tuple[int, int, int]] = {}
    for station_slots in profiles.values():
        for key, values in station_slots.items():
            current = slots.get(key, (0, 0, 0))
            slots[key] = tuple(a + b for a, b in zip(current, values, strict=True))
    return _profile(slots, "emptyShare")


def _histories(connection: sqlite3.Connection) -> dict[int, list[dict]]:
    history: dict[int, list[dict]] = {}
    for sid, bucket, n, bikes, empty in connection.execute(HISTORY_SQL):
        history.setdefault(sid, []).append(
            {"t": bucket, "bikes": _mean(bikes, n), "empty": _rate(empty, n), "n": n}
        )
    for entries in history.values():
        entries.sort(key=lambda entry: datetime.fromisoformat(entry["t"]))
    return history


def _remove(path: Path) -> None:
    if path.is_dir():
        shutil.rmtree(path, ignore_errors=True)
    else:
        path.unlink(missing_ok=True)


def _is_previous_export(meta_path: Path) -> bool:
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return isinstance(meta, dict) and META_KEYS <= meta.keys()


def _prepare_out_dir(out_dir: Path) -> None:
    """Refuse foreign directories, then drop temp dirs left by crashed runs."""
    if out_dir.exists() and not out_dir.is_dir():
        raise ExportError(f"{out_dir} is not a directory")
    if out_dir.is_dir():
        entries = list(out_dir.iterdir())
        stale = [e for e in entries if e.is_dir() and e.name.startswith(TEMP_PREFIX)]
        if len(entries) > len(stale) and not _is_previous_export(out_dir / "meta.json"):
            raise ExportError("refusing to overwrite a directory that is not a BajsUI export")
        for entry in stale:
            shutil.rmtree(entry, ignore_errors=True)
    out_dir.mkdir(parents=True, exist_ok=True)


def _swap_into(out_dir: Path, tmp: Path) -> None:
    """Move old output aside, move new output in (meta.json last); restore on failure."""
    backup = tmp / "previous"
    backup.mkdir()
    attempted = []
    try:
        for name in OUTPUT_NAMES:
            target = out_dir / name
            attempted.append(name)
            if target.exists():
                target.replace(backup / name)
            (tmp / name).replace(target)
    except OSError:
        for name in attempted:
            if (backup / name).exists():
                _remove(out_dir / name)
                (backup / name).replace(out_dir / name)
            elif name != attempted[-1]:  # new file placed over nothing (old export lacked it)
                _remove(out_dir / name)
        raise


def export_dashboard(
    database: Path,
    geo_path: Path,
    out_dir: Path,
    timezone: str = "Europe/Zagreb",
    history_days: int | None = None,
) -> ExportResult:
    """Write meta.json, stations.json and stations/<id>.json; return meta and skipped geo count."""
    if history_days is not None and (
        type(history_days) is not int or not 1 <= history_days <= MAX_HISTORY_DAYS
    ):
        raise ExportError(f"history_days must be an integer from 1 to {MAX_HISTORY_DAYS}")
    try:
        zone = ZoneInfo(timezone)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ExportError(f"Unknown timezone {timezone!r}") from exc
    geo, skipped_geo = _load_geo(geo_path)
    with closing(_open_readonly(database)) as connection:
        try:
            _validate(connection)
            first, last, snapshots = _build_time_map(connection, zone, history_days)
            totals, profiles = _station_stats(connection)
            histories = _histories(connection)
            latest_rows = connection.execute(LATEST_SQL).fetchall()
        except sqlite3.Error as exc:
            raise ExportError(f"Cannot read database {database}: {exc}") from exc

    stations, details = [], {}
    for sid, name, captured, bikes, racks, maintenance in sorted(latest_rows):
        rows, maint, samples, empty, bike_sum = totals[sid]
        point = geo.get(str(sid), {})
        stations.append(
            {
                "id": sid,
                "name": name,
                "lat": point.get("lat"),
                "lng": point.get("lng"),
                "latest": {
                    "capturedAt": captured,
                    "bikes": bikes,
                    "racks": racks,
                    "maintenance": bool(maintenance),
                },
                "emptyRate": _rate(empty, samples),
                "avgBikes": _mean(bike_sum, samples),
                "maintenanceShare": _rate(maint, rows),
                "samples": samples,
            }
        )
        details[sid] = {
            "id": sid,
            "name": name,
            "profile": _profile(profiles[sid]),
            "history": histories.get(sid, []),
        }
    meta = {
        "version": __version__,
        "timezone": timezone,
        "from": first,
        "to": last,
        "snapshots": snapshots,
        "stations": len(stations),
    }

    _prepare_out_dir(out_dir)
    tmp = Path(tempfile.mkdtemp(prefix=TEMP_PREFIX, dir=out_dir))
    try:
        (tmp / "stations").mkdir()
        _dump(tmp / "meta.json", meta)
        _dump(tmp / "stations.json", {"stations": stations})
        _dump(tmp / "city.json", {"profile": _city_profile(profiles), "stations": len(stations)})
        for sid, detail in details.items():
            _dump(tmp / "stations" / f"{sid}.json", detail)
        _swap_into(out_dir, tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return ExportResult(meta, skipped_geo)
