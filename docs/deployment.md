# Deployment (GitHub Pages)

BajsUI (`web/`) je statički Vite/React dashboard koji se objavljuje na GitHub Pages. Baza nije potrebna: izvezeni JSON podaci nalaze se u `web/public/data` i commitani su u repozitorij.

## Jednokratno podešavanje

1. Na GitHubu otvori **Settings -> Pages**.
2. Pod **Source** odaberi **GitHub Actions**.

Ako je vlasnik repozitorija druga osoba od one koja pusha, Pages mora uključiti vlasnik repozitorija (ili netko s admin pravima).

Napomena: environment `github-pages` ograničava s kojih grana se smije objavljivati (Settings -> Environments -> github-pages -> Deployment branches). Za objavu s grane `feat/kt3` vlasnik mora dodati tu granu (uz `main`); nakon završetka KT3 granu treba ukloniti. Pages mora omogućiti vlasnik repozitorija.

## Kako se deploy pokreće

- Automatski: push na `main` ili `feat/kt3` koji mijenja `web/**` ili `.github/workflows/pages.yml` (workflow `Deploy BajsUI to GitHub Pages`).
- Ručno: **Actions -> Deploy BajsUI to GitHub Pages -> Run workflow**.

CI (`ci.yml`) se vrti na pull requestovima te pushevima na `feat/**` i `main`; samo provjerava, ne objavljuje.

## URL

`https://<owner>.github.io/<repo>/`

Vite koristi `base: './'`, pa dashboard radi pod pod-putanjom `/<repo>/`.

## Osvježavanje podataka

```
python -m data_monitoring export-dashboard ...
git add web/public/data
git commit -m "Update dashboard data"
git push origin main
```

Push na `main` s promjenama u `web/**` automatski pokreće deploy.

## Rješavanje problema

- **Prazna stranica**: pogrešan base path; provjeri da `web/vite.config` koristi `base: './'` i da se otvara `https://<owner>.github.io/<repo>/` (s kosom crtom na kraju).
- **404 na podacima** (`data/meta.json` i sl.): podaci nisu commitani u `web/public/data` ili nisu pushani na `main`.
- **Deploy ne kreće**: provjeri da je Source = GitHub Actions i da promjena dira `web/**`; inače pokreni workflow ručno.
