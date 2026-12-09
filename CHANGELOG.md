# Dnevnik promjena

Sve značajne promjene projekta bilježe se u ovoj datoteci, od najnovije prema najstarijoj.
Format slijedi [Keep a Changelog](https://keepachangelog.com/hr/1.1.0/).

## [1.0.0] - KT3 (u izradi)

### Dodano

- Naredba `export-dashboard` i modul `data_monitoring.export` koji SQLite bazu snimki pretvaraju
  u statički JSON (`meta.json`, `city.json`, `stations.json`, `stations/<id>.json`) za BajsUI.
  Vrijeme se pretvara iz UTC-a u Europe/Zagreb, snimke održavanja ne ulaze u postotke
  (računaju se kao zaseban udio), a uz svaku vrijednost izvozi se broj uzoraka.
  Povijest po satima obuhvaća cijelo razdoblje prikupljanja (opcionalno `--history-days`).
- Stanje uživo u BajsUI-ju: preglednik svake minute (dok je stranica vidljiva) čita javni Bajs
  izvor izravno i prikazuje trenutne brojeve bicikala, slobodnih mjesta i održavanja; statistike i
  povijest ostaju iz izvoza. Oznaka "Uživo" i vrijeme prikazuju se samo kad izvor odgovara, a
  inače stoji zadnja snimka s napomenom da uživo nije dostupno.
- Gradski profil `city.json` (udio praznih snimki i prosjek po lokalnom danu i satu).
- Fiksni testni primjer (`scripts/make_parity_fixture.py`, `web/src/test-fixtures/parity/`) s
  očekivanim izvozom; test provjerava da se izvoz podudara bajt po bajt.
- Opis izvezenih datoteka u `docs/data-contract.md`.
- Koordinate stanica: skripta `scripts/fetch_station_geo.py` jednom dohvaća javni Bajs feed
  i sprema `config/bajs-stations-geo.json` (povezivanje preko `uid`).
- BajsUI (`web/`), statička web nadzorna ploča bez backenda:
  - lijeva bočna traka s pretragom, sažetkom i navigacijom (Pregled, Karta, Najčešće prazne,
    Favoriti, Postavke);
  - karta s pinom za svaku stanicu, satelitski prikaz kao zadani uz prebacivanje na klasičnu kartu;
  - panel stanice sa statistikom, grafom po satima i poviješću za cijelo razdoblje
    (raspon 7 dana / 14 dana / Sve) te "Najbolje vrijeme";
  - gradski graf po satima na pregledu;
  - dijalog "O podacima";
  - popis "Najčešće prazne" (održavanje se ne računa);
  - favoriti i uobičajeno vrijeme korištenja (spremaju se lokalno u pregledniku);
  - svijetla i tamna tema sa zelenim naglaskom, responzivan raspored.
- Automatski testovi: Python (pytest), Vitest te Playwright end-to-end uz provjere
  pristupačnosti (axe).
- GitHub Actions tijekovi za provjere (CI) i objavu na GitHub Pagesu su definirani; prva objava
  još nije obavljena.
- Odjeljak "Obrada podataka" u `README.md`.
- Ovisnost `tzdata` na Windowsu (potrebna za `zoneinfo`).
- Verzija 1.0.0 u `pyproject.toml`, `data_monitoring.__version__` i `web/package.json`.

## [0.2.0] - KT2

### Dodano

- Bajs adapter za javni Nextbike API s provjerom tipova i valjanosti odgovora.
- SQLite pohrana snimki stanica (`station_snapshots`) s vremenom u UTC-u; ključ
  (vrijeme snimke, stanica) sprječava dvostruki zapis.
- Naredbe `collect` (jedan dohvat), `watch` (ponavljanje u zadanom intervalu, zapis u dnevnik),
  `status` (zadnja snimka) i uvoz spremljenog odgovora s `collect --from-json`.
- Windows zadatak (`scripts/install-bajs-task.ps1`) i zaštita od mirovanja računala tijekom prikupljanja.
- Prikupljanje je pokrenuto 12. studenoga 2026.; do 25. studenoga prikupljeno je 3.683 snimke
  (736.600 zapisa), prema izvješću 2.
- Izvješće 2 (`reports/Izvjesce 2`).

## [0.1.0] - KT1 + KT1.1

### Dodano

- Repozitorij, definicija projekta, opseg, tehnologije i plan rada (izvješće 1).
- Revidirano izvješće 1.1: nakon povratne informacije nastavnika Bajs je glavni izvor podataka.
- Osnova projekta: konfiguracija (`config/settings.example.toml`), naredba `check-config`,
  strukturirani zapis mjerenja (`domain.py`), osnovni testovi i Ruff provjera.
