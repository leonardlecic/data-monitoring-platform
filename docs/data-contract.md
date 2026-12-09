# Ugovor o podacima (BajsUI)

Naredba `python -m data_monitoring export-dashboard` iz SQLite baze stvara statičke JSON
datoteke u mapi `--out` (zadano `web/public/data`). Datoteke su UTF-8, bez escapeanja
hrvatskih znakova, kompaktne i deterministične (sortirani ključevi i stanice, bez vremena
izvoza), pa ponovni izvoz daje identične bajtove. Decimalni brojevi zaokruženi su na 4 decimale.

```
meta.json
city.json
stations.json
stations/<id>.json
```

## Pravila obrade

- Vrijeme snimke (UTC) pretvara se u lokalno vrijeme (`--timezone`, zadano Europe/Zagreb,
  uključuje ljetno računanje vremena). `dow` je lokalni dan u tjednu (0 = ponedjeljak, 6 = nedjelja),
  `hour` lokalni sat 0-23.
- Snimke s `maintenance = 1` isključene su iz statistike dostupnosti (`emptyRate`, `avgBikes`),
  a računaju se samo u `maintenanceShare` = snimke na održavanju / sve snimke stanice.
- Snimka je prazna kad je `available_bikes = 0` (samo među snimkama bez održavanja).
  `emptyRate` = prazne / snimke bez održavanja; `null` kad takvih snimki nema.
- Ne pretpostavlja se broj snimki po danu: računaju se samo postojeće snimke (praznine su dopuštene).
  Uz svaki postotak izvozi se broj uzoraka `n` (`samples`).
- Ime stanice je ono iz najnovije snimke.

## meta.json

| Polje | Opis |
|---|---|
| `version` | verzija projekta (`pyproject.toml`) |
| `timezone` | vremenska zona izvoza |
| `from`, `to` | prva i zadnja `captured_at_utc` u bazi (ISO 8601, UTC) |
| `snapshots` | broj različitih vremena snimki |
| `stations` | broj stanica |

## city.json

Gradski profil po lokalnom danu i satu, ponderiran brojem uzoraka:
`{"profile": [...], "stations": N}`. `profile` ima uvijek 168 zapisa sortiranih po (`dow`, `hour`):
`dow`, `hour`, `emptyShare` (prazne snimke / snimke bez održavanja svih stanica u tom terminu),
`avgBikes` (prosjek bicikala po takvoj snimci) i `n` (broj tih snimki). `emptyShare` i `avgBikes`
su `null` kad je `n = 0`. `stations` je broj stanica. Snimke na održavanju ne ulaze.

## stations.json

`{"stations": [...]}`, sortirano po `id`. Svaka stanica:

| Polje | Opis |
|---|---|
| `id` | identifikator stanice (cijeli broj, Nextbike `uid`) |
| `name` | ime iz najnovije snimke |
| `lat`, `lng` | koordinate iz `config/bajs-stations-geo.json`; `null` ako ih nema |
| `latest` | zadnja snimka stanice: `capturedAt` (UTC), `bikes`, `racks` (broj SLOBODNIH mjesta za parkiranje na stanici, polje `free_racks` iz Nextbike feeda; nije kapacitet stanice; `null` ako nije poznat), `maintenance` (bool) |
| `emptyRate` | udio praznih snimki 0..1 među snimkama bez održavanja; `null` ako ih nema |
| `avgBikes` | prosječan broj bicikala među snimkama bez održavanja; `null` ako ih nema |
| `maintenanceShare` | udio snimki na održavanju 0..1 među svim snimkama stanice |
| `samples` | broj snimki bez održavanja na kojima se temelje `emptyRate` i `avgBikes` |

## stations/&lt;id&gt;.json

| Polje | Opis |
|---|---|
| `id`, `name` | kao u `stations.json` |
| `profile` | uvijek 168 zapisa sortiranih po (`dow`, `hour`): `dow`, `hour`, `avgBikes`, `emptyRate`, `n`; `avgBikes` i `emptyRate` su `null` kad je `n = 0` |
| `history` | satni zapisi za cijelo razdoblje prikupljanja (od `meta.from` do `meta.to`), sortirani po `t`; opcija `--history-days N` (1-3650) ograničava ih na zadnjih N dana prije najnovije snimke |

Zapis u `history`: `t` je početak lokalnog sata u ISO 8601 s pomakom (npr.
`2026-10-25T02:00:00+01:00`; kod prelaska na zimsko vrijeme dva sata imaju isti lokalni sat, ali
različit pomak), `bikes` prosjek bicikala, `empty` udio praznih snimki 0..1, `n` broj snimki bez
održavanja u tom satu. Sati bez snimki bez održavanja nisu u popisu.

## Greške

Ako tablica `station_snapshots` ili neki stupac ne postoji, baza je prazna ili sadrži neispravne
vrijednosti, naredba ispisuje jednu poruku, završava s kodom različitim od 0 i ne mijenja
postojeći izvoz. Izvoz se prvo gradi u privremenoj mapi unutar `--out`, a tek zatim zamjenjuje
`meta.json`, `city.json`, `stations.json` i `stations/` (`meta.json` zadnji).
