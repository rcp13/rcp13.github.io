# rcp13.github.io

Rhydham Patel's personal site: the things he builds, shown in the way that suits each one.
Some run live in the page, some will get a story page, some a case study.

It is a static site built with [Astro](https://astro.build) and published with GitHub Pages.

## What is here

| Path | What it is |
|---|---|
| `src/pages/` | The pages: home, about, and one page per project under `work/`. `work/mems-actuators.astro` carries its own live figures: the pull-in model, the two COMSOL sweeps, the mask, the profilometer scans and the measured sweep, and the lab micrographs in `src/assets/mems-micrographs/` |
| `src/layouts/Base.astro` | The frame every page shares: head, header, footer, theme switch |
| `src/components/` | Header, footer, the icon loader (Phosphor icons) and `ThemedImage`, which shows a picture's light or dark capture to match the theme |
| `src/styles/global.css` | All the styling, in the locked look of 2026-11-26: soft white paper in light mode and Midnight in dark, Cormorant Garamond headings, STIX text, Archivo labels and controls, ink pills. Colours and fonts are tokens at the top, for light and dark. The explainers use the same tokens and type |
| `public/fonts/` | Cormorant Garamond, served from the site itself |
| `src/data/mems-mask.json` | The mask geometry the MEMS page draws. `python scripts/mems-mask-data.py path/to/layouts.GDS` writes it from the GDS layout file (it needs `gdstk`, which the build does not). The GDS file stays out of this repo |
| `src/data/mems-profiles.json` | The stylus profilometer traces the MEMS page plots. `python scripts/mems-profile-data.py path/to/scan-folder` writes it from the lab's `.csv` files |
| `src/assets/` | Screenshots of the real projects, used as pictures on the site. Each has a light capture and a `-dark` one. `node scripts/retake-pictures.mjs <preview URL>` retakes them all after a change of look (it needs Playwright, which the build does not) |
| `public/work/sir-model/live/` | The SIR explainer, running as it is |
| `explainers/` | The source of explainers written for this site. `fiber-sensor/` is the fiber optic level sensor, `supercapacitor/` the coin cell supercapacitors, `nanopure/` the solar water purification design project and `photonic-circuit/` the simulated Bragg grating and Mach-Zehnder circuit |
| `public/work/fiber-sensor/live/` | The built sensor explainer and the report's photographs, each at full size and at 800 px wide |
| `public/work/supercapacitor/live/` | The built supercapacitor explainer |
| `public/work/nanopure/live/` | The built NanoPure explainer and the report's photographs, each at full size and at 800 px wide |
| `public/work/photonic-circuit/live/` | The built photonic circuit explainer |
| `scripts/` | Makes the live copies from their originals (see below) |
| `.github/workflows/deploy.yml` | Builds and publishes the site when `main` changes |

## Working on it

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

`npm run dev` serves the site at the address it prints. `npm run build` writes the finished site to `dist/`.

## Updating the live copies

The original of the SIR explainer lives outside this repo. This makes a fresh showcase copy
from it:

```bash
node scripts/build-demos.mjs --sir "path/to/SIR Model for Predicting Disease Spread.html"
```

- The SIR copy is the page as it is, with a thin "back to the site" strip added and a dated
  line under the author note.
- The Personal App demo is not published at the moment. The script can still build it with
  `--app path/to/personal-app.html`, from the sample content in
  `scripts/personal-app-demo-seed.js`.

## Explainers written here

The fiber optic sensor explainer is authored in this repo, in `explainers/fiber-sensor/`:
`source.html` holds the report's text and the figure markup, `extra.css` its own styles and
`app.js` the code that makes the figures live. `explainers/explainer-base.css` is the look all
explainers share, taken from the SIR explainer and set in the locked colours, and
`explainers/explainer-type.css` is the locked type on top of it. The SIR copy takes the same
colours and type when `scripts/build-demos.mjs --sir` builds it from the original. After changing any of them, rebuild the page:

```bash
node scripts/build-explainers.mjs
```

The supercapacitor explainer, in `explainers/supercapacitor/`, has a fourth file, `data.js`: the
recorded scans and cycling data its figures plot. The build puts it in ahead of `app.js`. It is
made from the lab's own data files, which are not in this repo (it needs `openpyxl` and `xlrd`):

```bash
python3 scripts/supercap-data.py "path/to/NE455D"
```

The NanoPure explainer, in `explainers/nanopure/`, is built the same way. Its `data.js` holds the
readings from the project's test data workbook, and its photographs are taken out of the final
report with their metadata removed. Neither source file is in this repo, and neither path is
written into it (the scripts need `openpyxl`, Pillow and poppler's `pdfimages`):

```bash
python3 scripts/nanopure-data.py "path/to/test-data.xlsx"
python3 scripts/nanopure-pictures.py "path/to/final-report.pdf"
```

The photonic circuit explainer, in `explainers/photonic-circuit/`, has a `data.js` too: the
simulated spectra its figures plot. The grating curves are the simulation's output, run again from
the same unit cell model at the same wavelengths and temperatures and checked against the figures
the simulation script saved. The output of the whole circuit is traced from the saved figure. The
script that makes this file reads the licensed library's model data, so it is kept with the
project's private files and not in this repo. Nothing from the PDK or the library is here.

## Publishing

One-time setup: in the repo on GitHub, open Settings, then Pages, and set Source to
"GitHub Actions". After that, every change merged to `main` is built and published by
`.github/workflows/deploy.yml`.

## Rules for what goes in this repo

This repo is public. Only showcase copies with made-up or already-public content belong here:
no job applications, no finances, no real journal entries, no phone number or street address.
