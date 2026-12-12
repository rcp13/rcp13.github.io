// Builds each explainer in explainers/ into one self-contained page under public/work/<name>/live/.
//
//   node scripts/build-explainers.mjs
//
// An explainer is three files: source.html (the report's text and the figure markup), extra.css
// (what it adds to the shared look) and app.js (the code that makes its figures live). It can
// also have a data.js, the recorded data its figures plot, which goes in ahead of app.js.
// explainers/explainer-base.css is the look they all share, taken from the SIR explainer, and
// explainers/explainer-type.css sets the locked type on top of it.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'explainers');
const base = readFileSync(join(dir, 'explainer-base.css'), 'utf8').trim() + '\n' + readFileSync(join(dir, 'explainer-type.css'), 'utf8');

for (const name of readdirSync(dir)) {
  const src = join(dir, name, 'source.html');
  if (!existsSync(src)) continue;
  const data = join(dir, name, 'data.js');
  const js = (existsSync(data) ? readFileSync(data, 'utf8').trim() + '\n' : '') + readFileSync(join(dir, name, 'app.js'), 'utf8');
  const fill = { BASE_CSS: base, EXTRA_CSS: readFileSync(join(dir, name, 'extra.css'), 'utf8'), JS: js };
  let html = readFileSync(src, 'utf8');
  for (const key of Object.keys(fill)) {
    if (!html.includes(`{{${key}}}`)) throw new Error(`${name}: source.html has no {{${key}}} marker`);
    html = html.replace(`{{${key}}}`, () => fill[key].trim());
  }
  const out = join(root, 'public/work', name, 'live/index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`wrote public/work/${name}/live/index.html (${Math.round(html.length / 1024)} KB)`);
}
