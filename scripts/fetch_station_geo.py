"""Fetch Bajs station coordinates once and save them as config/bajs-stations-geo.json."""

import argparse
import json
import math
import sys
from pathlib import Path
from urllib.request import urlopen

DEFAULT_URL = "https://maps.nextbike.net/maps/nextbike-live.json?domains=hd"
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "config" / "bajs-stations-geo.json"
DOMAIN = "hd"
MAX_BYTES = 20_000_000


def _in_range(value: object, limit: float) -> bool:
    return (
        isinstance(value, int | float)
        and not isinstance(value, bool)
        and math.isfinite(value)
        and abs(value) <= limit
    )


def parse_geo(payload: object) -> tuple[dict[str, dict[str, float]], int]:
    """Map station uid to coordinates; also count places skipped as invalid.

    A place is invalid without an integer uid or without finite lat (-90..90) and
    lng (-180..180). Repeated uids are ignored, the first one wins.
    """
    countries = payload.get("countries") if isinstance(payload, dict) else None
    if not isinstance(countries, list):
        raise ValueError("Expected a Nextbike response with a countries list")
    geo: dict[int, dict[str, float]] = {}
    skipped = 0
    for country in countries:
        if not isinstance(country, dict) or country.get("domain") != DOMAIN:
            continue
        for city in country.get("cities") or []:
            for place in city.get("places") or []:
                uid = place.get("uid")
                if type(uid) is int and uid in geo:
                    continue
                if (
                    type(uid) is int
                    and _in_range(place.get("lat"), 90)
                    and _in_range(place.get("lng"), 180)
                ):
                    geo[uid] = {"lat": float(place["lat"]), "lng": float(place["lng"])}
                else:
                    skipped += 1
    return {str(uid): geo[uid] for uid in sorted(geo)}, skipped


def read_feed(url: str, opener=urlopen, max_bytes: int = MAX_BYTES) -> object:
    """Download a JSON feed over https, reading at most max_bytes."""
    with opener(url, timeout=30) as response:
        if not response.geturl().startswith("https://"):
            raise ValueError(f"Refusing non-https final URL: {response.geturl()}")
        data = response.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ValueError(f"Feed is larger than {max_bytes} bytes")
    return json.loads(data.decode("utf-8-sig"))


def main(argv: list[str] | None = None, opener=urlopen) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=DEFAULT_URL)
    parser.add_argument("--from-file", type=Path, help="Read a saved feed instead of the network")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args(argv)
    try:
        if args.from_file:
            payload = json.loads(args.from_file.read_text(encoding="utf-8-sig"))
        else:
            payload = read_feed(args.url, opener)
        geo, skipped = parse_geo(payload)
    except (OSError, ValueError) as exc:
        print(f"Geo fetch failed: {exc}", file=sys.stderr)
        return 1
    if skipped:
        print(f"Warning: skipped {skipped} places with invalid uid or coordinates", file=sys.stderr)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(geo, ensure_ascii=False, indent=1, allow_nan=False) + "\n", encoding="utf-8"
    )
    print(f"Wrote {len(geo)} stations to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
