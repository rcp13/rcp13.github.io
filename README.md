# rcp13.github.io

Rhydham Patel's personal site: the things he builds, shown in the way that suits each one.
Some run live in the page, some will get a story page, some a case study.

It is a static site built with [Astro](https://astro.build) and published with GitHub Pages.

## What is here

| Path | What it is |
|---|---|
| `src/pages/` | The pages: home, about, and one page per project under `work/` |
| `src/layouts/Base.astro` | The frame every page shares: head, header, footer, theme switch |
| `src/components/` | Header, footer and the icon loader (Phosphor icons) |
| `src/styles/global.css` | All the styling, in the look of the SIR explainer (cool paper, Archivo headings, STIX text, mono labels, ink pills). Colours and fonts are tokens at the top, for light and dark |
| `src/assets/` | Screenshots of the real projects, used as pictures on the site |
| `public/work/sir-model/live/` | The SIR explainer, running as it is |
| `public/work/personal-app/app/` | The Personal App demo build, with made-up sample content |
| `scripts/` | Makes the two live copies from their originals (see below) |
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

The originals of the SIR explainer and Personal App live outside this repo. This makes fresh
showcase copies from them:

```bash
node scripts/build-demos.mjs --sir "path/to/SIR Model for Predicting Disease Spread.html" --app path/to/personal-app.html
```

- The SIR copy is the page as it is, with a thin "back to the site" strip added.
- The Personal App copy is a demo build. It uses its own database name
  (`personal-app-demo`) and fills itself with the sample content in
  `scripts/personal-app-demo-seed.js` the first time it opens. Opening it with `?reset`
  clears the demo and writes the samples again.

## Publishing

One-time setup: in the repo on GitHub, open Settings, then Pages, and set Source to
"GitHub Actions". After that, every change merged to `main` is built and published by
`.github/workflows/deploy.yml`.

## Rules for what goes in this repo

This repo is public. Only showcase copies with made-up or already-public content belong here:
no job applications, no finances, no real journal entries, no phone number or street address.
