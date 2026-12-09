// Plain-language explanations shown by <InfoHint>. Each one mirrors the real computation
// (src/data_monitoring/export/dashboard.py, stats.ts, besttime.ts, status.ts): keep them in sync.
export const HINT = {
  emptyRate:
    'Postotak snimki u kojima je stanica bila bez bicikala (0). Snimke dok je stanica na održavanju se ne računaju. Npr. 17 % znači da je stanica u 17 od 100 snimki bila prazna.',
  avgBikes: 'Prosječan broj bicikala na stanici kroz sve snimke u kojima nije bila na održavanju.',
  maintenance: 'Postotak svih snimki u kojima je stanica bila označena kao na održavanju.',
  samples:
    'Broj snimki (bez onih s održavanjem) na kojima se temelje udio praznih i prosjek. Što ih je više, to su podaci pouzdaniji.',
  latest:
    'Broj bicikala u zadnjoj snimci u bazi podataka. To nisu podaci uživo. Status „Malo bicikala” znači 1–2 bicikla.',
  latestLive:
    'Broj bicikala koji javni Bajs izvor trenutno javlja; osvježava se svake minute dok je stranica otvorena. Statistike i grafovi i dalje dolaze iz prikupljene baze. Status „Malo bicikala” znači 1–2 bicikla.',
  freeSpaces: 'Broj slobodnih mjesta za parkiranje u zadnjoj snimci. Nije ukupni kapacitet stanice.',
  freeSpacesLive: 'Broj slobodnih mjesta za parkiranje koji javlja javni Bajs izvor. Nije ukupni kapacitet stanice.',
  hourly:
    'Prosječan broj bicikala u svakom satu dana (zagrebačko vrijeme) kroz cijelo razdoblje podataka, bez snimki s održavanjem. Možete odabrati jedan dan u tjednu.',
  history: 'Broj bicikala kroz vrijeme; svaka točka je prosjek za jedan sat (bez snimki s održavanjem).',
  bestTime:
    'Tri uzastopna sata u kojima stanica u prosjeku ima najviše bicikala te tri sata u kojima je najčešće prazna. Prikazuje se samo kad ima dovoljno snimki (barem 20 po satu).',
  city:
    'Za svaki sat dana: koliki je udio snimki svih stanica u gradu (bez onih s održavanjem) bio bez bicikala.',
  top:
    'Stanice poredane po udjelu praznih snimki. Uključene su samo stanice s najmanje 100 snimki; održavanje se ne računa.',
  summaryLive:
    'Brojke prema stanju uživo iz javnog Bajs izvora (osvježava se svake minute). „s biciklima”: barem 1 bicikl; „bez bicikala”: 0 bicikala; „na održavanju”: stanica označena kao na održavanju, bez obzira na bicikle. Stanice koje izvor ne javlja prikazuju se prema zadnjoj snimci.',
  summary:
    'Brojke prema zadnjoj snimci. „s biciklima”: barem 1 bicikl; „bez bicikala”: 0 bicikala; „na održavanju”: stanica označena kao na održavanju, bez obzira na bicikle.',
} as const
