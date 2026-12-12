(() => {
'use strict';

/* ------------------------------------------------------------------ helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const T = (parent, x, y, text, attrs) => {
  const e = S('text', Object.assign({ x, y }, attrs || {}), parent);
  e.textContent = text;
  return e;
};
const H = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduce.matches;
function setFill(input) {
  const min = +input.min, max = +input.max;
  input.style.setProperty('--fill', ((+input.value - min) / (max - min) * 100).toFixed(2) + '%');
}
const navH = () => { const n = $('.nav'); return n ? n.offsetHeight : 60; };
function bring(el, then) {
  if (!el) return;
  el.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'center' });
  setTimeout(() => {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    if (then) then();
  }, still() ? 0 : 520);
}
function ticks(min, max, n) {
  const step0 = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag, out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
const tickText = (v) => String(+v.toFixed(6));
const pathOf = (xs, ys, x, y, a = 0, b = xs.length - 1) => {
  let d = '';
  for (let k = a; k <= b; k++) d += (k === a ? 'M' : 'L') + x(xs[k]).toFixed(1) + ' ' + y(ys[k]).toFixed(1);
  return d;
};
// Redraws a plot when its box changes width.
function onResize(host, draw) {
  let w = 0;
  new ResizeObserver(() => { const now = host.clientWidth; if (now && Math.abs(now - w) > 1) { w = now; draw(); } }).observe(host);
  draw();
}
// The frame of a chart: grid, tick labels and axis titles. Returns the scales.
function frame(host, o) {
  host.textContent = '';
  const W = Math.max(280, host.clientWidth), Hh = Math.max(190, host.clientHeight);
  const m = Object.assign({ l: 50, r: 16, t: 14, b: 40 }, o.m || {});
  const svg = S('svg', { class: 'plot', viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img', 'aria-label': o.label }, host);
  const x = (v) => m.l + (v - o.x[0]) / (o.x[1] - o.x[0]) * (W - m.l - m.r);
  const y = (v) => m.t + (o.y[1] - v) / (o.y[1] - o.y[0]) * (Hh - m.t - m.b);
  const grid = S('g', { class: 'grid' }, svg);
  o.yt.forEach((v) => {
    S('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: v === o.y[0] ? 'base' : '' }, grid);
    T(svg, m.l - 8, y(v) + 4, o.yl ? o.yl(v) : tickText(v), { 'text-anchor': 'end' });
  });
  o.xt.forEach((v) => {
    S('line', { x1: x(v), x2: x(v), y1: m.t, y2: Hh - m.b }, grid);
    T(svg, x(v), Hh - m.b + 16, tickText(v), { 'text-anchor': 'middle' });
  });
  T(svg, (m.l + W - m.r) / 2, Hh - 5, o.xn, { 'text-anchor': 'middle' });
  const cy = m.t + (Hh - m.t - m.b) / 2;
  T(svg, 12, cy, o.yn, { 'text-anchor': 'middle', transform: `rotate(-90 12 ${cy})` });
  return { svg, x, y, m, W, Hh, vx: (px) => o.x[0] + (px - m.l) / (W - m.l - m.r) * (o.x[1] - o.x[0]) };
}
const segBind = (name, fn) => $$(`input[name="${name}"]`).forEach((r) => r.addEventListener('change', () => fn(r.value)));
const segSet = (name, v) => $$(`input[name="${name}"]`).forEach((r) => { r.checked = r.value === String(v); });
const row = (host, dt, dd, cls) => { const d = H('div', cls || ''); d.appendChild(H('dt', '', dt)); d.appendChild(H('dd', '', dd)); host.appendChild(d); return d; };

/* ------------------------------------------------------------------ the simulation's output
   DATA comes from data.js: the reflection and transmission of the grating at 300 K for 200 and for
   350 unit cells, its reflection at the six sweep temperatures, and the output of the whole
   circuit. Powers are fractions from 0 to 1, every 0.1 nm from 1500 nm to 1580 nm. */
const D = DATA, N = D.wl.n;
const XS = Array.from({ length: N }, (_, i) => +(D.wl.from + i * D.wl.step).toFixed(1));
const dec = (a) => a.map((v) => v / 10000);
const WBG = {}, MZI = {};
[200, 350].forEach((n) => {
  const w = D.wbg['c' + n], z = D.mzi['c' + n];
  WBG[n] = { r: dec(w.r), t: dec(w.t), stats: w.stats, nulls: w.nulls };
  MZI[n] = { t: dec(z.t), ripple: z.ripple, ratio: z.ratio, tOut: z.tOut };
});
const TEMP = { T: D.temp.T, r: D.temp.r.map(dec), peak: D.temp.peak, peakR: D.temp.peakR, slope: D.temp.slope, icpt: D.temp.icpt, resid: D.temp.resid };
const idx = (nm) => clamp(Math.round((nm - D.wl.from) / D.wl.step), 0, N - 1);
const PERIOD = 0.325, CONNECT = 10, YBRANCH = 14.8, ARM = 200;   // micrometres, from the script
const pct = (v) => (v * 100).toFixed(1) + '%';
const figs = {};

// A crosshair that reads the curves of a plot at one wavelength.
function crosshair(f, series, lo, hi, show, hide) {
  const g = S('g', { class: 'cross' }, f.svg);
  const v = S('line', { class: 'v', y1: f.m.t, y2: f.Hh - f.m.b }, g);
  const dots = series.map((s) => S('circle', { class: 'pt ' + s.cls, r: 4.5 }, g));
  g.style.display = 'none';
  const pick = (e) => {
    const r = f.svg.getBoundingClientRect(), i = clamp(idx(f.vx((e.clientX - r.left) / r.width * f.W)), lo, hi);
    g.style.display = '';
    v.setAttribute('x1', f.x(XS[i])); v.setAttribute('x2', f.x(XS[i]));
    dots.forEach((d, k) => { d.setAttribute('cx', f.x(XS[i])); d.setAttribute('cy', f.y(series[k].ys[i])); });
    show(i);
  };
  f.svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });
  f.svg.addEventListener('pointerdown', pick);
  f.svg.addEventListener('pointerleave', () => { g.style.display = 'none'; hide(); });
}

