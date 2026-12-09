# KT3 – popis funkcionalnosti BajsUI (verzija 1.0.0)

Cilj: statička web nadzorna ploča (bez backenda) objavljena na GitHub Pagesu.

## Iz izvješća KT2

- [x] Karta sa pinom za svaku stanicu, obojenim prema dostupnosti.
- [x] Klik na stanicu otvara panel s poviješću (cijelo razdoblje, po satima), grafom po satima i osnovnom statistikom.
- [x] Popis stanica koje najčešće ostaju bez bicikala (održavanje se ne računa).
- [x] Favoriti i uobičajeno vrijeme korištenja (spremaju se lokalno u pregledniku).

## Sučelje

- [x] Lijeva bočna traka: pretraga, sažetak, gumbi za navigaciju (Pregled, Karta, Najčešće prazne, Favoriti, Postavke).
- [x] Satelitski prikaz karte kao zadani, uz prebacivanje na klasičnu kartu.
- [x] Minimalistički, responzivan dizajn; svijetla i tamna tema; zeleni naglasak.
- [x] Najbolje vrijeme za posudbu u panelu stanice.
- [x] Gradski dnevni obrazac praznih stanica po satu na pregledu.
- [x] Stanje uživo izravno iz javnog Bajs izvora (osvježava se svake minute dok je stranica vidljiva; statistike ostaju iz izvoza; uz jasnu oznaku i povratak na zadnju snimku).
- [x] Dijalog "O podacima" s objašnjenjem obrade i pokrivenosti.

## Podaci i isporuka

- [x] Izvoz podataka iz SQLitea u statički JSON (vremenska zona Europe/Zagreb, bez zapisa održavanja, uz broj uzoraka) s testovima.
- [x] Koordinate stanica iz javnog Bajs feeda, povezane preko `uid`.
- [x] Automatski testovi (Python, Vitest) te end-to-end i provjera pristupačnosti (Playwright, axe).
- [x] CI i objava na GitHub Pagesu definirani u GitHub Actionsu.
- [ ] Prva objava na GitHub Pagesu (nakon uključivanja Pagesa u postavkama repozitorija).
- [x] Verzioniranje: `CHANGELOG.md`, verzija 1.0.0 u `pyproject.toml` i `package.json`.
- [ ] Oznaka `v1.0.0` (nakon commitova).

## Izvan opsega KT3

- Učitavanje vlastite baze kroz sučelje.
- Vremenski podaci (Open-Meteo) i obavijesti e-poštom: KT4.
