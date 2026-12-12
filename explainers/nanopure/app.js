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
const int = (v) => Math.round(v).toLocaleString('en-US');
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
const tickText = (v) => (Math.abs(v) >= 1000 ? int(v) : String(+v.toFixed(6)));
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
    T(svg, m.l - 8, y(v) + 4, tickText(v), { 'text-anchor': 'end' });
  });
  (o.xt || []).forEach((v) => {
    S('line', { x1: x(v), x2: x(v), y1: m.t, y2: Hh - m.b }, grid);
    T(svg, x(v), Hh - m.b + 16, tickText(v), { 'text-anchor': 'middle' });
  });
  if (o.xn) T(svg, (m.l + W - m.r) / 2, Hh - 5, o.xn, { 'text-anchor': 'middle' });
  const cy = m.t + (Hh - m.t - m.b) / 2;
  T(svg, 12, cy, o.yn, { 'text-anchor': 'middle', transform: `rotate(-90 12 ${cy})` });
  return { svg, x, y, m, W, Hh };
}
const segBind = (name, fn) => $$(`input[name="${name}"]`).forEach((r) => r.addEventListener('change', () => fn(r.value)));
const segSet = (name, v) => $$(`input[name="${name}"]`).forEach((r) => { r.checked = r.value === String(v); });
const arrowHead = (parent, cls, x, y, angle, size = 1) =>
  S('path', { class: cls, d: `M${-6 * size} ${-4 * size}L${4 * size} 0L${-6 * size} ${4 * size}Z`, transform: `translate(${x} ${y}) rotate(${angle})` }, parent);

/* ------------------------------------------------------------------ the recorded data and the report's numbers
   DATA is the project's test data workbook, as recorded (see data.js). The constants below are the
   ones the report's sizing uses: a 90 mm membrane holds a coated square 63.64 mm on a side, and it
   takes 2,256 kJ to evaporate a kilogram of water. */
const D = DATA;
const MIN = D.temp.t, T50 = D.temp.d50, T20 = D.temp.d20, LAST = MIN.length - 1;
const AREA1 = 0.06364 * 0.06364;          // coated area of one membrane, m^2
const HLV = 2256;                         // kJ per kg
const degC = (v) => v.toFixed(1) + ' °C';

/* One moment of the heating test is shared by the opening figure and Fig. 6. */
let minute = 0;
const minuteSubs = [];
function setMinute(i) {
  const v = clamp(Math.round(i), 0, LAST);
  if (v === minute) return;
  minute = v;
  minuteSubs.forEach((f) => f(minute));
}
const figs = {};

