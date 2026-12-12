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
const easeInOut = (x) => x * x * (3 - 2 * x);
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
const tickText = (v) => String(+v.toFixed(6));
const pathOf = (xs, ys, x, y) => {
  let d = '';
  for (let k = 0; k < xs.length; k++) d += (k ? 'L' : 'M') + x(xs[k]).toFixed(1) + ' ' + y(ys[k]).toFixed(1);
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
    S('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: v === 0 || v === o.y[0] ? 'base' : '' }, grid);
    T(svg, m.l - 8, y(v) + 4, tickText(v), { 'text-anchor': 'end' });
  });
  o.xt.forEach((v, k) => {
    const lab = o.xl ? o.xl[k] : tickText(v);
    S('line', { x1: x(v), x2: x(v), y1: m.t, y2: Hh - m.b, class: v === 0 && o.x[0] < 0 ? 'base' : '' }, grid);
    T(svg, x(v), Hh - m.b + 16, lab, { 'text-anchor': 'middle' });
  });
  T(svg, (m.l + W - m.r) / 2, Hh - 5, o.xn, { 'text-anchor': 'middle' });
  const cy = m.t + (Hh - m.t - m.b) / 2;
  T(svg, 12, cy, o.yn, { 'text-anchor': 'middle', transform: `rotate(-90 12 ${cy})` });
  return { svg, x, y, m, W, Hh, vx: (px) => o.x[0] + (px - m.l) / (W - m.l - m.r) * (o.x[1] - o.x[0]) };
}
const segBind = (name, fn) => $$(`input[name="${name}"]`).forEach((r) => r.addEventListener('change', () => fn(r.value)));
const segSet = (name, v) => $$(`input[name="${name}"]`).forEach((r) => { r.checked = r.value === String(v); });

/* ------------------------------------------------------------------ the record and the report's tables
   DATA comes from data.js, made from the lab's files: the recorded CV scans, and the cycling record
   with the per-cycle values worked out in the lab's spreadsheets. The tables below are typed from
   the report as they stand there. */
const D = DATA;
const WEEKS = { w1: 'Week 1', w2: 'Week 2' };
const T1 = {
  rates: [5, 20, 50, 100],
  groups: [
    { n: 1, el: '0.2 M LiTFSI, organic', mass: '9.3 mg composite, 7.44 mg AC', i: [2.25, 4.05, 0.19, 0.29], c: [0.450, 0.203, 0.004, 0.003], cgc: [48.387, 21.774, 0.409, 0.312], cga: [60.484, 27.218, 0.511, 0.390] },
    { n: 2, el: '1 M KOH', mass: '16.5 mg composite, 13.2 mg AC', i: [5.34, 19.35, 38.53, 43.37], c: [1.068, 0.968, 0.771, 0.434], cgc: [64.700, 58.600, 46.700, 26.300], cga: [80.900, 73.300, 58.400, 32.800] },
    { n: 3, el: '1 M KOH', mass: '5.3 mg composite, 4.24 mg AC', i: [1.840, 6.650, 16.070, 30.660], c: [0.368, 0.333, 0.321, 0.307], cgc: [69.400, 62.700, 60.600, 57.800], cga: [86.800, 78.400, 75.800, 72.300] },
    { n: 4, el: '1 M Na₂SO₄', mass: '53.6 mg composite, 42.88 mg AC', i: [11.81, 17.86, 11.16, 6.99], c: [2.362, 0.893, 0.223, 0.070], cgc: [44.067, 16.660, 4.164, 1.304], cga: [55.084, 20.826, 5.205, 1.630] },
  ],
  params: {
    i: { name: 'Midpt Current (mA)', axis: 'Midpoint current (mA)', d: 2 },
    c: { name: 'C (F)', axis: 'Capacitance C (F)', d: 3 },
    cgc: { name: 'Cg composite (F/g)', axis: 'Cg composite (F/g)', d: 3 },
    cga: { name: 'Cg AC (F/g)', axis: 'Cg AC (F/g)', d: 3 },
  },
};
const T23 = {
  rates: [5, 20, 100],
  w1: { i: [-2.3, -5.07, -3.73], c: [0.46, 0.25, 0.04], cgcell: [14.69, 8.099, 1.19], cg: [58.78, 32.39, 4.76] },
  w2: { i: [-1.85, -5.55, -10.67], c: [0.37, 0.28, 0.11], cgcell: [15.61, 11.71, 4.50], cg: [62.45, 46.84, 18.01] },
  params: {
    cg: { name: 'Cg (F/g)', d: 2 },
    cgcell: { name: 'Cgcell composite (F/g)', d: 2 },
    c: { name: 'C (F)', d: 2 },
    i: { name: 'Discharge @ Midpt (mA)', d: 2 },
  },
};
const T4 = {
  w1: { cgcell: 13.11, cg: 26.22, e: 1.64, p: 452.06, rs: 23.4, eis: 9.2 },
  w2: { cgcell: 17.36, cg: 34.73, e: 2.77, p: 1957.64, rs: 8.77, eis: 3.25 },
};
const figs = {};

/* ------------------------------------------------------------------ hero and Fig. 1: the cell charging and discharging
   The drawing is an illustration. The voltage, the time and the direction of the current are the
   recorded trace of three cycles of the week two coin cell. */
