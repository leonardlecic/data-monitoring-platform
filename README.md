# Data Monitoring Platform

Projekt za kolegij Skriptni jezici. Python aplikacija dohvaća stanje
zagrebačkih Bajs stanica i gradi povijest u SQLiteu. Iz te povijesti
planiran je pregled stanica koje najčešće ostaju bez bicikala.

## Pokretanje

Iz korijena repozitorija, u PowerShellu s instaliranim Pythonom 3.12 ili novijim.

```powershell
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -e ".[dev]"
./.venv/Scripts/python.exe -m data_monitoring collect
./.venv/Scripts/python.exe -m data_monitoring status
```

`collect` sprema jednu snimku u `data/monitoring.sqlite3`. `status`
prikazuje vrijeme zadnje snimke u UTC-u te broj aktivnih stanica, aktivnih
stanica bez dostupnih bicikala i stanica na održavanju. Neuspjeli dohvat
ostavlja zadnju snimku dostupnom za pregled.

## Automatsko prikupljanje

Na računalu koje skuplja podatke, nakon instalacije iz prethodnog odjeljka,
pokrenite iz korijena repozitorija.

```powershell
./scripts/install-bajs-task.ps1
Get-Content ./data/bajs-collector.log -Tail 10
```

Skripta odmah pokreće **Data Monitoring Platform - Bajs Collector** i
postavlja automatsko pokretanje pri prijavi istog korisnika u Windows.
Prikupljanje radi u pozadini dok je korisnik prijavljen. Zadatak traži
od Windowsa da spriječi automatsko mirovanje tijekom dohvata, a zaslon
se može ugasiti prema postavkama računala.
Prva snimka sprema se odmah, a interval određuje `bajs_interval_minutes`
u konfiguraciji. Nakon pogreške dohvat se nastavlja u sljedećem ciklusu.
Ishodi se zapisuju u `data/bajs-collector.log`.

Ista naredba može se pokrenuti ručno u terminalu i zaustaviti s Ctrl+C.

```powershell
./.venv/Scripts/python.exe -m data_monitoring watch
```

## Provjera bez mreže

```powershell
./.venv/Scripts/python.exe -m data_monitoring collect --from-json tests/fixtures/bajs-sample.json --captured-at 2026-11-06T08:00:00Z --database data/bajs-demo.sqlite3
./.venv/Scripts/python.exe -m data_monitoring status --database data/bajs-demo.sqlite3
./.venv/Scripts/python.exe -m pytest
```

Testni primjer daje dvije aktivne stanice, od kojih je jedna prazna, te
jednu stanicu na održavanju. Ponovni uvoz s istim vremenom snimke vraća
`already_stored`.

## Obrada podataka

Tijek je: SQLite baza, naredba `export-dashboard`, statički JSON, BajsUI.
Naredba čita bazu samo za čitanje i stvara JSON datoteke koje web sučelje
učitava izravno, bez poslužitelja.

```powershell
./.venv/Scripts/python.exe -m data_monitoring export-dashboard --database data/monitoring.sqlite3 --out web/public/data
```

Trenutno stanje stanica BajsUI uzima uživo: preglednik svake minute (dok je
stranica otvorena) izravno čita javni Bajs izvor
`https://maps.nextbike.net/maps/nextbike-live.json?domains=hd` i time zamjenjuje samo
zadnje stanje stanice (bicikli, slobodna mjesta, održavanje). Taj servis pritom vidi IP
adresu posjetitelja. Sve statistike, grafovi i povijest ostaju iz izvezenih podataka
do zadnje snimke u bazi. Ako uživo nije dostupno, prikazuje se zadnja snimka i to je
jasno označeno.

Vremena u bazi spremljena su u UTC-u, a izvoz ih pretvara u vrijeme
Europe/Zagreb (uz ljetno i zimsko računanje) pa su dan u tjednu i sat
lokalni. Snimke stanica na održavanju ne ulaze u postotke bez bicikala
niti u prosjeke, a njihov se udio izvozi zasebno. Uz svaki postotak
navodi se broj uzoraka. Praznine u prikupljanju nisu problem: računaju se
samo snimke koje postoje. Koordinate stanica dohvaćaju se jednom iz
javnog Bajs feeda skriptom `scripts/fetch_station_geo.py` i spremaju u
`config/bajs-stations-geo.json`. Točan opis datoteka nalazi se u
`docs/data-contract.md`. Povijest po satima obuhvaća cijelo razdoblje
prikupljanja, a `city.json` sadrži gradski profil po danu u tjednu i satu.

## Struktura repozitorija

- `src/data_monitoring/` sadrži CLI, Bajs adapter i SQLite pohranu.
- `src/data_monitoring/export/` sadrži izvoz podataka za BajsUI.
- `web/` sadrži BajsUI, statičku web nadzornu ploču (vidi `web/README.md`).
- `config/` sadrži primjer konfiguracije.
- `tests/` sadrži automatizirane provjere i sintetički Bajs odgovor.
- `scripts/` sadrži PowerShell naredbu za provjere projekta, `fetch_station_geo.py` za koordinate stanica i `make_parity_fixture.py` za testni primjer izvoza.
- `reports/` sadrži PDF izvješća i pripadajuće LaTeX izvore.
- `data/` sadrži lokalne baze koje Git ignorira.
- `notes/` služi za lokalne nacrte, radne bilješke i alate.