/* ------------------------------------------------------------------ hero and Fig. 1: two dry membranes in the sun */
function heroFig() {
  const svg = $('#hero-svg');
  const T0 = T50[0], TMAX = Math.max(...T50, ...T20);
  const heat = (v) => clamp((v - T0) / (TMAX - T0), 0, 1);

  // the sun and its light
  const sun = S('g', { class: 'h-sun' }, svg);
  S('circle', { cx: 60, cy: 52, r: 22 }, sun);
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    S('line', { x1: 60 + 30 * c, y1: 52 + 30 * s, x2: 60 + 38 * c, y2: 52 + 38 * s }, sun);
  }
  T(svg, 108, 48, 'Sunlight');
  T(svg, 108, 63, 'through the greenhouse glass', { class: 'h-sub' });

  const membranes = [
    { cx: 118, name: '50 nm particles', load: '1.2 mg/cm²', series: T50 },
    { cx: 340, name: '20 nm particles', load: '1.2 mg/cm²', series: T20 },
  ].map((mem) => {
    const cy = 280, rx = 98, ry = 37, hx = rx * Math.SQRT1_2, hy = ry * Math.SQRT1_2;
    [-44, 0, 44].forEach((dx) => {
      const ex = mem.cx + dx, ey = cy - 12;
      S('line', { class: 'h-ray', x1: ex - 52, y1: ey - 150, x2: ex, y2: ey }, svg);
    });
    S('ellipse', { class: 'h-edge', cx: mem.cx, cy: cy + 5, rx, ry }, svg);
    S('ellipse', { class: 'h-disc', cx: mem.cx, cy, rx, ry }, svg);
    S('rect', { class: 'h-coat', x: mem.cx - hx, y: cy - hy, width: 2 * hx, height: 2 * hy, rx: 2 }, svg);
    const glow = S('rect', { class: 'h-glow', x: mem.cx - hx, y: cy - hy, width: 2 * hx, height: 2 * hy, rx: 2 }, svg);
    const shimmer = S('g', {}, svg);
    [-34, 0, 34].forEach((dx, k) => {
      const p = S('path', { class: 'h-shimmer', d: `M${mem.cx + dx} ${cy - 30}q7 -9 0 -18t0 -18` }, shimmer);
      p.style.animationDelay = (k * 300) + 'ms';
    });
    const temp = T(svg, mem.cx, cy - 84, '', { class: 'h-temp', 'text-anchor': 'middle' });
    T(svg, mem.cx, cy + 68, mem.name, { 'text-anchor': 'middle' });
    T(svg, mem.cx, cy + 83, mem.load, { class: 'h-sub', 'text-anchor': 'middle' });
    return { glow, shimmer, temp, series: mem.series };
  });
  T(svg, 229, 392, 'PVDF membranes, 90 mm across, each with a square of titanium nitride coating', { class: 'h-sub', 'text-anchor': 'middle' });

  // readouts and the scrub track
  const out = $('#hero-min'), o50 = $('#hero-50'), o20 = $('#hero-20');
  const input = $('#hero-t'), track = $('.scrub-track'), head = $('.scrub-head'), mini = $('#hero-mini'), play = $('#hero-play');
  mini.setAttribute('viewBox', '0 0 120 50');
  mini.setAttribute('preserveAspectRatio', 'none');
  const mx = (i) => (i / LAST) * 120, my = (v) => 45 - (v - 25) / 29 * 40;
  const line = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + mx(i).toFixed(1) + ' ' + my(v).toFixed(1)).join('');
  S('path', { class: 'mini-20', d: line(T20), 'vector-effect': 'non-scaling-stroke' }, mini);
  S('path', { class: 'mini-50', d: line(T50), 'vector-effect': 'non-scaling-stroke' }, mini);

  const render = (i) => {
    out.textContent = String(MIN[i]);
    o50.textContent = degC(T50[i]);
    o20.textContent = degC(T20[i]);
    input.value = i;
    head.style.left = (i / LAST * 100) + '%';
    membranes.forEach((mem) => {
      const h = heat(mem.series[i]);
      mem.temp.textContent = degC(mem.series[i]);
      mem.glow.style.opacity = (0.5 * h).toFixed(3);
      mem.shimmer.style.opacity = h.toFixed(3);
    });
  };
  render(minute);
  minuteSubs.push(render);

  // one recorded minute at a time
  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; play.dataset.on = '0'; play.setAttribute('aria-label', 'Put the membranes in the sun'); };
  const start = () => {
    if (minute >= LAST) setMinute(0);
    play.dataset.on = '1';
    play.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { if (minute >= LAST) stop(); else setMinute(minute + 1); }, 480);
  };
  play.addEventListener('click', () => (timer ? stop() : start()));
  input.addEventListener('input', () => { stop(); setMinute(+input.value); });
  const fromPointer = (e) => {
    const r = track.getBoundingClientRect();
    setMinute((e.clientX - r.left) / r.width * LAST);
  };
  track.addEventListener('pointerdown', (e) => { stop(); track.setPointerCapture(e.pointerId); fromPointer(e); input.focus({ preventScroll: true }); });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) fromPointer(e); });

  figs.fig1 = {
    el: $('#fig1'),
    set(o) {
      stop();
      if (o.play) { setMinute(0); start(); }
      else if (o.t != null) setMinute(o.t);
    },
  };
}

/* ------------------------------------------------------------------ Fig. 2: one membrane in the device, in cross-section
   A schematic after the report's Figure 25. Not to scale. */
