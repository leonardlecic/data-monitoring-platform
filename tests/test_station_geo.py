"""Offline checks of the Nextbike feed parsing in scripts/fetch_station_geo.py."""

import importlib.util
import json
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "fetch_station_geo.py"
spec = importlib.util.spec_from_file_location("fetch_station_geo", SCRIPT)
fetch_station_geo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch_station_geo)


def feed():
    return {
        "countries": [
            {
                "domain": "hd",
                "cities": [
                    {
                        "places": [
                            {"uid": 20, "lat": 45.5, "lng": 16.0, "name": "B"},
                            {"uid": 10, "lat": 45.8, "lng": 15.9, "name": "A"},
                            {"uid": 30, "lng": 15.0, "name": "no lat"},
                            {"uid": 10, "lat": 1.0, "lng": 2.0, "name": "duplicate"},
                            {"lat": 1.0, "lng": 2.0, "name": "no uid"},
                            {"uid": 40, "lat": "45.1", "lng": 15.1, "name": "string lat"},
                        ]
                    },
                    {"places": []},
                    {},
                ],
            },
            {"domain": "xx", "cities": [{"places": [{"uid": 99, "lat": 1.0, "lng": 1.0}]}]},
        ]
    }


def test_parse_geo_sorts_ids_and_skips_unusable_places():
    geo, skipped = fetch_station_geo.parse_geo(feed())
    assert skipped == 3  # no lat, no uid, string lat
    assert list(geo) == ["10", "20"]
    assert geo["10"] == {"lat": 45.8, "lng": 15.9}  # first duplicate wins


def test_parse_geo_rejects_unexpected_payload():
    with pytest.raises(ValueError):
        fetch_station_geo.parse_geo({"cities": []})
    with pytest.raises(ValueError):
        fetch_station_geo.parse_geo([])


def test_main_reads_saved_feed_and_writes_file(tmp_path):
    source, target = tmp_path / "feed.json", tmp_path / "out" / "geo.json"
    source.write_text(json.dumps(feed()), encoding="utf-8")
    assert fetch_station_geo.main(["--from-file", str(source), "--out", str(target)]) == 0
    assert json.loads(target.read_text(encoding="utf-8")) == {
        "10": {"lat": 45.8, "lng": 15.9},
        "20": {"lat": 45.5, "lng": 16.0},
    }


def test_main_fails_on_missing_file(tmp_path, capsys):
    code = fetch_station_geo.main(
        ["--from-file", str(tmp_path / "none.json"), "--out", str(tmp_path / "geo.json")]
    )
    assert code == 1
    assert not (tmp_path / "geo.json").exists()


@pytest.mark.parametrize("lat", [float("nan"), float("inf"), True, 90.5, -91, "1", None])
def test_invalid_latitudes_are_skipped(lat):
    payload = {
        "countries": [
            {
                "domain": "hd",
                "cities": [
                    {
                        "places": [
                            {"uid": 1, "lat": lat, "lng": 10.0},
                            {"uid": 2, "lat": 0, "lng": -180},
                        ]
                    }
                ],
            }
        ]
    }
    geo, skipped = fetch_station_geo.parse_geo(payload)
    assert list(geo) == ["2"] and skipped == 1


def test_non_finite_longitude_from_json_text_is_skipped():
    text = '{"countries":[{"domain":"hd","cities":[{"places":[{"uid":1,"lat":1,"lng":NaN}]}]}]}'
    geo, skipped = fetch_station_geo.parse_geo(json.loads(text))
    assert geo == {} and skipped == 1


class FakeResponse:
    def __init__(self, body: bytes, url: str = "https://example.test/feed"):
        self.body, self.url = body, url

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def geturl(self):
        return self.url

    def read(self, limit=-1):
        return self.body[:limit]


def test_read_feed_accepts_https_within_limit():
    opener = lambda url, timeout: FakeResponse(b'{"a": 1}')  # noqa: E731
    assert fetch_station_geo.read_feed("https://example.test", opener) == {"a": 1}


def test_read_feed_rejects_oversized_body():
    opener = lambda url, timeout: FakeResponse(b"x" * 11)  # noqa: E731
    with pytest.raises(ValueError, match="larger"):
        fetch_station_geo.read_feed("https://example.test", opener, max_bytes=10)


def test_read_feed_rejects_redirect_to_http():
    opener = lambda url, timeout: FakeResponse(b"{}", "http://example.test/feed")  # noqa: E731
    with pytest.raises(ValueError, match="non-https"):
        fetch_station_geo.read_feed("https://example.test", opener)


def test_main_network_path_uses_injected_opener_and_warns(tmp_path, capsys):
    body = json.dumps(feed()).encode()
    target = tmp_path / "geo.json"
    code = fetch_station_geo.main(["--out", str(target)], lambda url, timeout: FakeResponse(body))
    assert code == 0
    assert "skipped 3 places" in capsys.readouterr().err
    code = fetch_station_geo.main(
        ["--out", str(tmp_path / "x.json")],
        lambda url, timeout: FakeResponse(body, "http://evil.test"),
    )
    assert code == 1 and not (tmp_path / "x.json").exists()
