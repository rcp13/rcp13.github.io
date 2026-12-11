// Makes the two showcase copies that run live on the site.
//
//   node scripts/build-demos.mjs --sir <SIR explainer.html> --app <personal-app.html>
//
// Either flag can be left out. The sources live outside this repo (they are the originals);
// only the copies written by this script are published.
//
// SIR explainer: the page as it is, plus a thin "back to the site" strip above its own nav
//                and a dated line under the author note.
// Personal App:  a demo build. It uses its own database name, so it can never touch a real
//                install, and it fills itself with made-up sample content on first open.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };

function replaceOnce(text, find, replacement, what) {
  const count = text.split(find).length - 1;
  if (count !== 1) throw new Error(`${what}: expected one match, found ${count}`);
  return text.replace(find, () => replacement);
}
function write(rel, text) {
  const out = resolve(root, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  console.log(`wrote ${rel} (${Math.round(text.length / 1024)} KB)`);
}

/* ---------------- SIR explainer ---------------- */
const sirSrc = arg('--sir');
if (sirSrc) {
  let html = readFileSync(sirSrc, 'utf8');
  // The source is an exported page whose real document sits inside a wrapper <body>.
  // Give it a proper head so the title and description are where browsers and search look.
  html = replaceOnce(html, '<meta charset=utf8>',
    '<meta charset="utf-8"><title>SIR Model for Predicting Disease Spread | Rhydham Patel</title>'
    + '<meta name="description" content="An interactive edition of a course report on the SIR epidemic model. Every figure is solved live in the browser.">'
    + '<link rel="canonical" href="https://rcp13.github.io/work/sir-model/live/">'
    + '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    'SIR head');
  const strip = `
<style>
.site-strip{background:var(--sunk);border-bottom:1px solid var(--rule);font:500 13px/1 var(--f-display)}
.site-strip a{display:inline-flex;align-items:center;gap:8px;min-height:40px;color:var(--ink-2);text-decoration:none}
.site-strip a:hover{color:var(--ink)}
.site-strip svg{width:15px;height:15px;fill:currentColor;flex:none}
.bio .bio-dated{margin-top:10px;font:400 13.5px/1.45 var(--f-display);color:var(--ink-2)}
</style>
<div class="site-strip"><div class="wrap"><a href="/work/sir-model/"><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg><span>Rhydham Patel, about this project</span></a></div></div>
`;
  html = replaceOnce(html, '<header class="nav" id="top">', `${strip}<header class="nav" id="top">`, 'SIR nav');
  // The report's author note is kept as written. A dated line under it says when that was.
  const bioEnd = 'working on earning his Master of Engineering (MEng).</p>';
  html = replaceOnce(html, bioEnd,
    `${bioEnd}\n    <p class="bio-dated">Author note as written in December 2024. He completed the MEng in 2025.</p>`,
    'SIR author note');
  write('public/work/sir-model/live/index.html', html);
}

/* ---------------- Personal App demo ---------------- */
const appSrc = arg('--app');
if (appSrc) {
  let html = readFileSync(appSrc, 'utf8');
  html = replaceOnce(html, '<title>Personal App</title>',
    '<title>Personal App demo | Rhydham Patel</title>\n<meta name="robots" content="noindex">\n<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    'app title');
  // Its own database, so the demo and a real install never share data.
  html = replaceOnce(html, "indexedDB.open('personal-app', 3)", "indexedDB.open('personal-app-demo', 3)", 'app database name');
  const seed = readFileSync(resolve(root, 'scripts/personal-app-demo-seed.js'), 'utf8');
  html = replaceOnce(html, '\ninit();\n', `\n${seed}\ndemoSeed().then(init, init);\n`, 'app start');
  write('public/work/personal-app/app/index.html', html);
}

if (!sirSrc && !appSrc) console.log('Nothing to do. Pass --sir <file> and/or --app <file>.');