function crossFig() {
  const svg = $('#f2-svg');
  const L = 44, R = 476, LID = 40, PLAT = 160, PLATB = 178, WATER = 210, FLOOR = 300;
  const FL = 154, FR = 366;                       // the two slits the flaps pass through

  // saltwater first, so the walls sit on top of it
  const gWater = S('g', { class: 'g-water' }, svg);
  S('rect', { class: 'x-water', x: L, y: WATER, width: R - L, height: FLOOR - WATER }, gWater);
  S('line', { class: 'x-surface', x1: L, x2: R, y1: WATER, y2: WATER }, gWater);
  [96, 222, 348].forEach((x) => {
    S('line', { class: 'x-flow', x1: x, y1: 262, x2: x + 62, y2: 262 }, gWater);
    arrowHead(gWater, 'x-flow-h', x + 66, 262, 0);
  });
  T(gWater, 260, 286, 'Saltwater, circulated by a pump', { 'text-anchor': 'middle' });
  // water climbing the flaps
  [[FL - 13, 1], [FR + 13, 1]].forEach(([x]) => {
    S('line', { class: 'x-flow', x1: x, y1: 236, x2: x, y2: 196 }, gWater);
    arrowHead(gWater, 'x-flow-h', x, 191, -90);
  });
  T(gWater, 260, 199, 'Water wicks up the flaps', { 'text-anchor': 'middle' });

  // the acrylic: lid with its air hole, walls, floor, and the platform with two slits
  [[L - 8, LID - 8, 220, 8], [272, LID - 8, R - 264, 8], [L - 8, LID, 8, FLOOR - LID], [R, LID, 8, 46], [R, 110, 8, FLOOR - 110],
    [L - 8, FLOOR, R - L + 16, 8], [L, PLAT, FL - 4 - L, PLATB - PLAT], [FL + 4, PLAT, FR - FL - 8, PLATB - PLAT], [FR + 4, PLAT, R - FR - 4, PLATB - PLAT],
  ].forEach(([x, y, w, h]) => S('rect', { class: 'x-acrylic', x, y, width: w, height: h }, svg));
  T(svg, 260, 173.5, 'Acrylic platform', { 'text-anchor': 'middle', class: 'd-quiet', 'font-size': '11.5' });
  T(svg, 56, 66, 'Evaporation chamber', { class: 'd-quiet' });

  // the membrane: across the platform, with a flap folded down through each slit into the water
  const mem = `M${FL} 240V${PLAT - 4}H${FR}V240`;
  S('path', { class: 'x-mem-out', d: mem }, svg);
  S('path', { class: 'x-mem', d: mem }, svg);
  S('line', { class: 'x-coat-out', x1: 174, x2: 346, y1: PLAT - 9, y2: PLAT - 9 }, svg);
  S('line', { class: 'x-coat', x1: 174, x2: 346, y1: PLAT - 9, y2: PLAT - 9 }, svg);
  T(svg, 56, 136, 'TiN coating');
  S('line', { class: 'x-lead', x1: 126, y1: 139, x2: 170, y2: 150 }, svg);
  T(svg, 384, 128, 'PVDF');
  T(svg, 384, 142, 'membrane');
  S('line', { class: 'x-lead', x1: 381, y1: 140, x2: 369, y2: 154 }, svg);

  // light and the heat it leaves in the coating
  const gHeat = S('g', { class: 'g-heat' }, svg);
  [186, 214, 306, 334].forEach((x) => {
    S('line', { class: 'x-light', x1: x, y1: 2, x2: x, y2: PLAT - 22 }, gHeat);
    arrowHead(gHeat, 'x-light-h', x, PLAT - 17, 90);
  });
  T(gHeat, 346, 22, 'Sunlight, through the clear lid');
  S('rect', { class: 'x-heat', x: 170, y: PLAT - 15, width: 180, height: 12, rx: 6 }, gHeat);

  // air in through the lid, vapour out to the pump
  const gVap = S('g', { class: 'g-vapour' }, svg);
  S('line', { class: 'x-air', x1: 260, y1: 8, x2: 260, y2: 52 }, gVap);
  arrowHead(gVap, 'x-air-h', 260, 57, 90);
  T(gVap, 248, 22, 'Air in', { 'text-anchor': 'end' });
  [212, 260, 308].forEach((x) => {
    S('path', { class: 'x-vap', d: `M${x} ${PLAT - 20}q7 -8 0 -16t0 -16` }, gVap);
    arrowHead(gVap, 'x-vap-h', x, PLAT - 56, -90);
  });
  S('path', { class: 'x-vap', d: `M350 99H502` }, gVap);
  arrowHead(gVap, 'x-vap-h', 507, 99, 0);
  T(gVap, 466, 74, 'Water vapour', { 'text-anchor': 'end' });
  T(gVap, 466, 89, 'to the pump and condenser', { 'text-anchor': 'end', class: 'd-quiet', 'font-size': '11.5' });

  const set = (v) => { svg.dataset.show = v; segSet('f2-show', v); };
  segBind('f2-show', set);
  set('all');
  figs.fig2 = { el: $('#fig2'), set(o) { set(o.show || 'all'); } };
}

/* ------------------------------------------------------------------ Fig. 3: equation (2), live
   m = A Q eta / h_LV. The report's case is nineteen membranes, Q = 3715.2 kJ m^-2 h^-1 (1.032 kW/m^2)
   and eta = 84.5%, which gives 107 mL an hour. */