/* ------------------------------------------------------------------ hero: one wavelength through the circuit
   The drawing is an illustration. The two readings are the simulation at 300 K with 200 unit cells:
   the reflection of the grating and the transmission of the whole circuit. */
function heroFig() {
  const svg = $('#hero-svg'), R = WBG[200].r, Tw = WBG[200].t, O = MZI[200].t;
  const Y = 116, UP = Y - 30, DN = Y + 30;
  const arm = (ya) => `M214 ${Y}C232 ${Y} 232 ${ya} 250 ${ya}H380C398 ${ya} 398 ${Y} 416 ${Y}`;
  S('path', { class: 'h-wg', d: `M16 ${Y}H214${arm(UP)}${arm(DN)}M416 ${Y}H440` }, svg);
  for (let x = 74; x <= 187; x += 5.6) S('line', { class: 'h-tooth', x1: x, x2: x, y1: Y - 10, y2: Y + 10 }, svg);

  // the light: in, through the grating and the two arms, out, and back from the grating
  S('path', { class: 'h-light in', d: `M16 ${Y}H66`, 'stroke-width': 4 }, svg);
  S('path', { class: 'h-head in', d: `M60 ${Y - 6}L71 ${Y}L60 ${Y + 6}Z` }, svg);
  const thru = S('path', { class: 'h-light thru', d: `M72 ${Y}H214` }, svg);
  const arms = [UP, DN].map((ya) => S('path', { class: 'h-light thru', d: arm(ya) }, svg));
  const outL = S('path', { class: 'h-light out', d: `M416 ${Y}H434` }, svg);
  const outH = S('path', { class: 'h-head out', d: `M430 ${Y - 6}L441 ${Y}L430 ${Y + 6}Z` }, svg);
  const refl = S('path', { class: 'h-light refl', d: `M170 ${Y - 18}C146 ${Y - 58} 78 ${Y - 58} 50 ${Y - 24}` }, svg);
  const reflH = S('path', { class: 'h-head refl', d: 'M-7 -5L5 0L-7 5Z', transform: `translate(48 ${Y - 21}) rotate(128)` }, svg);

  T(svg, 16, Y + 26, 'in', { class: 'h-sub' });
  T(svg, 440, Y + 26, 'out', { class: 'h-sub', 'text-anchor': 'end' });
  const tRefl = T(svg, 110, Y - 62, '', { class: 't-refl h-num', 'text-anchor': 'middle' });
  const tOut = T(svg, 440, Y - 16, '', { class: 't-out h-num', 'text-anchor': 'end' });
  T(svg, 130, Y + 58, 'Bragg grating', { 'text-anchor': 'middle' });
  T(svg, 130, Y + 73, '200 unit cells, 65 µm', { class: 'h-sub', 'text-anchor': 'middle' });
  T(svg, 315, Y + 58, 'Mach-Zehnder interferometer', { 'text-anchor': 'middle' });
  T(svg, 315, Y + 73, 'two Y-branches, two arms of 200 µm', { class: 'h-sub', 'text-anchor': 'middle' });
  S('path', { class: 'h-brace', d: `M72 ${Y + 40}v5H188v-5M216 ${Y + 40}v5H414v-5` }, svg);

  const oWl = $('#hero-wl'), oR = $('#hero-r'), oO = $('#hero-o');
  const input = $('#hero-t'), track = $('#figH .scrub-track'), head = $('#figH .scrub-head'), mini = $('#hero-mini'), play = $('#hero-play');
  mini.setAttribute('viewBox', '0 0 120 50');
  mini.setAttribute('preserveAspectRatio', 'none');
  const mx = (nm) => (nm - 1500) / 80 * 120, my = (v) => 46 - v * 44;
  S('path', { class: 'mini-o', 'vector-effect': 'non-scaling-stroke', d: pathOf(XS, O, mx, my) }, mini);
  S('path', { class: 'mini-r', 'vector-effect': 'non-scaling-stroke', d: pathOf(XS, R, mx, my) }, mini);

  const START = idx(WBG[200].stats.peakWl);
  let at = -1;
  const light = (el, v, w) => { el.style.opacity = (0.07 + 0.93 * Math.min(1, v)).toFixed(3); if (w) el.setAttribute('stroke-width', (1.2 + w * v).toFixed(2)); };
  const render = () => {
    const i = at;
    oWl.textContent = XS[i].toFixed(1);
    oR.textContent = pct(R[i]);
    oO.textContent = pct(O[i]);
    input.value = i;
    head.style.left = (i / (N - 1) * 100) + '%';
    light(refl, R[i], 5.5); light(reflH, R[i]);
    light(thru, Tw[i] / 0.7, 5.5 * 0.7);
    arms.forEach((a) => light(a, Tw[i] / 0.7, 2.8 * 0.7));
    light(outL, O[i] / 0.65, 5.5 * 0.65); light(outH, O[i] / 0.65);
    tRefl.textContent = 'reflected ' + pct(R[i]);
    tOut.textContent = pct(O[i]);
  };
  const setAt = (i) => { const v = clamp(Math.round(i), 0, N - 1); if (v !== at) { at = v; render(); } };
  setAt(START);

  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; play.dataset.on = '0'; play.setAttribute('aria-label', 'Sweep the wavelength'); };
  const start = () => {
    if (still()) { setAt(START); return; }
    if (at >= N - 1) setAt(0);
    play.dataset.on = '1';
    play.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { if (at >= N - 1) stop(); else setAt(at + 3); }, 30);
  };
  play.addEventListener('click', () => (timer ? stop() : start()));
  input.addEventListener('input', () => { stop(); setAt(+input.value); });
  const fromPointer = (e) => { const r = track.getBoundingClientRect(); setAt(clamp((e.clientX - r.left) / r.width, 0, 1) * (N - 1)); };
  track.addEventListener('pointerdown', (e) => { stop(); track.setPointerCapture(e.pointerId); fromPointer(e); input.focus({ preventScroll: true }); });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) fromPointer(e); });

  figs.figH = { el: $('#figH'), set(o) { stop(); if (o.play) { setAt(0); start(); } } };
}

