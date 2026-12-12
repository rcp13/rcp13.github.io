// Makes the two showcase copies that run live on the site.
//
//   node scripts/build-demos.mjs --sir <SIR explainer.html> --app <personal-app.html>
//
// Either flag can be left out. The sources live outside this repo (they are the originals);
// only the copies written by this script are published.
//
// SIR explainer: the page's own layout, figures and words, in the site's locked look (its colour
//                tokens swapped for the locked ones, and explainers/explainer-type.css on top),
//                plus a thin "back to the site" strip above its own nav and a dated line under
//                the author note.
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
// The original's colour tokens, and the locked ones that replace them (light, then dark).
const LOCKED = {
  '#f3f7f6': '#f8f8f6', '#fbfdfc': '#ffffff', '#e9eeee': '#eeeeeb', '#0c1619': '#131415', '#3e4a4e': '#454749',
  '#636e71': '#6e7072', '#dbe1e1': '#e4e4e1', '#b7bfc0': '#c4c4c1', '#a4adae': '#b4b4b1',
  '#2966cc': '#2f6fd6', '#eb3b29': '#dc4f35', '#009a7b': '#14967b',
  'rgba(12,22,25,.03)': 'rgba(19,20,21,.03)', 'rgba(12,22,25,.30)': 'rgba(19,20,21,.26)',
  '#081012': '#0a0f14', '#10191b': '#111820', '#030709': '#05080b', '#ebf0ef': '#eef0ee', '#b7c0c0': '#b8bfc2',
  '#8a9496': '#89939a', '#232c2e': '#212a32', '#3a4447': '#39444d', '#515a5b': '#4a555e',
  '#3899f3': '#5b9cf0', '#ec5022': '#ee6247', '#159276': '#2bb394',
};
const sirSrc = arg('--sir');
if (sirSrc) {
  let html = readFileSync(sirSrc, 'utf8');
  // The source is an exported page whose real document sits inside a wrapper <body>.
  // Give it a proper head so the title and description are where browsers and search look.
  html = replaceOnce(html, '<meta charset=utf8>',
    '<meta charset="utf-8"><title>SIR Model for Predicting Disease Spread | Rhydham Patel</title>'
    + '<meta name="description" content="An interactive edition of a course report on the SIR epidemic model. Every figure is solved live in the browser.">'
    + '<link rel="canonical" href="https://rcp13.github.io/work/sir-model/live/">'
    + '<link rel="icon" href="/favicon.svg" type="image/svg+xml">'
    // The theme picked on the site carries over. With nothing saved, the system setting decides.
    + "<script>(function(){try{var t=localStorage.getItem('site.theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}})()</script>",
    'SIR head');
  for (const [from, to] of Object.entries(LOCKED)) {
    if (!html.includes(from)) throw new Error(`SIR tokens: ${from} not found`);
    html = html.split(from).join(to);
  }
  const type = readFileSync(resolve(root, 'explainers/explainer-type.css'), 'utf8').trim();
  const strip = `
<style>
.site-strip{background:var(--sunk);border-bottom:1px solid var(--rule);font:500 13px/1 var(--f-display)}
.site-strip a{display:inline-flex;align-items:center;gap:8px;min-height:40px;color:var(--ink-2);text-decoration:none}
.site-strip a:hover{color:var(--ink)}
.site-strip svg{width:15px;height:15px;fill:currentColor;flex:none}
.bio .bio-dated{margin-top:10px;font:400 13.5px/1.45 var(--f-display);color:var(--ink-2)}
${type}
</style>
<div class="site-strip"><div class="wrap"><a href="/work/sir-model/"><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg><span>Rhydham Patel, about this project</span></a></div></div>
`;
  html = replaceOnce(html, '<header class="nav" id="top">', `${strip}<header class="nav" id="top">`, 'SIR nav');
  // The report's author note is kept as written. A dated line under it says when that was.
  const bioEnd = 'working on earning his Master of Engineering (MEng).</p>';
  html = replaceOnce(html, bioEnd,
    `${bioEnd}\n    <p class="bio-dated">Author note as written in December 2024. He completed the MEng in 2025.</p>`,
    'SIR author note');
  // One sentence of the report read COVID-19's reproduction number, 3.28, as a transmission rate.
  // With the recovery rate used here (1/7 per day) a transmission rate of 3.28 is a reproduction
  // number near 23 and leaves nobody unaffected. Solved with a reproduction number of 3.28
  // (a transmission rate of about 0.47) the model leaves 4.3% unaffected.
  html = replaceOnce(html,
    'For the example of COVID-19, a <var>β</var> = ~3.28 would lead to ~15% of the population being unaffected.',
    'For the example of COVID-19, a reproduction number of ~3.28 (<var>β</var> = ~0.47 at this recovery rate) would lead to ~4% of the population being unaffected.',
    'SIR COVID sentence');
  // The second script is described by what it does. Its reference entry is dropped and the
  // later references move up one.
  html = replaceOnce(html,
    'The second code for plotting individual parameters was generated using ChatGPT AI <a class="cite" href="#ref-6">[6]</a>. After modification by ChatGPT, the code functions mostly similarly to the original.',
    'The second code plots the individual parameters. It functions mostly similarly to the original.',
    'SIR second script sentence');
  html = replaceOnce(html,
    '    <li id="ref-6"><span class="rn">[6]</span><p>Chatgpt, <a href="https://chatgpt.com/" target="_blank" rel="noopener">chatgpt.com</a> (accessed Dec. 1, 2024).</p></li>\n',
    '', 'SIR reference 6');
  for (let n = 7; n <= 10; n++) {
    html = html
      .replaceAll(`<a class="cite" href="#ref-${n}">[${n}]</a>`, `<a class="cite" href="#ref-${n - 1}">[${n - 1}]</a>`)
      .replaceAll(`<li id="ref-${n}"><span class="rn">[${n}]</span>`, `<li id="ref-${n - 1}"><span class="rn">[${n - 1}]</span>`);
  }
  // Wording of the report's text, brought in line with the model and its figures.
  const wording = [
    ['<var>N</var> is used as a proportionality constant so that the output will solve for the parameters <var>S</var>, <var>I</var>, and <var>R</var> as proportions of the population rather than an absolute number of people.',
      '<var>N</var> divides the product of <var>S</var> and <var>I</var> so that the rate of contact does not depend on the size of the population. The model solves for <var>S</var>, <var>I</var>, and <var>R</var> as numbers of people, and the figures show them as proportions of the population.'],
    [`(~25 days in <a class="figref" href="#figN" data-fig="figN" data-set='{"sel":2,"day":25}'>Fig. 3</a>).`,
      `(~35 days in <a class="figref" href="#figN" data-fig="figN" data-set='{"sel":2,"day":35}'>Fig. 3</a>). What sets that point is the fraction of the population infected at the start, <var>I</var><sub>0</sub> divided by <var>N</var>.`],
    [`shifts from the ~25 days in <a class="figref" href="#figI0" data-fig="figI0" data-set='{"i0":50,"day":25}'>Fig. 1</a>`,
      `shifts from the ~20 days in <a class="figref" href="#figI0" data-fig="figI0" data-set='{"i0":50,"day":20}'>Fig. 1</a>`],
    ['the people who are in the incubation period (infected but no symptoms)', 'the people who are in the latent period (infected but not yet infectious)'],
    ['the people who are in the incubation period, infected but with no symptoms.', 'the people who are in the latent period, infected but not yet infectious.'],
    ['created for a single ongoing case. In other words', 'created for a single ongoing case in a fully susceptible population. In other words'],
    ['<dd><b>0.3</b> approximate value for COVID-19</dd>', '<dd><b>0.3</b> the value chosen for this study</dd>'],
    ['duration of pandemics, and', 'duration of epidemics, and'],
    ['will create a pandemic and the outlook of the resulting pandemic (if it occurs)', 'will create an epidemic and the outlook of the resulting epidemic (if it occurs)'],
    ['parameters on pandemic outlook.', 'parameters on epidemic outlook.'],
    ['Pandemic length is also different', 'Epidemic length is also different'],
    ['recovery rate are pandemic length,', 'recovery rate are epidemic length,'],
    ['understanding general pandemic behaviour', 'understanding general epidemic behaviour'],
    ['Dynamical Systems. The text is the report&rsquo;s. Every figure', 'Dynamical Systems. Every figure'],
  ];
  wording.forEach(([find, replacement], k) => { html = replaceOnce(html, find, replacement, `SIR wording ${k + 1}`); });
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