function sizeFig() {
  const svg = $('#f3-svg'), iN = $('#f3-n'), iSun = $('#f3-sun'), iEff = $('#f3-eff'), reset = $('#f3-reset');
  const DEF = { n: 19, sun: 1.032, eff: 84.5 };
  const st = Object.assign({}, DEF);

  // the holder from above: four rows of five slots
  const CELL = 44, GAP = 7, X0 = 16, Y0 = 16;
  S('rect', { class: 'z-holder', x: 6, y: 6, width: 5 * CELL + 4 * GAP + 20, height: 4 * CELL + 3 * GAP + 20, rx: 6 }, svg);
  const cells = [];
  for (let k = 0; k < 20; k++) {
    const cx = X0 + (k % 5) * (CELL + GAP) + CELL / 2, cy = Y0 + Math.floor(k / 5) * (CELL + GAP) + CELL / 2;
    const g = S('g', { class: 'z-cell' }, svg), half = 21 * Math.SQRT1_2;
    S('rect', { class: 'z-slot', x: cx - CELL / 2, y: cy - CELL / 2, width: CELL, height: CELL, rx: 3 }, g);
    S('circle', { class: 'z-disc', cx, cy, r: 21 }, g);
    S('rect', { class: 'z-coat', x: cx - half, y: cy - half, width: 2 * half, height: 2 * half, rx: 1.5 }, g);
    cells.push(g);
  }
  // the gauge: water per hour against the requirement
  const GX = 352, GW = 58, YB = 204, YT = 22, VMAX = 160;
  const gy = (v) => YB - clamp(v, 0, VMAX) / VMAX * (YB - YT);
  [0, 50, 100, 150].forEach((v) => {
    S('line', { class: v ? 'z-tick' : 'z-axis', x1: GX - 8, x2: 506, y1: gy(v), y2: gy(v) }, svg);
    T(svg, GX - 14, gy(v) + 4, String(v), { 'text-anchor': 'end', class: 'd-quiet' });
  });
  T(svg, GX + GW / 2, 226, 'mL of water an hour', { 'text-anchor': 'middle', class: 'd-quiet' });
  const bar = S('rect', { class: 'z-bar', x: GX, width: GW, rx: 2 }, svg);
  S('line', { class: 'z-goal', x1: GX - 8, x2: 506, y1: gy(100), y2: gy(100) }, svg);
  T(svg, 506, gy(100) + 15, 'Requirement', { 'text-anchor': 'end', class: 'd-goal' });
  const ceil = S('line', { class: 'z-ceil', x1: GX - 8, x2: GX + GW + 8 }, svg);
  const ceilLbl = T(svg, GX + GW + 14, 0, '', { class: 'd-quiet' });
  const val = T(svg, GX + GW / 2, 0, '', { class: 'd-val', 'text-anchor': 'middle' });

  const calc = (n, sun, eff) => {
    const area = n * AREA1;                                    // m^2
    return { area, watts: area * sun * 1000, ml: area * sun * 3600 * (eff / 100) / HLV * 1000 };
  };
  const render = () => {
    const r = calc(st.n, st.sun, st.eff), top = calc(st.n, st.sun, 100).ml;
    cells.forEach((g, k) => g.setAttribute('data-on', k < st.n ? '1' : '0'));
    iN.value = st.n; iSun.value = st.sun; iEff.value = st.eff;
    [iN, iSun, iEff].forEach(setFill);
    $('#f3-n-o').textContent = String(st.n);
    $('#f3-sun-o').textContent = st.sun.toFixed(2) + ' kW/m²';
    $('#f3-eff-o').textContent = (+st.eff.toFixed(1)) + '%';
    $('#f3-area').textContent = int(r.area * 1e4) + ' cm²';
    $('#f3-watts').textContent = r.watts.toFixed(1) + ' W';
    $('#f3-ml').textContent = int(r.ml) + ' mL/h';
    const met = r.ml >= 100, v = $('#f3-verdict');
    v.textContent = met ? 'Met' : 'Short by ' + int(100 - r.ml) + ' mL/h';
    v.dataset.met = met ? '1' : '0';
    bar.setAttribute('y', gy(r.ml)); bar.setAttribute('height', Math.max(1, YB - gy(r.ml)));
    val.setAttribute('y', gy(r.ml) - 7);
    val.textContent = int(r.ml) + ' mL/h';
    const cy = gy(top), show = top <= VMAX;
    ceil.setAttribute('y1', cy); ceil.setAttribute('y2', cy);
    ceil.style.display = show ? '' : 'none';
    ceilLbl.setAttribute('y', cy - 5);
    ceilLbl.textContent = 'ceiling, ' + int(top);
    ceilLbl.style.display = show && Math.abs(gy(top) - gy(100)) > 30 && st.eff < 99.5 ? '' : 'none';
    reset.disabled = st.n === DEF.n && Math.abs(st.sun - DEF.sun) < 1e-9 && st.eff === DEF.eff;
  };
  iN.addEventListener('input', () => { st.n = +iN.value; render(); });
  iSun.addEventListener('input', () => { st.sun = +iSun.value; render(); });
  iEff.addEventListener('input', () => { st.eff = +iEff.value; render(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF); render(); });
  render();
  figs.fig3 = {
    el: $('#fig3'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      if (o.n != null) st.n = o.n;
      if (o.sun != null) st.sun = o.sun;
      if (o.eff != null) st.eff = o.eff;
      render();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 4: one particle in sunlight
   The pulsed curve is the formula in the report's script, with its constants:
     dT(t) = C I / (rho V cp f (1 - tau_ep/tau_d)) * (exp(-t/tau_d) - exp(-t/tau_ep)),  tau_d = r^2 rho cp / (3 k)
   It is the response to one pulse of a laser of average intensity I that fires f times a second.
   Under continuous light the particle settles at dT = C I / (4 pi k r). */
function particleFig() {
  const host = $('#f4-plot'), iRate = $('#f4-rate'), iR = $('#f4-r'), reset = $('#f4-reset'), ctl = $('.f4-ctl');
  const CP = 387, K = 0.6, RHO = 5100, C10 = 0.5e-15, TAU_EP = 150e-15, I = 1350;
  const DEF = { mode: 'pulsed', rate: 3, r: 10 };
  const st = Object.assign({}, DEF);
  const model = (rnm, f) => {
    const r = rnm * 1e-9, tauD = r * r * RHO * CP / (3 * K), V = 4 * Math.PI * r * r * r / 3;
    const C = C10 * Math.pow(rnm / 10, 3);                    // the cross-section scales with the particle's volume
    const pre = C * I / (RHO * V * CP * f * (1 - TAU_EP / tauD));
    const dT = (t) => pre * (Math.exp(-t / tauD) - Math.exp(-t / TAU_EP));
    let peak = 0;
    for (let k = 0; k < 10000; k++) peak = Math.max(peak, dT(k * 1e-9 / 9999));   // the script's own time grid
    return { tauD, dT, peak, steady: C * I / (4 * Math.PI * K * r) };
  };
  const fOf = (e) => +Math.pow(10, e).toPrecision(2);
  const fmtPeak = (v) => (v >= 100 ? int(v) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' °C';
  const fmtTau = (s) => (s < 1e-9 ? int(s * 1e12) + ' ps' : (s * 1e9).toFixed(1) + ' ns');

  const draw = () => {
    const f = fOf(st.rate), md = model(st.r, f), top = md.peak * 1.14;
    const fr = frame(host, {
      x: [0, 1], y: [0, top], xt: [0, 0.2, 0.4, 0.6, 0.8, 1], yt: ticks(0, top, 4), xn: 'Time (ns)', yn: 'Temperature rise (°C)',
      m: { l: top >= 1000 ? 62 : 50 },
      label: 'Temperature rise of one titanium nitride particle against time over one nanosecond. Treated as a pulse, it jumps and then cools away. In continuous sunlight it stays at almost zero.',
    });
    const pts = [];
    for (let k = 0; k <= 420; k++) { const t = Math.pow(k / 420, 3) * 1e-9; pts.push([t * 1e9, md.dT(t)]); }
    const d = pts.map((p, k) => (k ? 'L' : 'M') + fr.x(p[0]).toFixed(1) + ' ' + fr.y(p[1]).toFixed(1)).join('');
    const pulsed = st.mode === 'pulsed';
    S('path', { class: 'ln s-pulse' + (pulsed ? '' : ' ghosted'), d }, fr.svg);
    if (pulsed) {
      T(fr.svg, fr.x(0) + 12, fr.y(md.peak) + 4, fmtPeak(md.peak) + ' at 1 ps', { class: 'lbl strong' });
    } else {
      S('line', { class: 'ln s-steady', x1: fr.x(0), x2: fr.x(1), y1: fr.y(md.steady), y2: fr.y(md.steady) }, fr.svg);
      T(fr.svg, fr.x(0.5), fr.y(0) - 12, md.steady.toFixed(6) + ' °C, too small to see on this scale', { class: 'lbl heat', 'text-anchor': 'middle' });
      T(fr.svg, fr.x(0.12), fr.y(md.peak * 0.55), 'the pulsed curve', { class: 'lbl' });
    }
    iRate.value = st.rate; iR.value = st.r; setFill(iRate); setFill(iR);
    $('#f4-rate-o').textContent = int(f);
    $('#f4-r-o').textContent = st.r + ' nm';
    $('#f4-peak').textContent = fmtPeak(md.peak);
    $('#f4-tau').textContent = fmtTau(md.tauD);
    $('#f4-ss').textContent = md.steady.toFixed(6) + ' °C';
    ctl.dataset.mode = st.mode;
    iRate.disabled = !pulsed;
    segSet('f4-mode', st.mode);
    reset.disabled = st.mode === DEF.mode && st.rate === DEF.rate && st.r === DEF.r;
  };
  iRate.addEventListener('input', () => { st.rate = +iRate.value; draw(); });
  iR.addEventListener('input', () => { st.r = +iR.value; draw(); });
  segBind('f4-mode', (v) => { st.mode = v; draw(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF); draw(); });
  onResize(host, draw);
  figs.fig4 = {
    el: $('#fig4'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      if (o.mode) st.mode = o.mode;
      if (o.rate != null) { st.mode = 'pulsed'; st.rate = o.rate; }
      draw();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 6: the dry membranes warming in the sun */
function tempFig() {
  const host = $('#f6-plot'), tableHost = $('#f6-table'), tableBtn = $('#f6-table-btn'), wetBtn = $('#f6-wet-btn');
  const st = { table: false, wet: false };
  const WET = D.spot.d50_wet.c, FEED = 23;      // the wet membrane is in the workbook; the feed water is in the report's text
  const avg = (a) => a.reduce((t, v) => t + v, 0) / a.length;
  $('#f6-max').textContent = degC(Math.max(...T50, ...T20));
  $('#f6-rise').textContent = degC(T20[10] - T20[0]);
  $('#f6-hold').textContent = degC(avg(T20.slice(11)));

  const tbl = H('table', 'dt');
  tbl.appendChild(H('caption', '', 'Surface temperature of the dry membranes, by infrared thermometer'));
  const hr = H('tr');
  ['Minute', '50 nm', '20 nm', 'Difference'].forEach((t) => hr.appendChild(H('th', '', t)));
  tbl.appendChild(H('thead')).appendChild(hr);
  const tb = tbl.appendChild(H('tbody'));
  const trs = MIN.map((t, i) => {
    const tr = H('tr'), d = T20[i] - T50[i];
    [String(t), degC(T50[i]), degC(T20[i]), (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(1) + ' °C'].forEach((c) => tr.appendChild(H('td', '', c)));
    tb.appendChild(tr);
    return tr;
  });
  tableHost.appendChild(tbl);

  let geo = null;
  const draw = () => {
    const wide = host.clientWidth > 460;
    const fr = frame(host, {
      x: [0, 15], y: [20, 55], xt: wide ? MIN : [0, 3, 6, 9, 12, 15], yt: [20, 25, 30, 35, 40, 45, 50, 55],
      xn: 'Time in sunlight (min)', yn: 'Surface temperature (°C)', m: { l: 46 },
      label: 'Surface temperature of the two dry coated membranes against minutes in sunlight. Both rise from 26.8 degrees Celsius to about 52 in ten minutes and then stay there.',
    });
    const { svg, x, y, m, W, Hh } = fr;
    const wet = S('g', {}, svg);
    S('line', { class: 'wet-line', x1: m.l, x2: W - m.r, y1: y(WET), y2: y(WET) }, wet);
    T(wet, W - m.r - 4, y(WET) - 6, 'Wet 50 nm membrane, running: ' + WET + ' °C', { class: 'lbl heat', 'text-anchor': 'end' });
    S('line', { class: 'feed-line', x1: m.l, x2: W - m.r, y1: y(FEED), y2: y(FEED) }, wet);
    T(wet, W - m.r - 4, y(FEED) - 6, 'Feed water: ' + FEED + ' °C', { class: 'lbl water', 'text-anchor': 'end' });
    const path = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + x(MIN[i]).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    S('path', { class: 'ln s-20', d: path(T20) }, svg);
    S('path', { class: 'ln s-50', d: path(T50) }, svg);
    const dots = S('g', { class: 'mk' }, svg);
    T20.forEach((v, i) => S('circle', { class: 'p-20', cx: x(MIN[i]), cy: y(v), r: 3.2 }, dots));
    T50.forEach((v, i) => S('circle', { class: 'p-50', cx: x(MIN[i]), cy: y(v), r: 3.4 }, dots));
    const cross = S('g', { class: 'cross' }, svg);
    const cv = S('line', { class: 'v', y1: m.t, y2: Hh - m.b }, cross);
    const c2 = S('circle', { class: 'p-20', r: 5 }, cross), c1 = S('circle', { class: 'p-50', r: 5.2 }, cross);
    const tag = S('g', { class: 'tag' }, cross);
    const tagR = S('rect', { rx: 4, height: 20, y: m.t - 4 }, tag), tagT = T(tag, 0, m.t + 10, '', { 'text-anchor': 'middle' });
    geo = { x, y, m, W, wet, cv, c1, c2, tagR, tagT };
    const pick = (e) => {
      const r = svg.getBoundingClientRect();
      setMinute(((e.clientX - r.left) / r.width * W - m.l) / (W - m.l - m.r) * LAST);
    };
    svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });
    svg.addEventListener('pointerdown', pick);
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { setMinute(minute + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { setMinute(minute - 1); e.preventDefault(); }
    });
    render();
  };
  const render = () => {
    if (!geo) return;
    const { x, y, m, W, wet, cv, c1, c2, tagR, tagT } = geo;
    wet.style.display = st.wet ? '' : 'none';
    tableHost.hidden = !st.table;
    tableBtn.setAttribute('aria-pressed', String(st.table));
    wetBtn.setAttribute('aria-pressed', String(st.wet));
    const px = x(MIN[minute]);
    cv.setAttribute('x1', px); cv.setAttribute('x2', px);
    c1.setAttribute('cx', px); c1.setAttribute('cy', y(T50[minute]));
    c2.setAttribute('cx', px); c2.setAttribute('cy', y(T20[minute]));
    tagT.textContent = MIN[minute] + ' min';
    const tw = 52, tx = clamp(px, m.l + tw / 2, W - m.r - tw / 2);
    tagR.setAttribute('x', tx - tw / 2); tagR.setAttribute('width', tw); tagT.setAttribute('x', tx);
    $('#f6-lg-50').textContent = degC(T50[minute]);
    $('#f6-lg-20').textContent = degC(T20[minute]);
    trs.forEach((tr, i) => tr.setAttribute('data-on', i === minute ? '1' : '0'));
  };
  tableBtn.addEventListener('click', () => { st.table = !st.table; render(); });
  wetBtn.addEventListener('click', () => { st.wet = !st.wet; render(); });
  minuteSubs.push(render);
  onResize(host, draw);
  figs.fig6 = {
    el: $('#fig6'),
    set(o) {
      if (o.t != null) setMinute(o.t);
      st.wet = !!o.wet;
      render();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 7: the water collected, and what it scales to
   Each run used part of the holder for half an hour. The workbook scales a run to twenty membranes
   and one hour as (mL * 2 / membranes) * 20. For the 20 nm set that gives 96.9 mL/h; the workbook's
   summary table, the report and the poster say 114.04. */
function prodFig() {
  const host = $('#f7-plot'), derived = $('#f7-derived'), reset = $('#f7-reset'), goalKey = $('#f7-lg-goal');
  const P = D.prod, BASE = P.reported.none;                   // 5 mL/h with no membranes in the device
  const DEF = { view: 'scaled', set: 'd50' };
  const st = Object.assign({}, DEF);
  const once = (r) => ((r.ml - BASE / 2) / r.membranes * 20 + BASE / 2) * 2;   // the 5 mL/h counted once, not scaled
  const flux = (r) => r.ml * 2 / r.membranes / 1000 / AREA1;                  // kg per m^2 of coating per hour
  const f2 = (v) => v.toFixed(2);

  const draw = () => {
    const scaled = st.view === 'scaled';
    const bars = scaled
      ? [{ key: 'none', cls: 'b-none', v: BASE, name: 'No membranes', sub: 'as reported', short: 'as reported', txt: String(BASE) },
        { key: 'd50', cls: 'b-50', v: P.d50.scaled, name: '50 nm set', sub: 'six membranes, scaled', short: 'six, scaled', txt: f2(P.d50.scaled), rep: P.reported.d50 },
        { key: 'd20', cls: 'b-20', v: P.d20.scaled, name: '20 nm set', sub: 'seven membranes, scaled', short: 'seven, scaled', txt: f2(P.d20.scaled), rep: P.reported.d20 }]
      : [{ key: 'd50', cls: 'b-50', v: P.d50.ml, name: '50 nm set', sub: 'six membranes, 30 min', short: 'six membranes', txt: f2(P.d50.ml) + ' mL' },
        { key: 'd20', cls: 'b-20', v: P.d20.ml, name: '20 nm set', sub: 'seven membranes, 30 min', short: 'seven membranes', txt: f2(P.d20.ml) + ' mL' }];
    const top = scaled ? 120 : 20;
    const fr = frame(host, {
      x: [0, 1], y: [0, top], yt: ticks(0, top, 6), m: { l: 52, b: 50, t: 18 },
      yn: scaled ? 'Water, scaled to twenty membranes (mL/h)' : 'Water collected in half an hour (mL)',
      label: scaled
        ? 'Water production scaled to twenty membranes and one hour: 5 millilitres with no membranes, 102.18 for the 50 nanometre set and 96.9 for the 20 nanometre set, where the report gives 114.04. The requirement is 100.'
        : 'Water collected in half an hour: 15.33 millilitres from six membranes of the 50 nanometre set and 16.96 from seven of the 20 nanometre set.',
    });
    const { svg, y, m, W, Hh } = fr;
    const defs = S('defs', {}, svg);
    const pat = S('pattern', { id: 'f7-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    S('line', { class: 'hatch-l', x1: 0, y1: 0, x2: 0, y2: 7 }, pat);
    const slot = (W - m.l - m.r) / bars.length, bw = Math.min(110, slot * 0.5);
    bars.forEach((b, k) => {
      const cx = m.l + slot * (k + 0.5), x0 = cx - bw / 2;
      if (b.rep && Math.abs(b.rep - b.v) > 0.05) {
        S('rect', { class: 'b-rep', x: x0, width: bw, y: y(b.rep), height: y(b.v) - y(b.rep), rx: 2 }, svg);
        T(svg, cx, y(b.rep) - 7, f2(b.rep) + ' in the report', { class: 'lbl', 'text-anchor': 'middle' });
        T(svg, cx, y(b.v) + 17, b.txt, { class: 'val', 'text-anchor': 'middle' });
      } else {
        T(svg, cx, y(b.v) - 7, b.txt, { class: 'val', 'text-anchor': 'middle' });
      }
      const rect = S('rect', { class: 'bar ' + b.cls, x: x0, width: bw, y: y(b.v), height: Math.max(1, y(0) - y(b.v)), rx: 2 }, svg);
      if (b.key === st.set) S('rect', { class: 'bar-sel', x: x0 - 4, width: bw + 8, y: y(b.v) - 4, height: y(0) - y(b.v) + 4, rx: 4 }, svg);
      if (b.key !== 'none') rect.addEventListener('click', () => { st.set = b.key; draw(); });
      else rect.style.cursor = 'default';
      T(svg, cx, Hh - m.b + 18, b.name, { class: 'cat', 'text-anchor': 'middle' });
      T(svg, cx, Hh - m.b + 34, slot < 150 ? b.short : b.sub, { class: 'cat-sub', 'text-anchor': 'middle' });
    });
    if (scaled) {
      S('line', { class: 'goal', x1: m.l, x2: W - m.r, y1: y(100), y2: y(100) }, svg);
      if (slot >= 150) T(svg, m.l + 6, y(100) - 6, 'Requirement, 100 mL/h', { class: 'lbl goal' });   // on a phone the key above carries it
    }
    goalKey.hidden = !scaled;

    const r = P[st.set], q = flux(r), rep = P.reported[st.set];
    const rows = [
      ['head', 'As recorded', ''],
      ['', 'Membranes in the holder', String(r.membranes)],
      ['', 'Length of the run', r.minutes + ' min'],
      ['', 'Water collected', f2(r.ml) + ' mL'],
      ['head', 'Worked from it', ''],
      ['', 'Per membrane', f2(r.ml * 2 / r.membranes) + ' mL/h'],
      ['', 'Per square metre of coating', f2(q) + ' kg/h'],
      ['', 'Heat that vapour carries', int(q * HLV / 3.6) + ' W/m²'],
      ['head', 'Scaled to twenty membranes', ''],
      ['', 'By the workbook’s arithmetic', f2(r.scaled) + ' mL/h'],
      [Math.abs(rep - r.scaled) > 0.05 ? 'flag' : '', 'In the report and the poster', f2(rep) + ' mL/h'],
      ['', 'With the bare device’s 5 mL/h counted once', once(r).toFixed(1) + ' mL/h'],
    ];
    derived.textContent = '';
    rows.forEach(([cls, k, v]) => {
      const div = H('div', cls);
      div.appendChild(H('dt', '', k));
      div.appendChild(H('dd', '', v));
      derived.appendChild(div);
    });
    segSet('f7-view', st.view); segSet('f7-set', st.set);
    reset.disabled = st.view === DEF.view && st.set === DEF.set;
  };
  segBind('f7-view', (v) => { st.view = v; draw(); });
  segBind('f7-set', (v) => { st.set = v; draw(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF); draw(); });
  onResize(host, draw);
  figs.fig7 = {
    el: $('#fig7'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      if (o.view) st.view = o.view;
      if (o.set) st.set = o.set;
      draw();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 8: the test strip readings */
function qualityFig() {
  const NAMES = { 'NaCl (Salt) (mg/L)': 'Sodium chloride (mg/L)', 'Bacteria (Coliform)': 'Coliform bacteria' };
  const tbl = H('table', 'dt');
  const hr = H('tr');
  ['Test', 'Feed', 'Product, 50 nm set', 'Product, 20 nm set'].forEach((t) => hr.appendChild(H('th', '', t)));
  tbl.appendChild(H('thead')).appendChild(hr);
  const tb = tbl.appendChild(H('tbody'));
  D.quality.forEach((q) => {
    const tr = H('tr');
    [NAMES[q.name] || q.name, q.feed, q.d50, q.d20].forEach((c) => tr.appendChild(H('td', '', typeof c === 'number' ? c.toLocaleString('en-US') : c)));
    tb.appendChild(tr);
  });
  $('#f8-table').appendChild(tbl);
  // Table 1 stacks into one block per requirement on a phone, so each cell carries its column's name
  $$('.dt.verdict').forEach((t) => {
    const heads = $$('thead th', t).map((th) => th.textContent);
    $$('tbody tr', t).forEach((tr) => $$('td', tr).forEach((td, k) => td.setAttribute('data-th', heads[k])));
  });
}

/* ------------------------------------------------------------------ photographs: a larger view */
function photoFigs() {
  const dlg = $('#zoom');
  if (!dlg || !dlg.showModal) return;
  const big = $('img', dlg), cap = $('.zoom-cap', dlg);
  $$('.photo-zoom').forEach((b) => b.addEventListener('click', () => {
    const img = $('img', b);
    big.src = img.getAttribute('src');
    big.alt = img.alt;
    big.width = img.getAttribute('width'); big.height = img.getAttribute('height');
    const own = $('.cap-text', b.parentElement) || $('.cap-text', b.closest('figure'));
    cap.textContent = own ? own.textContent : '';
    dlg.showModal();
  }));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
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
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a.figref:not([data-fig])');
    if (!a) return;
    const el = $(a.getAttribute('href'));
    if (el) { e.preventDefault(); bring(el); }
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

[heroFig, crossFig, sizeFig, particleFig, tempFig, prodFig, qualityFig, photoFigs, liveRefs, navSpy].forEach((f) => {
  try { f(); } catch (err) { console.error(f.name, err); }
});
})();
