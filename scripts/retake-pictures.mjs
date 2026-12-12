// Retakes the pictures of the explainers and the MEMS page that the home and project pages show,
// once in light mode and once in dark (src/assets/<name>.png and <name>-dark.png).
//
//   npm run build && npx astro preview --port 4321 &
//   node scripts/retake-pictures.mjs http://127.0.0.1:4321
//
// Run it after a change to the look of an explainer or of the MEMS page header, then build again.
// It needs Playwright with Chromium, which is not a dependency of the site: the build never runs it.

import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:4321';
const out = resolve(dirname(fileURLToPath(import.meta.url)), '../src/assets');

const browser = await chromium.launch();
for (const scheme of ['light', 'dark']) {
  const file = (name) => `${out}/${name}${scheme === 'dark' ? '-dark' : ''}.png`;
  const open = async (path, width, height, hide = '.site-strip') => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: `${hide}{display:none!important}` });
    return page;
  };
  const setRange = (page, sel, value) => page.evaluate(([sel, value]) => {
    const el = document.querySelector(sel); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [sel, value]);
  const settle = (page) => page.waitForTimeout(700);

  // Sensor explainer: the opening at 4.0 cm of water, the ray figure and the results figure.
  let page = await open('/work/fiber-sensor/live/', 1440, 810);
  await setRange(page, '#hero-t', 8); await settle(page);
  await page.screenshot({ path: file('fiber-top') });
  await page.close();
  page = await open('/work/fiber-sensor/live/', 1440, 1000, '.site-strip,.nav');
  await page.locator('#fig2').scrollIntoViewIfNeeded(); await settle(page);
  await page.locator('#fig2').screenshot({ path: file('fiber-tir') });
  await page.locator('#fig8').scrollIntoViewIfNeeded(); await settle(page);
  const plot = await page.locator('#f8-plot').boundingBox();
  await page.mouse.move(plot.x + plot.width * 0.365, plot.y + plot.height * 0.45); await settle(page); // the 2.0 cm reading
  await page.locator('#fig8').screenshot({ path: file('fiber-results') });
  await page.close();

  // SIR explainer: the opening on day 45, the dot figure on its own, and the simulation section.
  page = await open('/work/sir-model/live/', 1440, 810);
  await setRange(page, '#hero-t', 45); await settle(page);
  await page.screenshot({ path: file('sir-top') });
  const hero = await page.locator('#hero').boundingBox(); const pad = 24;
  await page.screenshot({ path: file('sir-dots'), clip: { x: hero.x - pad, y: hero.y - pad, width: hero.width + 2 * pad, height: hero.height + 2 * pad } });
  await page.close();
  page = await open('/work/sir-model/live/', 1440, 800, '.site-strip,.nav');
  await page.evaluate(() => { const el = document.querySelector('#simulation'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 110); });
  await settle(page);
  await page.screenshot({ path: file('sir-simulation') });
  await page.close();

  // Supercapacitor explainer: the opening with the cell fully charged, the CV figure on the
  // coin cells of both weeks at 100 mV/s, and the cycling figure on Rs for every cycle.
  page = await open('/work/supercapacitor/live/', 1440, 810);
  await setRange(page, '#hero-t', 20); await settle(page);
  await page.screenshot({ path: file('supercap-top') });
  await page.close();
  page = await open('/work/supercapacitor/live/', 1440, 1000, '.site-strip,.nav');
  const pick = async (name, value) => { await page.locator(`input[name="${name}"][value="${value}"]`).check({ force: true }); };
  await page.locator('#fig2').scrollIntoViewIfNeeded();
  await pick('f2-setup', 'cell'); await pick('f2-week', 'both'); await pick('f2-rate', '100'); await settle(page);
  await page.locator('#fig2').screenshot({ path: file('supercap-cv') });
  await page.locator('#tab4').scrollIntoViewIfNeeded();
  await pick('t4-view', 'all'); await pick('t4-metric', 'rs'); await settle(page);
  await page.locator('#tab4').screenshot({ path: file('supercap-cycling') });
  await page.close();

  // NanoPure explainer: the opening after ten minutes in the sun, the cross-section of one
  // membrane in the device, and the production figure scaled to twenty membranes.
  page = await open('/work/nanopure/live/', 1440, 810);
  await setRange(page, '#hero-t', 10); await settle(page);
  await page.screenshot({ path: file('nanopure-top') });
  await page.close();
  page = await open('/work/nanopure/live/', 1440, 1000, '.site-strip,.nav');
  await page.locator('#fig2').scrollIntoViewIfNeeded(); await settle(page);
  await page.locator('#fig2').screenshot({ path: file('nanopure-cross') });
  await page.locator('#fig7').scrollIntoViewIfNeeded(); await settle(page);
  await page.locator('#fig7').screenshot({ path: file('nanopure-results') });
  await page.close();

  // Photonic circuit explainer: the opening at the reflection peak, the grating spectrum with
  // 200 unit cells, and the temperature sweep with 443 K picked out.
  page = await open('/work/photonic-circuit/live/', 1440, 810);
  await settle(page);
  await page.screenshot({ path: file('photonic-top') });
  await page.close();
  page = await open('/work/photonic-circuit/live/', 1440, 1000, '.site-strip,.nav');
  await page.locator('#fig2').scrollIntoViewIfNeeded(); await settle(page);
  await page.locator('#fig2').screenshot({ path: file('photonic-spectrum') });
  await page.locator('#fig5').scrollIntoViewIfNeeded();
  await page.locator('input[name="f5-temp"][value="5"]').check({ force: true }); await settle(page);
  await page.locator('#fig5').screenshot({ path: file('photonic-temperature') });
  await page.close();

  // MEMS page: its opening, with the title beside the live figure.
  page = await open('/work/mems-actuators/', 1440, 810, '.none');
  await settle(page);
  // Down to just above the row of facts, so no line of text is cut in half.
  const factsTop = await page.evaluate(() => document.querySelector('.fact-strip').getBoundingClientRect().top + window.scrollY);
  await page.screenshot({ path: file('mems-top'), clip: { x: 0, y: 0, width: 1440, height: Math.round(factsTop) - 14 } });
  await page.close();
  console.log(`${scheme}: 16 pictures`);
}
await browser.close();