function heroFig() {
  const svg = $('#hero-svg'), tr = D.cyc.w2.trace, N = tr.t.length;
  // how full the cell is at each recorded point: the current is constant, so charge runs with time
  const soc = new Array(N);
  for (let i = 0; i < N;) {
    let j = i;
    while (j + 1 < N && tr.dir[j + 1] === tr.dir[i]) j++;
    for (let k = i; k <= j; k++) {
      const f = tr.t[j] > tr.t[i] ? (tr.t[k] - tr.t[i]) / (tr.t[j] - tr.t[i]) : 0;
      soc[k] = tr.dir[i] > 0 ? f : 1 - f;
    }
    i = j + 1;
  }
  const TOP = 138, BOT = 394, LE = 66, LF = 146, RF = 312, RE = 392;

  // the outside circuit
  S('path', { class: 'h-wire', d: `M60 ${TOP}V44H181M398 ${TOP}V44H277` }, svg);
  S('rect', { class: 'h-box', x: 181, y: 27, width: 96, height: 34, rx: 8 }, svg);
  T(svg, 229, 49, '9 mA', { class: 'h-part', 'text-anchor': 'middle' });
  const flow = S('g', { class: 'h-flow' }, svg);
  const heads = [118, 340].map((ax) => S('path', { class: 'h-head', d: 'M-6 -5L6 0L-6 5Z', transform: `translate(${ax} 44)` }, flow));
  const flowLbl = T(svg, 118, 30, '', { class: 'h-sub', 'text-anchor': 'middle' });

  // the cell
  S('rect', { class: 'h-elyte', x: LF, y: TOP, width: RF - LF, height: BOT - TOP }, svg);
  S('rect', { class: 'h-carbon', x: LE, y: TOP, width: LF - LE, height: BOT - TOP }, svg);
  S('rect', { class: 'h-carbon', x: RF, y: TOP, width: RE - RF, height: BOT - TOP }, svg);
  S('rect', { class: 'h-coll', x: 54, y: TOP, width: 12, height: BOT - TOP }, svg);
  S('rect', { class: 'h-coll', x: RE, y: TOP, width: 12, height: BOT - TOP }, svg);
  S('line', { class: 'h-sep', x1: 229, x2: 229, y1: TOP, y2: BOT }, svg);
  T(svg, 229, TOP - 8, 'Separator', { class: 'h-sub', 'text-anchor': 'middle' });
  T(svg, 106, 414, 'Negative electrode', { 'text-anchor': 'middle' });
  T(svg, 106, 429, 'high surface area carbon', { class: 'h-sub', 'text-anchor': 'middle' });
  T(svg, 352, 414, 'Positive electrode', { 'text-anchor': 'middle' });
  T(svg, 352, 429, 'high surface area carbon', { class: 'h-sub', 'text-anchor': 'middle' });
  T(svg, 229, 414, 'Electrolyte', { 'text-anchor': 'middle' });

  // charge on the electrodes, and the ions that come to meet it
  const SLOTS = 11, slotY = (k) => 152 + k * 22.8;
  const eNeg = S('g', { class: 'h-charge' }, svg), ePos = S('g', { class: 'h-charge' }, svg);
  for (let k = 0; k < SLOTS; k++) {
    T(eNeg, LF - 12, slotY(k) + 4.5, '−', { 'text-anchor': 'middle' });
    T(ePos, RF + 12, slotY(k) + 4.5, '+', { 'text-anchor': 'middle' });
  }
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cells = [];
  [172, 206, 252, 286].forEach((cx) => { for (let r = 0; r < 6; r++) cells.push([cx + (rnd() - 0.5) * 12, 160 + r * 42 + (rnd() - 0.5) * 16]); });
  for (let k = cells.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [cells[k], cells[j]] = [cells[j], cells[k]]; }
  const ions = [];
  for (let k = 0; k < SLOTS * 2; k++) {
    const pos = k % 2 === 0, slot = Math.floor(k / 2);
    const g = S('g', { class: 'h-ion ' + (pos ? 'pos' : 'neg') }, svg);
    S('circle', { r: 8 }, g);
    T(g, 0, 4, pos ? '+' : '−', { 'text-anchor': 'middle' });
    ions.push({ g, home: cells[k], to: [pos ? LF + 11 : RF - 11, slotY(slot)] });
  }

  // readouts and the scrub track
  const oV = $('#hero-v'), oStep = $('#hero-step'), oTime = $('#hero-time');
  const input = $('#hero-t'), track = $('#fig1 .scrub-track'), head = $('#fig1 .scrub-head'), mini = $('#hero-mini'), play = $('#hero-play');
  input.max = N - 1;
  mini.setAttribute('viewBox', '0 0 120 50');
  mini.setAttribute('preserveAspectRatio', 'none');
  const tMax = tr.t[N - 1];
  S('path', { class: 'mini-v', 'vector-effect': 'non-scaling-stroke', d: pathOf(tr.t, tr.v, (t) => t / tMax * 120, (v) => 46 - v / 1.4 * 42) }, mini);

  let at = 0;
  const render = () => {
    const i = at, f = easeInOut(soc[i]), up = tr.dir[i] > 0;
    oV.textContent = tr.v[i].toFixed(2);
    oStep.textContent = up ? 'Charging' : 'Discharging';
    oTime.textContent = tr.t[i].toFixed(1) + ' s';
    input.value = i;
    head.style.left = (tr.t[i] / tMax * 100) + '%';
    ions.forEach((n) => {
      const px = n.home[0] + (n.to[0] - n.home[0]) * f, py = n.home[1] + (n.to[1] - n.home[1]) * f;
      n.g.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
    });
    eNeg.style.opacity = ePos.style.opacity = (0.12 + 0.88 * soc[i]).toFixed(2);
    heads.forEach((h, k) => h.setAttribute('transform', `translate(${k ? 340 : 118} 44) rotate(${up ? 180 : 0})`));
    flowLbl.textContent = up ? 'electrons in' : 'electrons out';
  };
  const setAt = (i) => { const v = clamp(Math.round(i), 0, N - 1); if (v !== at) { at = v; render(); } };
  render();

  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; play.dataset.on = '0'; play.setAttribute('aria-label', 'Charge and discharge the cell'); };
  const start = () => {
    if (at >= N - 1) setAt(0);
    play.dataset.on = '1';
    play.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { if (at >= N - 1) stop(); else setAt(at + 1); }, 120);
  };
  play.addEventListener('click', () => (timer ? stop() : start()));
  input.addEventListener('input', () => { stop(); setAt(+input.value); });
  const fromPointer = (e) => {
    const r = track.getBoundingClientRect(), t = clamp((e.clientX - r.left) / r.width, 0, 1) * tMax;
    let best = 0;
    for (let k = 1; k < N; k++) if (Math.abs(tr.t[k] - t) < Math.abs(tr.t[best] - t)) best = k;
    setAt(best);
  };
  track.addEventListener('pointerdown', (e) => { stop(); track.setPointerCapture(e.pointerId); fromPointer(e); input.focus({ preventScroll: true }); });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) fromPointer(e); });

  figs.fig1 = { el: $('#fig1'), set(o) { stop(); if (o.play) { setAt(0); start(); } } };
}