/* ------------------------------------------------------------------ Fig. 1: the layout, from the script's dimensions */
function layoutFig() {
  const host = $('#f1-layout'), cellHost = $('#f1-cell'), budget = $('#f1-budget');
  let cells = 200;
  const draw = () => {
    const G = cells * PERIOD, total = G + CONNECT + 2 * YBRANCH + ARM;
    // the whole circuit, to scale along its length
    host.textContent = '';
    const W = Math.max(280, host.clientWidth), Hh = 112, L = 12, Rr = 14, MAX = 360;
    const svg = S('svg', { class: 'lay', viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img', 'aria-label': `The circuit to scale along its length: a grating of ${G.toFixed(2)} micrometres, a connection of 10, a Y-branch of 14.8, two arms of 200 and a second Y-branch of 14.8, ${total.toFixed(2)} micrometres in all.` }, host);
    const x = (um) => L + um / MAX * (W - L - Rr), yc = 50, gap = 7;
    const ax = S('g', { class: 'axis' }, svg);
    S('line', { x1: x(0), x2: x(MAX), y1: 84, y2: 84 }, ax);
    for (let v = 0; v <= MAX; v += 50) { S('line', { x1: x(v), x2: x(v), y1: 84, y2: 89 }, ax); T(ax, x(v), 102, v === 350 ? '350 µm' : String(v), { 'text-anchor': 'middle' }); }
    const a = G, b = G + CONNECT, c = b + YBRANCH, d = c + ARM, e = d + YBRANCH;
    [0, a, b, c, d, e].forEach((v) => S('line', { class: 'seg-mark dash', x1: x(v), x2: x(v), y1: 28, y2: 84 }, svg));
    S('path', { class: 'wg', d: `M${x(0)} ${yc}H${x(b)}` }, svg);
    S('path', { class: 'wg g-teeth', d: `M${x(0)} ${yc}H${x(a)}` }, svg);
    [-gap, gap].forEach((dy) => S('path', { class: 'wg', d: `M${x(b)} ${yc}L${x(c)} ${yc + dy}H${x(d)}L${x(e)} ${yc}` }, svg));
    T(svg, x(a / 2), 22, 'Grating', { 'text-anchor': 'middle' });
    T(svg, x((c + d) / 2), 22, 'Two arms', { 'text-anchor': 'middle' });
    T(svg, x(0) + 4, 72, 'in', { class: 'port' });
    T(svg, x(e) - 4, 72, 'out', { class: 'port', 'text-anchor': 'end' });

    // three unit cells, enlarged, to scale in both directions
    cellHost.textContent = '';
    const P = clamp((W - 196) / 3, 38, 66), sc = P / 325, hN = 412 * sc, hW = 588 * sc, x0 = W < 420 ? 44 : 58, yc2 = 74, Hc = 150;
    const cs = S('svg', { class: 'lay', viewBox: `0 0 ${W} ${Hc}`, width: W, height: Hc, role: 'img', 'aria-label': 'Three unit cells of the grating, enlarged. Each cell is 325 nanometres long: a section 412 nanometres wide with a block 588 nanometres wide and 65 nanometres long at its centre.' }, cellHost);
    S('rect', { class: 'si', x: x0 - 26, y: yc2 - hN / 2, width: 3 * P + 52, height: hN }, cs);
    for (let k = 0; k < 3; k++) S('rect', { class: 'si wide', x: x0 + k * P + 130 * sc, y: yc2 - hW / 2, width: 65 * sc, height: hW }, cs);
    const yb = yc2 + hW / 2 + 9;
    S('path', { class: 'dimline', d: `M${x0} ${yb}v6H${x0 + P}v-6` }, cs);
    T(cs, Math.max(x0 + P / 2, 58), yb + 20, 'one cell, 325 nm', { class: 'num', 'text-anchor': 'middle' });
    const xw = x0 + 2 * P + 130 * sc;
    S('path', { class: 'dimline', d: `M${xw} ${yc2 - hW / 2 - 4}v-5H${xw + 65 * sc}v5` }, cs);
    T(cs, xw + 65 * sc / 2, yc2 - hW / 2 - 14, '65 nm', { class: 'num', 'text-anchor': 'middle' });
    const xr = x0 + 3 * P + 38;
    S('path', { class: 'dimline', d: `M${xr - 4} ${yc2 - hN / 2}H${xr + 2}V${yc2 + hN / 2}H${xr - 4}` }, cs);
    T(cs, xr + 8, yc2 - 3, '412 nm', { class: 'num' });
    T(cs, xr + 8, yc2 + 12, '0.5 − 0.088 µm', { class: 'dim' });
    T(cs, xr + 8, yc2 - hW / 2 + 6, 'block 588 nm', { class: 'num' });
    T(cs, xr + 8, yc2 - hW / 2 + 21, '0.5 + 0.088 µm', { class: 'dim' });
    T(cs, 4, yc2 + 4, 'light', { class: 'dim' });
    S('path', { class: 'dimline', d: `M${x0 - 46} ${yc2 + 12}h14m-4 -3l4 3l-4 3` }, cs);

    budget.textContent = '';
    row(budget, 'The length, piece by piece', '', 'head');
    row(budget, `Grating, ${cells} × 0.325 µm`, G.toFixed(2) + ' µm');
    row(budget, 'Connection to the first Y-branch', CONNECT.toFixed(2) + ' µm');
    row(budget, 'Y-branch, 2 × 7.4 µm', YBRANCH.toFixed(2) + ' µm');
    row(budget, 'Arms', ARM.toFixed(2) + ' µm');
    row(budget, 'Y-branch, 2 × 7.4 µm', YBRANCH.toFixed(2) + ' µm');
    row(budget, 'Total circuit length', total.toFixed(2) + ' µm', 'sum');
  };
  const render = () => { segSet('f1-cells', cells); draw(); };
  segBind('f1-cells', (v) => { cells = +v; render(); });
  onResize(host, render);
  figs.fig1 = { el: $('#fig1'), set(o) { if (o.reset) cells = 200; if (o.cells) cells = o.cells; render(); } };
}

/* ------------------------------------------------------------------ Figs. 2 and 3: the grating on its own */
function specFig() {
  const host = $('#f2-plot'), derived = $('#f2-derived'), reset = $('#f2-reset'), note = $('#f2-note');
  const lgT = $('#f2-lg-t'), lgR = $('#f2-lg-r');
  let cells = 200;
  const lost = (s) => 1 - s.tOut - s.rOut;

  const cmp = $('#f2-compare'), a = WBG[200].stats, b = WBG[350].stats;
  [['Peak reflection', a.peakR.toFixed(3), b.peakR.toFixed(3)], ['Width at half the peak', a.fwhm.toFixed(2), b.fwhm.toFixed(2) + ' nm'], ['Transmission away from the band', a.tOut.toFixed(2), b.tOut.toFixed(2)], ['Length of the grating', a.length.toFixed(1), b.length.toFixed(2) + ' µm']]
    .forEach(([k, v1, v2]) => row(cmp, k, v1 + ' → ' + v2));

  const draw = () => {
    const w = WBG[cells], other = WBG[cells === 200 ? 350 : 200], s = w.stats;
    const f = frame(host, { x: [1500, 1580], y: [0, 1], xt: [1500, 1510, 1520, 1530, 1540, 1550, 1560, 1570, 1580], yt: [0, 0.2, 0.4, 0.6, 0.8, 1], xn: 'Wavelength (nm)', yn: 'Power', label: `Transmission and reflection of the grating with ${cells} unit cells against wavelength. The reflection peaks at ${s.peakR.toFixed(2)} near ${s.peakWl.toFixed(1)} nanometres, where the transmission falls to ${s.minT.toFixed(2)}.` });
    const gh = S('g', { class: 'ghost' }, f.svg);
    S('path', { class: 'ln', d: pathOf(XS, other.t, f.x, f.y) }, gh);
    S('path', { class: 'ln', d: pathOf(XS, other.r, f.x, f.y) }, gh);
    [['t', w.t], ['r', w.r]].forEach(([c, ys]) => {
      S('path', { class: 'halo', 'stroke-width': 5.5, d: pathOf(XS, ys, f.x, f.y) }, f.svg);
      S('path', { class: 'ln sel ' + c, d: pathOf(XS, ys, f.x, f.y) }, f.svg);
    });
    S('circle', { class: 'peak', cx: f.x(s.peakWl), cy: f.y(s.peakR), r: 5 }, f.svg);
    T(f.svg, f.x(s.peakWl), f.y(s.peakR) - 11, `${s.peakR.toFixed(3)} at ${s.peakWl.toFixed(2)} nm`, { class: 'lbl mid', 'text-anchor': 'middle' });
    crosshair(f, [{ cls: 't', ys: w.t }, { cls: 'r', ys: w.r }], 0, N - 1, (i) => {
      lgT.textContent = w.t[i].toFixed(3); lgR.textContent = w.r[i].toFixed(3);
      note.textContent = `At ${XS[i].toFixed(1)} nm the two add up to ${(w.t[i] + w.r[i]).toFixed(3)}.`;
    }, () => { lgT.textContent = ''; lgR.textContent = ''; note.textContent = 'Move over the plot to read both curves at one wavelength.'; });
  };
  const render = () => {
    const s = WBG[cells].stats;
    segSet('f2-cells', cells);
    $('#f2-lg-other').textContent = (cells === 200 ? 350 : 200) + ' unit cells';
    derived.textContent = '';
    row(derived, `${cells} unit cells, ${s.length.toFixed(cells === 200 ? 1 : 2)} µm`, '', 'head');
    row(derived, 'Peak reflection', s.peakR.toFixed(3));
    row(derived, 'At a wavelength of', s.peakWl.toFixed(2) + ' nm');
    row(derived, 'Width at half the peak', s.fwhm.toFixed(2) + ' nm');
    row(derived, 'Lowest transmission', s.minT.toFixed(3));
    row(derived, 'Transmission away from the band', s.tOut.toFixed(2));
    row(derived, 'Neither reflected nor transmitted there', (lost(s) * 100).toFixed(0) + '%');
    row(derived, 'Away from the band is the average from 1500 to 1520 nm.', '', 'src');
    reset.disabled = cells === 200;
    draw();
  };
  segBind('f2-cells', (v) => { cells = +v; render(); });
  reset.addEventListener('click', () => { cells = 200; render(); });
  onResize(host, render);
  figs.fig2 = { el: $('#fig2'), set(o) { if (o.reset) cells = 200; if (o.cells) cells = o.cells; render(); } };
}

/* ------------------------------------------------------------------ Fig. 4: the output of the whole circuit */
function mziFig() {
  const host = $('#f4-plot'), derived = $('#f4-derived'), reset = $('#f4-reset'), note = $('#f4-note'), btn = $('#f4-alone');
  const lgO = $('#f4-lg-o'), lgT = $('#f4-lg-t');
  const DEF = { cells: 200, view: 'all', alone: false }, st = Object.assign({}, DEF);
  const NG = 4.2, AT = 1510;   // a usual group index for this strip waveguide, and the middle of the close view

  const draw = () => {
    const z = MZI[st.cells], w = WBG[st.cells], zoom = st.view === 'zoom';
    const lo = 0, hi = zoom ? idx(1520) : N - 1;
    let o;
    if (zoom) {
      let mn = 1, mxv = 0;
      for (let i = lo; i <= hi; i++) { mn = Math.min(mn, z.t[i], st.alone ? w.t[i] : 1); mxv = Math.max(mxv, z.t[i], st.alone ? w.t[i] : 0); }
      const pad = Math.max(0.01, (mxv - mn) * 0.25), y0 = Math.floor((mn - pad) * 50) / 50, y1 = Math.ceil((mxv + pad) * 50) / 50;
      o = { x: [1500, 1520], y: [y0, y1], xt: [1500, 1505, 1510, 1515, 1520], yt: ticks(y0, y1, 5) };
    } else o = { x: [1500, 1580], y: [0, 1], xt: [1500, 1510, 1520, 1530, 1540, 1550, 1560, 1570, 1580], yt: [0, 0.2, 0.4, 0.6, 0.8, 1] };
    const f = frame(host, Object.assign(o, { xn: 'Wavelength (nm)', yn: 'Power', label: `Transmission at the output of the whole circuit against wavelength, with ${st.cells} unit cells in the grating${zoom ? ', from 1500 to 1520 nanometres' : ''}. It follows the transmission of the grating, about ${z.ratio.toFixed(2)} times as high, with a fine ripple that repeats every ${z.ripple.toFixed(2)} nanometres.` }));
    const series = [{ cls: 'o', ys: z.t }];
    if (st.alone) { S('path', { class: 'ln sel thin t', d: pathOf(XS, w.t, f.x, f.y, lo, hi) }, f.svg); series.push({ cls: 't', ys: w.t }); }
    S('path', { class: 'halo', 'stroke-width': 5, d: pathOf(XS, z.t, f.x, f.y, lo, hi) }, f.svg);
    S('path', { class: 'ln sel o', d: pathOf(XS, z.t, f.x, f.y, lo, hi) }, f.svg);
    if (zoom) {
      // one period of the ripple, from a crest near the middle of the view
      let k = idx(AT - z.ripple / 2);
      for (let i = k; i <= idx(AT + z.ripple / 2); i++) if (z.t[i] > z.t[k]) k = i;
      const xa = f.x(XS[k]), xb = f.x(XS[k] + z.ripple), yy = f.y(z.t[k]) - 12;
      S('path', { class: 'bracket', d: `M${xa} ${yy + 5}V${yy}H${xb}V${yy + 5}` }, f.svg);
      T(f.svg, (xa + xb) / 2, yy - 6, z.ripple.toFixed(2) + ' nm', { class: 'lbl mid', 'text-anchor': 'middle' });
    }
    crosshair(f, series, lo, hi, (i) => {
      lgO.textContent = z.t[i].toFixed(3); lgT.textContent = st.alone ? w.t[i].toFixed(3) : '';
      note.textContent = `At ${XS[i].toFixed(1)} nm the output is ${z.t[i].toFixed(3)}` + (st.alone && w.t[i] > 0.05 ? `, ${(z.t[i] / w.t[i]).toFixed(2)} of what leaves the grating.` : '.');
    }, () => { lgO.textContent = ''; lgT.textContent = ''; note.textContent = zoom ? 'The bracket marks one period of the ripple.' : 'Move over the plot to read the curve. The close view shows the ripple.'; });
    note.textContent = zoom ? 'The bracket marks one period of the ripple.' : 'Move over the plot to read the curve. The close view shows the ripple.';
  };
  const render = () => {
    const z = MZI[st.cells];
    segSet('f4-cells', st.cells); segSet('f4-view', st.view);
    btn.setAttribute('aria-pressed', String(st.alone));
    $('#f4-lg-alone-it').hidden = !st.alone;
    derived.textContent = '';
    row(derived, `${st.cells} unit cells, away from the band`, '', 'head');
    row(derived, 'Output of the circuit', z.tOut.toFixed(2));
    row(derived, 'Output of the grating alone', WBG[st.cells].stats.tOut.toFixed(2));
    row(derived, 'Circuit ÷ grating', z.ratio.toFixed(3));
    row(derived, 'The ripple', '', 'head');
    row(derived, 'Repeats every', z.ripple.toFixed(2) + ' nm');
    row(derived, 'Length of each arm', ARM + ' µm');
    row(derived, 'Path with that spacing', (AT * AT / (2 * NG * z.ripple) / 1000).toFixed(0) + ' µm');
    row(derived, `The path is λ² ÷ (2 × group index × spacing), at ${AT} nm with a group index of ${NG}, a usual value for this waveguide.`, '', 'src');
    reset.disabled = st.cells === DEF.cells && st.view === DEF.view && st.alone === DEF.alone;
    draw();
  };
  segBind('f4-cells', (v) => { st.cells = +v; render(); });
  segBind('f4-view', (v) => { st.view = v; render(); });
  btn.addEventListener('click', () => { st.alone = !st.alone; render(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF); render(); });
  onResize(host, render);
  figs.fig4 = {
    el: $('#fig4'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      ['cells', 'view', 'alone'].forEach((k) => { if (o[k] != null) st[k] = o[k]; });
      render();
    },
  };
}

/* ------------------------------------------------------------------ Figs. 5 and 6: the temperature sweep */
function tempFigs() {
  const host = $('#f5-plot'), tempsHost = $('#f5-temps'), derived = $('#f5-derived'), reset = $('#f5-reset'), play = $('#f5-play');
  const host6 = $('#f6-plot');
  const DEF = 2;   // 293 K
  let k = DEF, timer = 0;
  const fitAt = (t) => TEMP.slope * t + TEMP.icpt;

  TEMP.T.forEach((t, j) => {
    const l = H('label'), inp = H('input');
    inp.type = 'radio'; inp.name = 'f5-temp'; inp.value = j; inp.checked = j === k;
    inp.addEventListener('change', () => { stop(); k = j; render(); });
    l.appendChild(inp); l.appendChild(H('span', '', String(t)));
    tempsHost.appendChild(l);
  });

  const draw5 = () => {
    const f = frame(host, { x: [1500, 1580], y: [0, 1], xt: [1500, 1510, 1520, 1530, 1540, 1550, 1560, 1570, 1580], yt: [0, 0.2, 0.4, 0.6, 0.8, 1], xn: 'Wavelength (nm)', yn: 'Reflection', label: `Reflection of the grating against wavelength at six temperatures. At ${TEMP.T[k]} kelvin the peak is at ${TEMP.peak[k].toFixed(2)} nanometres. The peak moves to longer wavelengths as the temperature rises.` });
    const gh = S('g', { class: 'ghost' }, f.svg);
    TEMP.r.forEach((ys, j) => { if (j !== k) S('path', { class: 'ln', d: pathOf(XS, ys, f.x, f.y) }, gh); });
    S('path', { class: 'halo', 'stroke-width': 5.5, d: pathOf(XS, TEMP.r[k], f.x, f.y) }, f.svg);
    S('path', { class: 'ln sel r', d: pathOf(XS, TEMP.r[k], f.x, f.y) }, f.svg);
    S('circle', { class: 'peak', cx: f.x(TEMP.peak[k]), cy: f.y(TEMP.peakR[k]), r: 5 }, f.svg);
    T(f.svg, f.x(TEMP.peak[k]), f.y(TEMP.peakR[k]) - 11, `${TEMP.peak[k].toFixed(2)} nm`, { class: 'lbl mid', 'text-anchor': 'middle' });
  };
  const draw6 = () => {
    const f = frame(host6, { x: [180, 456], y: [1539, 1562], xt: [200, 250, 300, 350, 400, 450], yt: [1540, 1545, 1550, 1555, 1560], m: { l: 56 }, xn: 'Temperature (K)', yn: 'Center wavelength (nm)', label: `Peak reflection wavelength against temperature: six points from ${TEMP.peak[0].toFixed(2)} nanometres at 193 kelvin to ${TEMP.peak[5].toFixed(2)} at 443, on a straight line with a slope of ${TEMP.slope.toFixed(4)} nanometres per kelvin.` });
    S('path', { class: 'fit', d: `M${f.x(193)} ${f.y(fitAt(193))}L${f.x(443)} ${f.y(fitAt(443))}` }, f.svg);
    T(f.svg, f.x(188), f.y(1560), `Fit: slope = ${TEMP.slope.toFixed(4)} nm/K`, { class: 'lbl strong' });
    TEMP.T.forEach((t, j) => {
      S('circle', { class: 'pk', 'data-on': j === k ? '1' : '0', cx: f.x(t), cy: f.y(TEMP.peak[j]), r: j === k ? 6 : 4.6 }, f.svg);
      const hit = S('circle', { class: 'hit', cx: f.x(t), cy: f.y(TEMP.peak[j]), r: 16, tabindex: 0, role: 'button', 'aria-label': `${t} kelvin, peak at ${TEMP.peak[j].toFixed(2)} nanometres` }, f.svg);
      const go = () => { stop(); k = j; render(); };
      hit.addEventListener('click', go);
      hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      if (j === k) T(f.svg, f.x(t) + (j >= 3 ? -10 : 10), f.y(TEMP.peak[j]) + (j >= 3 ? -9 : 16), `${t} K, ${TEMP.peak[j].toFixed(2)} nm`, { class: 'lbl mid', 'text-anchor': j >= 3 ? 'end' : 'start' });
    });
  };
  const render = () => {
    segSet('f5-temp', k);
    $('#f5-lg-sel').textContent = `T = ${TEMP.T[k]} K`;
    derived.textContent = '';
    row(derived, `At ${TEMP.T[k]} K`, '', 'head');
    row(derived, 'Peak wavelength', TEMP.peak[k].toFixed(2) + ' nm');
    row(derived, 'Peak reflection', TEMP.peakR[k].toFixed(3));
    row(derived, 'Shift from 193 K', (TEMP.peak[k] - TEMP.peak[0]).toFixed(2) + ' nm');
    row(derived, 'The line of best fit gives', fitAt(TEMP.T[k]).toFixed(2) + ' nm');
    reset.disabled = k === DEF && !timer;
    draw5(); draw6();
  };
  function stop() { clearInterval(timer); timer = 0; play.dataset.on = '0'; }
  const start = () => {
    if (still()) { k = TEMP.T.length - 1; render(); return; }
    k = 0; play.dataset.on = '1'; render();
    timer = setInterval(() => { if (k >= TEMP.T.length - 1) { stop(); render(); } else { k++; render(); } }, 850);
  };
  play.addEventListener('click', () => { if (timer) { stop(); render(); } else start(); });
  reset.addEventListener('click', () => { stop(); k = DEF; render(); });

  $('#f6-slope').textContent = TEMP.slope.toFixed(4) + ' nm/K';
  $('#f6-shift').textContent = (TEMP.peak[5] - TEMP.peak[0]).toFixed(2) + ' nm';
  $('#f6-span').textContent = `${TEMP.peak[0].toFixed(2)} to ${TEMP.peak[5].toFixed(2)} nm`;
  $('#f6-res').textContent = TEMP.resid.toFixed(2) + ' nm';

  onResize(host, render);
  onResize(host6, draw6);
  const api = (el) => ({ el, set(o) { stop(); if (o.reset) k = DEF; if (o.k != null) k = o.k; if (o.play) start(); else render(); } });
  figs.fig5 = api($('#fig5'));
  figs.fig6 = api($('#fig6'));
}

/* ------------------------------------------------------------------ the thermo-optic coefficient of section 5.3
   The report divides the slope by twice the period. That is the general relation,
   dn/dT = (n_g / λ) dλ/dT, with the group index n_g set equal to n_eff = λ / 2Λ. */
function toFig() {
  const input = $('#to-ng'), out = $('#to-ng-o'), line = $('#to-line'), reset = $('#to-reset'), ticksHost = $('#to-ticks');
  const LAM = TEMP.peak[2], SLOPE = TEMP.slope, NEFF = LAM / (2 * PERIOD * 1000);
  const w = WBG[200], mid = (w.nulls[0] + w.nulls[1]) / 2, NGS = mid * mid / (2 * w.stats.length * 1000 * (w.nulls[1] - w.nulls[0]));
  const MIN = +input.min, MAX = +input.max;
  let ng = NEFF;
  const PRE = [{ v: NEFF, name: 'Effective index', sub: 'n<sub>eff</sub> = ' + NEFF.toFixed(2) }, { v: NGS, name: 'Side lobes', sub: 'n<sub>g</sub> = ' + NGS.toFixed(2) }];
  const btns = PRE.map((p) => {
    const b = H('button'); b.type = 'button';
    b.style.left = ((p.v - MIN) / (MAX - MIN) * 100).toFixed(2) + '%';
    if (p.v === NEFF) b.className = 'at-min';
    b.appendChild(document.createTextNode(p.name)); b.appendChild(H('small')).innerHTML = p.sub;
    b.addEventListener('click', () => { ng = p.v; render(); });
    ticksHost.appendChild(b);
    return b;
  });
  const render = () => {
    const val = ng * SLOPE / LAM * 1e4;   // in units of 10^-4 per kelvin
    input.value = ng; setFill(input);
    out.textContent = ng.toFixed(2);
    $('#to-val').innerHTML = val.toFixed(2) + ' × 10<sup>-4</sup> /K';
    $('#to-in').textContent = val < 1.5 ? 'Below it' : val > 2.0 ? 'Above it' : 'Inside it';
    btns.forEach((b, k) => b.setAttribute('aria-pressed', String(Math.abs(ng - PRE[k].v) < 0.006)));
    reset.disabled = Math.abs(ng - NEFF) < 0.0006;
    line.textContent = '';
    const W = Math.max(260, line.clientWidth), Hh = 74, L = 10, Rr = 10, X0 = 1.0, X1 = 2.4;
    const x = (v) => L + (v - X0) / (X1 - X0) * (W - L - Rr), ya = 42;
    const svg = S('svg', { viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img', 'aria-label': `The thermo-optic coefficient on a line from 1.0 to 2.4 times ten to the minus four per kelvin. The usual range for silicon, 1.5 to 2.0, is shaded. With a group index of ${ng.toFixed(2)} the result is ${val.toFixed(2)}.` }, line);
    S('rect', { class: 'rng-band', x: x(1.5), y: ya - 9, width: x(2.0) - x(1.5), height: 18, rx: 2 }, svg);
    S('line', { class: 'ax', x1: x(X0), x2: x(X1), y1: ya, y2: ya }, svg);
    [1.0, 1.25, 1.5, 1.75, 2.0, 2.25].forEach((v) => {
      S('line', { class: v === 1.5 || v === 2.0 ? 'rng-edge' : 'tk', x1: x(v), x2: x(v), y1: ya - (v === 1.5 || v === 2.0 ? 9 : 4), y2: ya + (v === 1.5 || v === 2.0 ? 9 : 4) }, svg);
      if (v !== 1.25 && v !== 1.75 && v !== 2.25) T(svg, x(v), ya + 25, v.toFixed(1), { 'text-anchor': 'middle' });
    });
    T(svg, x(1.75), ya + 25, 'cited range', { class: 'zone', 'text-anchor': 'middle' });
    T(svg, x(X1), ya + 25, '× 10⁻⁴ /K', { 'text-anchor': 'end' });
    S('line', { class: 'hd-l', x1: x(val), x2: x(val), y1: ya - 16, y2: ya }, svg);
    S('circle', { class: 'hd', cx: x(val), cy: ya, r: 6 }, svg);
    T(svg, clamp(x(val), 22, W - 22), ya - 22, val.toFixed(2), { class: 'val', 'text-anchor': 'middle' });
  };
  input.addEventListener('input', () => { ng = +input.value <= MIN + 0.0005 ? NEFF : +input.value; render(); });
  reset.addEventListener('click', () => { ng = NEFF; render(); });
  onResize(line, render);
  figs.figTO = { el: $('#figTO'), set(o) { if (o.reset) ng = NEFF; if (o.side) ng = NGS; render(); } };
}

/* ------------------------------------------------------------------ live references in the text */
function liveRefs() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-fig]');
    if (!a) return;
    const api = figs[a.dataset.fig];
    if (!api) return;
    e.preventDefault();
    let o = {};
    try { o = a.dataset.set ? JSON.parse(a.dataset.set) : {}; } catch (err) { o = {}; }
    if (o.play) bring(api.el, () => api.set(o)); else { api.set(o); bring(api.el); }
  });
  // citations: show the reference while pointing at its number
  const pop = $('#pop');
  const show = (a) => {
    const li = $(a.getAttribute('href'));
    if (!li) return;
    pop.textContent = $('p', li).textContent;
    pop.hidden = false;
    const r = a.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    const x = clamp(r.left + r.width / 2 - pw / 2, 12, document.documentElement.clientWidth - pw - 12);
    const above = r.top - ph - 10 > navH();
    pop.style.left = (x + window.scrollX) + 'px';
    pop.style.top = ((above ? r.top - ph - 8 : r.bottom + 8) + window.scrollY) + 'px';
  };
  const hide = () => { pop.hidden = true; };
  $$('a.cite').forEach((a) => {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(a); });
    a.addEventListener('pointerleave', hide);
    a.addEventListener('focus', () => show(a));
    a.addEventListener('blur', hide);
  });
}

/* ------------------------------------------------------------------ navigation */
function navSpy() {
  const links = $$('.nav-links a'), menu = $('.nav-menu');
  if (menu) $$('a', menu).forEach((a) => a.addEventListener('click', () => { menu.open = false; }));
  document.addEventListener('click', (e) => { if (menu && menu.open && !menu.contains(e.target)) menu.open = false; });
  if (!('IntersectionObserver' in window)) return;
  const seen = new Map();
  const order = $$('[data-spy]');
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => seen.set(e.target, e.isIntersecting));
    let cur = null;
    order.forEach((s) => { if (seen.get(s)) cur = s.dataset.spy; });
    links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + cur)));
  }, { rootMargin: '-35% 0px -60% 0px' });
  order.forEach((s) => io.observe(s));
}

[heroFig, layoutFig, specFig, mziFig, tempFigs, toFig, liveRefs, navSpy].forEach((f) => {
  try { f(); } catch (err) { console.error(f.name, err); }
});
})();
