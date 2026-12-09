# BajsUI

Static, no-backend dashboard for Zagreb bike-share (Bajs/Nextbike) station availability.
Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 + shadcn/ui (Base UI) + maplibre-gl + Recharts.
UI language: Croatian. Version is read from `package.json` at build time.

## Run

```bash
npm ci
npm run dev        # dev server
npm run build      # tsc -b && vite build  -> dist/
npm run preview    # serve the production build
npm run typecheck  # tsc -b --noEmit
npm run lint       # eslint .
npm test           # vitest run (jsdom, maplibre-gl mocked)
```

## Data

The app reads static JSON from `public/data/` (fetched relative to `import.meta.env.BASE_URL`):
`meta.json`, `stations.json`, `stations/<id>.json`. They are produced from the SQLite database by
the Python exporter in the repository root:

```bash
python -m data_monitoring export-dashboard   # writes web/public/data by default
```

The format is described in `docs/data-contract.md`. Every file is validated at runtime in
`src/lib/data.ts`; unit tests use small hand-made fixtures in `src/test-fixtures/` only.

## Live state

The current state of each station (bikes, free spaces, maintenance flag) is read live from the public
Bajs feed, `https://maps.nextbike.net/maps/nextbike-live.json?domains=hd`, straight from the browser
(`src/lib/live.ts`, `src/hooks/use-live.ts`): once on load, then every 60 s while the tab is visible, with
an 8 s timeout and exponential back-off (up to 5 min) after failures. Only `station.latest` is replaced;
all statistics, profiles, history and the city chart stay from the exported data. The parsing rules mirror
`src/data_monitoring/collectors/bajs.py`. While live data is missing or failing the app shows the collected
snapshot and labels it as such. The visitor's IP address is visible to maps.nextbike.net. The e2e fixture
(`e2e/fixtures.ts`) aborts the feed for every test; specs that need a feed register their own route.

## End-to-end tests

`npm run e2e` builds the app, serves it with `vite preview` and runs the Playwright specs in `e2e/`
(app flows plus axe-core WCAG 2 A/AA scans in light and dark, desktop and mobile). Install the browser
once with `npx playwright install chromium`, or point `E2E_CHROME_PATH` at an installed Chrome.
CI runs them in the separate `e2e` job.

## Deployment (GitHub Pages)

Vite `base` is `./` and routing is hash-based (`#/view/<name>`, `#/station/<id>`), so the `dist/`
folder works under any sub-path without server rewrites. The only external requests are the
basemap tiles:

- Default basemap: Esri World Imagery raster tiles (no API key) with Esri reference label overlays
  (World_Boundaries_and_Places, World_Transportation), built in code in `src/lib/basemap.ts`.
  Visible attribution: "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community ·
  Labels © Esri, HERE, Garmin, © OpenStreetMap contributors". (CARTO's `dark_only_labels` raster
  tiles now return an "API KEY REQUIRED" watermark, so they are not used.)
- Optional "Karta" basemap: CARTO Positron / Dark Matter vector styles (follows the light/dark theme).
- The choice is stored in `localStorage` (`bajsui.basemap`); satellite is the default.
- Check Esri's and CARTO's terms of use before a public deployment (not reviewed here).

## Layout

- `src/lib` – pure logic: data validation, status, stats, search, formatting, routing, theme, favorites
- `src/hooks` – React bindings for the above
- `src/components` – UI (`ui/` = shadcn components); map and charts are lazy-loaded chunks