/* ------------------------------------------------------------------ equations 1 and 2 */
function eqFig() {
  const EPS0 = 8.854e-12, DEF = { sa: 2000, d: 1, eps: 78.4 };
  const st = Object.assign({}, DEF);
  const host = $('#e-bars'), iSa = $('#e-sa'), iD = $('#e-d'), iEps = $('#e-eps'), reset = $('#e-reset');
  const ROWS = [
    { head: 'One electrode, C_G' },
    { label: 'Equation 1', eq: 'cg', cls: 'b-eq' },
    { label: 'Week 2, measured', val: T4.w2.cg, cls: 'b-w2' },
    { label: 'Week 1, measured', val: T4.w1.cg, cls: 'b-w1' },
    { head: 'The cell, C_G,cell' },
    { label: 'Equation 2', eq: 'cell', cls: 'b-eq' },
    { label: 'Week 2, measured', val: T4.w2.cgcell, cls: 'b-w2' },
    { label: 'Week 1, measured', val: T4.w1.cgcell, cls: 'b-w1' },
  ];
  const render = () => {
    const cg = st.eps * EPS0 * st.sa / (st.d * 1e-9), cell = cg / 4;
    iSa.value = st.sa; iD.value = st.d; iEps.value = st.eps;
    [iSa, iD, iEps].forEach(setFill);
    $('#e-sa-o').textContent = st.sa + ' m²/g';
    $('#e-d-o').textContent = st.d.toFixed(2) + ' nm';
    $('#e-eps-o').textContent = st.eps.toFixed(1);
    $('#e-cg').textContent = int(cg) + ' F/g';
    $('#e-cell').textContent = int(cell) + ' F/g';
    const share = T4.w2.cgcell / cell * 100;
    $('#e-share').textContent = (share >= 10 ? share.toFixed(0) : share.toFixed(1)) + '%';
    reset.disabled = st.sa === DEF.sa && st.d === DEF.d && st.eps === DEF.eps;

    host.textContent = '';
    const W = Math.max(280, host.clientWidth), X0 = 132, XR = W - 74, RH = 23;
    const tk = ticks(0, cg, 4), top = Math.max(cg, tk[tk.length - 1]);
    const bx = (v) => X0 + v / top * (XR - X0);
    const Hh = ROWS.length * RH + 34;
    const svg = S('svg', { class: 'plot e-svg', viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img', 'aria-label': `Bars comparing the capacitance from the equations with the measured values. Equation 1 gives ${int(cg)} farads per gram for one electrode and equation 2 gives ${int(cell)} for the cell. The measured values are ${T4.w2.cg} and ${T4.w1.cg} for the electrode, and ${T4.w2.cgcell} and ${T4.w1.cgcell} for the cell.` }, host);
    const grid = S('g', { class: 'grid' }, svg);
    tk.forEach((v) => {
      S('line', { x1: bx(v), x2: bx(v), y1: 4, y2: Hh - 28, class: v === 0 ? 'base' : '' }, grid);
      T(svg, bx(v), Hh - 13, int(v), { 'text-anchor': 'middle' });
    });
    T(svg, XR + 8, Hh - 13, 'F/g');
    ROWS.forEach((r, k) => {
      const y = k * RH + 4;
      if (r.head) { T(svg, 0, y + 16, r.head.replace('C_G,cell', 'C').replace('C_G', 'C'), { class: 'e-head' }).appendChild(Object.assign(S('tspan', { dy: 3, 'font-size': '0.78em' }), { textContent: r.head.includes('cell') ? 'G,cell' : 'G' })); return; }
      const v = r.eq ? (r.eq === 'cg' ? cg : cell) : r.val;
      T(svg, X0 - 8, y + 15, r.label, { 'text-anchor': 'end', class: 'e-lbl' });
      S('rect', { class: 'e-bar ' + r.cls, x: X0, y: y + 3, width: Math.max(1.5, bx(v) - X0), height: RH - 8, rx: 2 }, svg);
      T(svg, Math.min(bx(v) + 7, W - 4), y + 15, r.eq ? int(v) : v.toFixed(2), { class: 'e-val', 'text-anchor': bx(v) + 60 > W ? 'end' : 'start' });
    });
  };
  iSa.addEventListener('input', () => { st.sa = +iSa.value; render(); });
  iD.addEventListener('input', () => { st.d = +iD.value; render(); });
  iEps.addEventListener('input', () => { st.eps = +iEps.value; render(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF); render(); });
  onResize(host, render);
  figs.figE = { el: $('#figE'), set(o) { if (o.reset) Object.assign(st, DEF); render(); } };
}

/* ------------------------------------------------------------------ Table 1: the four groups */
function tab1Fig() {
  const host = $('#t1-plot'), tableHost = $('#t1-table'), tableBtn = $('#t1-table-btn'), list = $('#t1-groups');
  const DEF = { param: 'i', focus: 0 };
  const st = Object.assign({ table: false }, DEF);

  // the table as it stands in the report
  const tbl = H('table', 'dt');
  tbl.appendChild(H('caption', '', 'Table 1 as it stands in the report. Voltage range -0.5 to 0.1 V'));
  const hr = H('tr');
  ['Group', 'Parameter', '5 mV/s', '20 mV/s', '50 mV/s', '100 mV/s'].forEach((t) => hr.appendChild(H('th', '', t)));
  tbl.appendChild(H('thead')).appendChild(hr);
  const tb = tbl.appendChild(H('tbody'));
  T1.groups.forEach((g) => Object.keys(T1.params).forEach((p, k) => {
    const tr = H('tr');
    tr.dataset.g = g.n; tr.dataset.p = p;
    tr.appendChild(H('td', '', k === 0 ? 'Group ' + g.n : ''));
    tr.appendChild(H('td', 'name', T1.params[p].name));
    g[p].forEach((v) => tr.appendChild(H('td', '', v.toFixed(T1.params[p].d))));
    tb.appendChild(tr);
  }));
  tableHost.appendChild(tbl);

  // the four groups underneath, which also pick one out
  const btns = T1.groups.map((g) => {
    const li = H('li'), b = H('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    const sw = S('svg', { viewBox: '0 0 30 12', class: 'g-sw', 'aria-hidden': 'true' });
    S('line', { class: 'ln g' + g.n, x1: 1, x2: 29, y1: 6, y2: 6 }, sw);
    S('circle', { class: 'pt g' + g.n, cx: 15, cy: 6, r: 3.4 }, sw);
    b.appendChild(sw);
    b.appendChild(H('b', '', 'Group ' + g.n + (g.n === 1 ? ', this report' : '')));
    b.appendChild(H('span', '', g.el));
    b.appendChild(H('small', '', g.mass));
    b.addEventListener('click', () => { st.focus = st.focus === g.n ? 0 : g.n; render(); });
    li.appendChild(b); list.appendChild(li);
    return b;
  });

  let lines = [];
  const draw = () => {
    const p = T1.params[st.param], max = Math.max(...T1.groups.map((g) => Math.max(...g[st.param])));
    const yt = ticks(0, max, 5), top = Math.max(max, yt[yt.length - 1]);
    const f = frame(host, { x: [-0.25, 3.45], y: [0, top], xt: [0, 1, 2, 3], xl: T1.rates.map(String), yt, xn: 'Scan rate (mV/s)', yn: p.axis, label: `${p.axis} against scan rate for the four groups, from Table 1.` });
    lines = T1.groups.map((g) => {
      const grp = S('g', { class: 't1-line' }, f.svg), xs = [0, 1, 2, 3];
      S('path', { class: 'ln g' + g.n, d: pathOf(xs, g[st.param], f.x, f.y) }, grp);
      xs.forEach((k) => S('circle', { class: 'pt g' + g.n, cx: f.x(k), cy: f.y(g[st.param][k]), r: 3.8 }, grp));
      T(grp, f.x(3) + 9, f.y(g[st.param][3]) + 4, String(g.n), { class: 'lbl strong' });
      return grp;
    });
    // keep the labels at the right from sitting on each other
    const lab = lines.map((l) => $('text', l)).sort((a, b) => +a.getAttribute('y') - +b.getAttribute('y'));
    for (let k = 1; k < lab.length; k++) if (+lab[k].getAttribute('y') - +lab[k - 1].getAttribute('y') < 12) lab[k].setAttribute('y', +lab[k - 1].getAttribute('y') + 12);
    paint();
  };
  const paint = () => {
    lines.forEach((l, k) => l.setAttribute('data-dim', st.focus && st.focus !== k + 1 ? '1' : '0'));
    btns.forEach((b, k) => b.setAttribute('aria-pressed', String(st.focus === k + 1)));
    $$('tr', tb).forEach((tr) => tr.setAttribute('data-on', tr.dataset.p === st.param && (!st.focus || +tr.dataset.g === st.focus) ? '1' : '0'));
  };
  const render = () => {
    segSet('t1-param', st.param);
    tableHost.hidden = !st.table;
    tableBtn.setAttribute('aria-pressed', String(st.table));
    draw();
  };
  segBind('t1-param', (v) => { st.param = v; render(); });
  tableBtn.addEventListener('click', () => { st.table = !st.table; render(); });
  onResize(host, render);
  figs.tab1 = { el: $('#tab1'), set(o) { if (o.reset) Object.assign(st, DEF); if (o.param) st.param = o.param; render(); } };
}

/* ------------------------------------------------------------------ Figs. 2 and 3: the CV scans */
function cvFig() {
  const host = $('#f2-plot'), note = $('#f2-note'), ratesHost = $('#f2-rates'), derived = $('#f2-derived'), legend = $('#f2-legend');
  const play = $('#f2-play'), reset = $('#f2-reset');
  const SET = {
    ni: { name: 'Ni foam electrode', x: [-0.5, 0.1], xt: [-0.5, -0.4, -0.3, -0.2, -0.1, 0, 0.1], mid: -0.2, rates: [5, 20, 50, 100] },
    cell: { name: 'Coin cell', x: [0, 1], xt: [0, 0.2, 0.4, 0.6, 0.8, 1], mid: 0.5, rates: [5, 20, 100] },
  };
  // what the report's tables list for the same scans: midpoint current in mA and C in F, as written
  const REP = {
    ni: { w1: { src: 'Table 1', 5: [2.25, 0.450], 20: [4.05, 0.203], 50: [0.19, 0.004], 100: [0.29, 0.003] } },
    cell: { w1: { src: 'Table 2', 5: [-2.3, 0.46], 20: [-5.07, 0.25], 100: [-3.73, 0.04] }, w2: { src: 'Table 3', 5: [-1.85, 0.37], 20: [-5.55, 0.28], 100: [-10.67, 0.11] } },
  };
  const DEF = { setup: 'ni', week: 'w1', rate: 20 };
  const st = Object.assign({}, DEF);
  let u = 0, raf = 0, geo = null;

  const midI = (c, vm) => {
    let k = 0;
    for (let j = 1; j < c.v.length; j++) if (c.v[j] > c.v[k]) k = j;
    for (let j = k; j < c.v.length - 1; j++) {
      const a = c.v[j], b = c.v[j + 1];
      if (a !== b && (a - vm) * (b - vm) <= 0) return c.i[j] + (c.i[j + 1] - c.i[j]) * (vm - a) / (b - a);
    }
    return null;
  };
  const shown = () => (st.week === 'both' ? ['w1', 'w2'] : [st.week]);
  const curve = (w, r) => D.cv[st.setup][w][r || st.rate];

  const buildRates = () => {
    ratesHost.textContent = '';
    SET[st.setup].rates.forEach((r) => {
      const l = H('label'), inp = H('input');
      inp.type = 'radio'; inp.name = 'f2-rate'; inp.value = r; inp.checked = r === st.rate;
      inp.addEventListener('change', () => { st.rate = r; stopSweep(); u = 0; render(); });
      l.appendChild(inp); l.appendChild(H('span', '', String(r)));
      ratesHost.appendChild(l);
    });
  };

  const draw = () => {
    const cfg = SET[st.setup];
    // the current axis fits every scan rate of the weeks shown, so it holds still while the rate changes
    let peak = 0;
    shown().forEach((w) => cfg.rates.forEach((r) => curve(w, r).i.forEach((v) => { if (Math.abs(v) > peak) peak = Math.abs(v); })));
    const lim = Math.ceil(peak / 5) * 5;
    const f = frame(host, { x: cfg.x, y: [-lim, lim], xt: cfg.xt, yt: ticks(-lim, lim, 5), xn: 'Voltage (V)', yn: 'Current (mA)', label: `Current against voltage for the ${cfg.name.toLowerCase()} at ${st.rate} millivolts per second, ${st.week === 'both' ? 'weeks 1 and 2' : WEEKS[st.week].toLowerCase()}.` });
    // the other scan rates of the same week, quietly
    if (st.week !== 'both') cfg.rates.filter((r) => r !== st.rate).forEach((r) => {
      const c = curve(st.week, r), g = S('g', { class: 'cv-ghost' }, f.svg);
      S('path', { class: 'ln', d: pathOf(c.v, c.i, f.x, f.y) }, g);
    });
    S('line', { class: 'cv-mid', x1: f.x(cfg.mid), x2: f.x(cfg.mid), y1: f.m.t, y2: f.Hh - f.m.b }, f.svg);
    T(f.svg, f.x(cfg.mid) + 6, f.m.t + 11, 'midpoint', { class: 'lbl mid' });
    const dots = shown().map((w) => {
      const c = curve(w);
      S('path', { class: 'halo', 'stroke-width': 5.5, d: pathOf(c.v, c.i, f.x, f.y) }, f.svg);
      S('path', { class: 'ln cv-sel ' + w, d: pathOf(c.v, c.i, f.x, f.y) }, f.svg);
      return { w, c };
    });
    dots.forEach((d) => {
      const im = midI(d.c, cfg.mid);
      if (im != null) S('circle', { class: 'cv-midpt', cx: f.x(cfg.mid), cy: f.y(im), r: 5 }, f.svg);
      d.dot = S('circle', { class: 'cv-dot ' + d.w, r: 5.5 }, f.svg);
    });
    geo = { f, dots };
    place();
  };
  const place = () => {
    if (!geo) return;
    const cfg = SET[st.setup], live = u > 0;
    const parts = [];
    geo.dots.forEach((d) => {
      const pos = u * (d.c.v.length - 1), k = Math.min(d.c.v.length - 2, Math.floor(pos)), t = pos - k;
      const v = d.c.v[k] + (d.c.v[k + 1] - d.c.v[k]) * t, i = d.c.i[k] + (d.c.i[k + 1] - d.c.i[k]) * t;
      d.dot.setAttribute('cx', geo.f.x(v)); d.dot.setAttribute('cy', geo.f.y(i));
      d.dot.style.display = live ? '' : 'none';
      parts.push({ w: d.w, v, i, up: d.c.v[k + 1] >= d.c.v[k] });
    });
    if (!live) { note.textContent = 'Each loop runs up the voltage range and back. Trace the sweep to follow one in order.'; return; }
    const total = 2 * (cfg.x[1] - cfg.x[0]) / (st.rate / 1000);
    const cur = parts.map((p) => (parts.length > 1 ? WEEKS[p.w] + ' ' : '') + p.i.toFixed(2) + ' mA').join(', ');
    note.textContent = `${parts[0].up ? 'Sweeping up' : 'Sweeping back down'} at ${parts[0].v.toFixed(2)} V. ${cur}. ${int(u * total)} s into a ${int(total)} s loop.`;
  };
  const stopSweep = () => { cancelAnimationFrame(raf); raf = 0; play.dataset.on = '0'; };
  const startSweep = () => {
    if (still()) { u = 0.5; place(); return; }
    if (u >= 1) u = 0;
    play.dataset.on = '1';
    let last = 0;
    const tick = (now) => {
      if (!last) last = now;
      u = Math.min(1, u + (now - last) / 7000); last = now;
      place();
      if (u >= 1) { stopSweep(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const row = (dt, dd, cls) => { const d = H('div', cls || ''); d.appendChild(H('dt', '', dt)); d.appendChild(H('dd', '', dd)); return d; };
  const render = () => {
    const cfg = SET[st.setup];
    if (!cfg.rates.includes(st.rate)) st.rate = 20;
    segSet('f2-setup', st.setup); segSet('f2-week', st.week);
    buildRates();
    legend.textContent = '';
    shown().forEach((w) => {
      const it = H('span', 'it');
      it.appendChild(H('span', 'lk lk-' + w));
      it.appendChild(document.createTextNode(`${WEEKS[w]}, ${st.rate} mV/s`));
      legend.appendChild(it);
    });
    if (st.week !== 'both') { const it = H('span', 'it'); it.appendChild(H('span', 'lk lk-ghost')); it.appendChild(document.createTextNode('The other scan rates')); legend.appendChild(it); }
    const mk = H('span', 'it'); mk.appendChild(H('span', 'dotk')); mk.appendChild(document.createTextNode('Discharge current at the midpoint')); legend.appendChild(mk);
    derived.textContent = '';
    shown().forEach((w) => {
      const im = midI(curve(w), cfg.mid), cap = Math.abs(im) / st.rate, rep = REP[st.setup][w] && REP[st.setup][w][st.rate];
      derived.appendChild(row(WEEKS[w] + ', at the midpoint', im.toFixed(2) + ' mA', 'head'));
      derived.appendChild(row('C = current / scan rate', cap.toFixed(3) + ' F'));
      derived.appendChild(row(rep ? REP[st.setup][w].src + ' lists' : 'In the report', rep ? `${rep[0]} mA, ${rep[1]} F` : 'Not tabled'));
    });
    reset.disabled = st.setup === DEF.setup && st.week === DEF.week && st.rate === DEF.rate && u === 0;
    draw();
  };
  segBind('f2-setup', (v) => { st.setup = v; stopSweep(); u = 0; render(); });
  segBind('f2-week', (v) => { st.week = v; stopSweep(); u = 0; render(); });
  play.addEventListener('click', () => { if (raf) stopSweep(); else startSweep(); reset.disabled = false; });
  reset.addEventListener('click', () => { stopSweep(); u = 0; Object.assign(st, DEF); render(); });
  onResize(host, render);
  figs.fig2 = {
    el: $('#fig2'),
    set(o) {
      stopSweep(); u = 0;
      if (o.reset) Object.assign(st, DEF);
      ['setup', 'week', 'rate'].forEach((k) => { if (o[k] != null) st[k] = o[k]; });
      render();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 4: extended range testing */
function extFig() {
  const host = $('#f4-plot'), seg = $('#f4-seg'), E = D.cv.ext, DEF = 4;
  let sel = DEF;
  const name = (e) => `${e.lo} to ${e.hi} V`;
  E.forEach((e, k) => {
    const l = H('label'), inp = H('input');
    inp.type = 'radio'; inp.name = 'f4-sel'; inp.value = k; inp.checked = k === sel;
    inp.addEventListener('change', () => { sel = k; render(); });
    l.appendChild(inp);
    const sp = H('span'); sp.appendChild(H('i', 'wk w' + e.week)); sp.appendChild(document.createTextNode(name(e)));
    l.appendChild(sp);
    seg.appendChild(l);
  });
  const render = () => {
    segSet('f4-sel', sel);
    const e = E[sel];
    const f = frame(host, { x: [-1.4, 1.4], y: [-60, 50], xt: [-1, -0.5, 0, 0.5, 1], yt: [-60, -40, -20, 0, 20, 40], xn: 'Voltage (V)', yn: 'Current (mA)', label: `Extended range CV scans at 20 millivolts per second. The scan from ${name(e)} is picked out.` });
    E.forEach((c, k) => { if (k !== sel) S('path', { class: 'ln ext w' + c.week, d: pathOf(c.v, c.i, f.x, f.y) }, f.svg); });
    S('path', { class: 'halo', 'stroke-width': 5.5, d: pathOf(e.v, e.i, f.x, f.y) }, f.svg);
    S('path', { class: 'ln cv-sel w' + e.week, d: pathOf(e.v, e.i, f.x, f.y) }, f.svg);
    let lo = 0, hi = 0;
    e.v.forEach((v, k) => { if (v < e.v[lo] || (v === e.v[lo] && e.i[k] < e.i[lo])) lo = k; if (v > e.v[hi] || (v === e.v[hi] && e.i[k] > e.i[hi])) hi = k; });
    [lo, hi].forEach((k) => S('circle', { class: 'cv-midpt', cx: f.x(e.v[k]), cy: f.y(e.i[k]), r: 4.5 }, f.svg));
    $('#f4-el').textContent = e.week === 1 ? 'Organic, week 1' : 'Aqueous, week 2';
    $('#f4-w').textContent = (e.hi - e.lo).toFixed(1) + ' V';
    $('#f4-lo').textContent = e.i[lo].toFixed(1) + ' mA';
    $('#f4-hi').textContent = e.i[hi].toFixed(1) + ' mA';
  };
  onResize(host, render);
  figs.fig4 = { el: $('#fig4'), set(o) { if (o.sel != null) sel = o.sel; render(); } };
}

/* ------------------------------------------------------------------ Tables 2 and 3: the coin cell by CV */
function tab23Fig() {
  const host = $('#t23-plot'), tableHost = $('#t23-table'), tableBtn = $('#t23-table-btn');
  const DEF = { param: 'cg' };
  const st = Object.assign({ table: false }, DEF);
  [['w1', 'Table 2, week 1 coin cell'], ['w2', 'Table 3, week 2 coin cell']].forEach(([w, cap]) => {
    const tbl = H('table', 'dt');
    tbl.appendChild(H('caption', '', cap + '. Voltage range 0 to 1 V'));
    const hr = H('tr');
    ['Scan rate (mV/s)', 'Discharge @ Midpt (mA)', 'C (F)', 'Cgcell composite (F/g)', 'Cg (F/g)'].forEach((t) => hr.appendChild(H('th', '', t)));
    tbl.appendChild(H('thead')).appendChild(hr);
    const tb = tbl.appendChild(H('tbody'));
    T23.rates.forEach((r, k) => {
      const tr = H('tr');
      [String(r), T23[w].i[k].toFixed(2), T23[w].c[k].toFixed(2), String(T23[w].cgcell[k]), T23[w].cg[k].toFixed(2)].forEach((t) => tr.appendChild(H('td', '', t)));
      tb.appendChild(tr);
    });
    tableHost.appendChild(tbl);
  });
  const render = () => {
    segSet('t23-param', st.param);
    tableHost.hidden = !st.table;
    tableBtn.setAttribute('aria-pressed', String(st.table));
    const p = T23.params[st.param], all = T23.w1[st.param].concat(T23.w2[st.param]);
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all);
    const yt = ticks(lo, hi, 4), y0 = Math.min(lo, yt[0]), y1 = Math.max(hi, yt[yt.length - 1]);
    const f = frame(host, { x: [-0.3, 2.3], y: [y0 - (lo < 0 ? (y1 - y0) * 0.12 : 0), y1 + (hi > 0 ? (y1 - y0) * 0.12 : 0)], xt: [0, 1, 2], xl: T23.rates.map(String), yt, xn: 'Scan rate (mV/s)', yn: p.name, label: `${p.name} against scan rate for the week 1 and week 2 coin cells, from Tables 2 and 3.` });
    ['w1', 'w2'].forEach((w) => {
      const v = T23[w][st.param], other = T23[w === 'w1' ? 'w2' : 'w1'][st.param];
      S('path', { class: 'ln cv-sel ' + w, d: pathOf([0, 1, 2], v, f.x, f.y) }, f.svg);
      v.forEach((val, k) => {
        S('circle', { class: 'pt ' + w, cx: f.x(k), cy: f.y(val), r: 4.2 }, f.svg);
        const above = val >= other[k];
        T(f.svg, f.x(k), f.y(val) + (above ? -9 : 17), String(val), { 'text-anchor': 'middle', class: 'lbl strong' });
      });
    });
  };
  segBind('t23-param', (v) => { st.param = v; render(); });
  tableBtn.addEventListener('click', () => { st.table = !st.table; render(); });
  onResize(host, render);
  figs.tab23 = { el: $('#tab23'), set(o) { if (o.reset) Object.assign(st, DEF); if (o.param) st.param = o.param; render(); } };
}

/* ------------------------------------------------------------------ Table 4: charge and discharge cycling */
function tab4Fig() {
  const host = $('#t4-plot'), reset = $('#t4-reset'), dOne = $('#t4-derived'), dAll = $('#t4-derived-all');
  const C = D.cyc, SETP = { w1: { vmax: 1.5, i: 9.99 }, w2: { vmax: 1.3, i: 9 } };
  const DEF = { view: 'one', week: 'w2', metric: 'c' };
  const st = Object.assign({}, DEF);
  const MET = { c: { name: 'Capacitance (F)', y: [0.28, 0.38], yt: [0.28, 0.3, 0.32, 0.34, 0.36, 0.38], d: 3, unit: 'F' }, rs: { name: 'Rs (ohms)', y: [0, 30], yt: [0, 5, 10, 15, 20, 25, 30], d: 2, unit: 'ohms' } };

  // Table 4 as it stands in the report
  const tbl = H('table', 'dt t4');
  tbl.appendChild(H('caption', '', 'Table 4 as it stands in the report'));
  const hr = H('tr');
  ['', 'Cg Cell (F/g)', 'Cg (F/g)', 'Energy Density (Wh/kg)', 'Power Density (W/kg)', 'Rs (CC-CD)', 'Rs (EIS)'].forEach((t) => hr.appendChild(H('th', '', t)));
  tbl.appendChild(H('thead')).appendChild(hr);
  const tb = tbl.appendChild(H('tbody'));
  ['w1', 'w2'].forEach((w) => {
    const tr = H('tr'), r = T4[w];
    tr.appendChild(H('td', '', WEEKS[w] + ' Coin Cell'));
    [r.cgcell, r.cg, r.e, r.p, r.rs, r.eis].forEach((v) => tr.appendChild(H('td', '', String(v))));
    tb.appendChild(tr);
  });
  $('#t4-table').appendChild(tbl);

  const row = (host2, dt, dd, cls) => { const d = H('div', cls || ''); d.appendChild(H('dt', '', dt)); d.appendChild(H('dd', '', dd)); host2.appendChild(d); };
  let geo = null;
  const drawOne = () => {
    const tMax = Math.max(C.w1.trace.t[C.w1.trace.t.length - 1], C.w2.trace.t[C.w2.trace.t.length - 1]);
    const f = frame(host, { x: [0, Math.ceil(tMax / 20) * 20], y: [0, 1.6], xt: ticks(0, tMax, 6), yt: [0, 0.4, 0.8, 1.2, 1.6], xn: 'Time (s)', yn: 'Cell voltage (V)', label: 'Recorded cell voltage against time over three charge and discharge cycles, for the week 1 and week 2 coin cells.' });
    ['w1', 'w2'].forEach((w) => S('path', { class: 'ln cv-sel thin ' + w, 'data-dim': w === st.week ? '0' : '1', d: pathOf(C[w].trace.t, C[w].trace.v, f.x, f.y) }, f.svg));
    // the voltage drop when the current reverses, for the chosen cell
    const tr = C[st.week].trace, s = C[st.week].steps[0], sp = SETP[st.week];
    let k = 0;
    while (k < tr.dir.length - 1 && !(tr.dir[k] > 0 && tr.dir[k + 1] < 0)) k++;
    const px = f.x(tr.t[k]), y1 = f.y(tr.v[k]), y2 = f.y(s.start);
    S('path', { class: 'drop', d: `M${px - 6} ${y1}H${px + 6}M${px} ${y1}V${y2}M${px - 6} ${y2}H${px + 6}` }, f.svg);
    T(f.svg, px + 10, (y1 + y2) / 2 + 4, `drop ${(sp.vmax - s.start).toFixed(3)} V`, { class: 'lbl mid' });
    const dv = sp.vmax - s.start, di = 2 * sp.i;
    dOne.textContent = '';
    row(dOne, `${WEEKS[st.week]}, cycle ${s.cycle}`, '', 'head');
    row(dOne, 'Charged to', sp.vmax.toFixed(2) + ' V');
    row(dOne, 'Discharge starts at', s.start.toFixed(3) + ' V');
    row(dOne, 'Voltage drop', dv.toFixed(3) + ' V');
    row(dOne, 'Step in current', di.toFixed(2) + ' mA');
    row(dOne, 'Rs = drop / step', (dv / (di / 1000)).toFixed(2) + ' ohms');
    row(dOne, 'Capacity discharged', s.q.toFixed(3) + ' C');
    row(dOne, 'C = capacity / voltage change', s.c.toFixed(3) + ' F');
    $('#t4-lg-w1').textContent = ''; $('#t4-lg-w2').textContent = '';
    geo = null;
  };
  const drawAll = () => {
    const m = MET[st.metric];
    const f = frame(host, { x: [0, 7000], y: m.y, xt: [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000], xl: ['0', '1,000', '2,000', '3,000', '4,000', '5,000', '6,000', '7,000'], yt: m.yt, xn: 'Cycle', yn: m.name, label: `${m.name} for every recorded cycle of the week 1 and week 2 coin cells, in bins of ten cycles.` });
    if (st.metric === 'rs') {
      S('line', { class: 'goal', x1: f.m.l, x2: f.W - f.m.r, y1: f.y(20), y2: f.y(20) }, f.svg);
      T(f.svg, f.W - f.m.r - 4, f.y(20) - 6, 'the goal: under 20 ohms', { 'text-anchor': 'end', class: 'lbl mid' });
    }
    const ser = {};
    ['w1', 'w2'].forEach((w) => {
      const b = C[w].bins[st.metric], xs = b.map((_, k) => Math.min(C[w].cycles, k * C[w].bin + C[w].bin / 2));
      S('path', { class: 'ln cv-sel thin ' + w, d: pathOf(xs, b.map((v) => clamp(v, m.y[0], m.y[1])), f.x, f.y) }, f.svg);
      const mean = C[w].means[st.metric], xe = f.x(C[w].cycles);
      S('line', { class: 'avg ' + w, x1: f.m.l, x2: xe, y1: f.y(mean), y2: f.y(mean) }, f.svg);
      T(f.svg, Math.min(xe + 6, f.W - f.m.r), f.y(mean) + (w === 'w1' ? -8 : 16), 'average ' + mean.toFixed(m.d), { class: 'lbl strong', 'text-anchor': xe + 90 > f.W ? 'end' : 'start' });
      ser[w] = { b, xs };
    });
    const cross = S('g', { class: 'cross' }, f.svg);
    const cv = S('line', { class: 'v', y1: f.m.t, y2: f.Hh - f.m.b }, cross);
    const c1 = S('circle', { class: 'pt w1', r: 4.5 }, cross), c2 = S('circle', { class: 'pt w2', r: 4.5 }, cross);
    cross.style.display = 'none';
    geo = { f, ser, cross, cv, c1, c2, m };
    const pick = (e) => {
      const r = f.svg.getBoundingClientRect(), cyc = clamp(f.vx((e.clientX - r.left) / r.width * f.W), 1, C.w2.cycles);
      cross.style.display = '';
      cv.setAttribute('x1', f.x(cyc)); cv.setAttribute('x2', f.x(cyc));
      [['w1', c1], ['w2', c2]].forEach(([w, dot]) => {
        const k = Math.min(ser[w].b.length - 1, Math.floor((cyc - 1) / C[w].bin)), inside = cyc <= C[w].cycles;
        dot.style.display = inside ? '' : 'none';
        if (inside) { dot.setAttribute('cx', f.x(cyc)); dot.setAttribute('cy', f.y(clamp(ser[w].b[k], m.y[0], m.y[1]))); }
        $('#t4-lg-' + w).textContent = inside ? `${ser[w].b[k].toFixed(m.d)} ${m.unit} near cycle ${int(cyc)}` : 'stopped at ' + int(C[w].cycles);
      });
    };
    f.svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });
    f.svg.addEventListener('pointerdown', pick);
    f.svg.addEventListener('pointerleave', () => { cross.style.display = 'none'; $('#t4-lg-w1').textContent = ''; $('#t4-lg-w2').textContent = ''; });
    dAll.textContent = '';
    ['w1', 'w2'].forEach((w) => {
      row(dAll, `${WEEKS[w]}, ${int(C[w].cycles)} discharges`, '', 'head');
      row(dAll, 'Average over all of them', C[w].means[st.metric].toFixed(m.d) + ' ' + m.unit);
      row(dAll, 'Lowest and highest bin', Math.min(...C[w].bins[st.metric]).toFixed(m.d) + ' to ' + Math.max(...C[w].bins[st.metric]).toFixed(m.d));
    });
    row(dAll, 'Both tests were set to run 10,000 cycles and were stopped at the counts above.', '', 'src');
  };
  const render = () => {
    segSet('t4-view', st.view); segSet('t4-week', st.week); segSet('t4-metric', st.metric);
    $('#t4-rail-one').hidden = st.view !== 'one';
    $('#t4-rail-all').hidden = st.view !== 'all';
    reset.disabled = st.view === DEF.view && st.week === DEF.week && st.metric === DEF.metric;
    if (st.view === 'one') drawOne(); else drawAll();
  };
  segBind('t4-view', (v) => { st.view = v; render(); });
  segBind('t4-week', (v) => { st.week = v; render(); });
  segBind('t4-metric', (v) => { st.metric = v; render(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF); render(); });
  onResize(host, render);
  figs.tab4 = {
    el: $('#tab4'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      ['view', 'week', 'metric'].forEach((k) => { if (o[k] != null) st[k] = o[k]; });
      render();
    },
  };
}

/* ------------------------------------------------------------------ Tables 5 and 6 beside the coin cells */
function cmpFig() {
  const host = $('#t56-cmp'), C = D.cyc;
  const sets = [
    { name: 'Capacitance (F)', rows: [['Commercial SC, 50 mA', 1.11, 'eq', '1.11'], ['Commercial SC, 20 mA', 1.13, 'eq', '1.13'], ['Week 2 coin cell', C.w2.means.c, 'w2', C.w2.means.c.toFixed(2)], ['Week 1 coin cell', C.w1.means.c, 'w1', C.w1.means.c.toFixed(2)]] },
    { name: 'R<sub>s</sub> (ohms)', rows: [['Commercial SC, 50 mA', 0.30, 'eq', '0.30'], ['Commercial SC, 20 mA', 0.40, 'eq', '0.40'], ['Week 2 coin cell', T4.w2.rs, 'w2', '8.77'], ['Week 1 coin cell', T4.w1.rs, 'w1', '23.4']] },
  ];
  sets.forEach((s) => {
    const box = H('div', 'cmp-set');
    box.appendChild(H('p', 'cmp-h')).innerHTML = s.name;
    const max = Math.max(...s.rows.map((r) => r[1]));
    s.rows.forEach(([label, v, cls, text]) => {
      const r = H('div', 'cmp-row');
      r.appendChild(H('span', 'cmp-l', label));
      const bar = H('span', 'cmp-bar'), fill = H('i', 'b-' + cls);
      fill.style.width = Math.max(1, v / max * 100).toFixed(1) + '%';
      bar.appendChild(fill); r.appendChild(bar);
      r.appendChild(H('b', '', text));
      box.appendChild(r);
    });
    host.appendChild(box);
  });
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

[heroFig, eqFig, tab1Fig, cvFig, extFig, tab23Fig, tab4Fig, cmpFig, liveRefs, navSpy].forEach((f) => {
  try { f(); } catch (err) { console.error(f.name, err); }
});
})();
