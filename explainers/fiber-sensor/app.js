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
// TS(parent, x, y, ['V', ['CC'], ' = 1 V']) writes V with CC as a subscript
const TS = (parent, x, y, parts, attrs) => {
  const e = S('text', Object.assign({ x, y }, attrs || {}), parent);
  let down = false;
  parts.forEach((p) => {
    const sub = Array.isArray(p), t = S('tspan', {}, e);
    t.textContent = sub ? p[0] : p;
    if (sub) { t.setAttribute('dy', '3'); t.setAttribute('font-size', '0.78em'); down = true; }
    else if (down) { t.setAttribute('dy', '-3'); down = false; }
  });
  return e;
};
const H = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = (d) => d * Math.PI / 180;
const deg = (r) => r * 180 / Math.PI;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduce.matches;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

function tween(ms, step, done) {
  if (still() || ms <= 0) { step(1); if (done) done(); return () => {}; }
  let raf = 0, t0 = 0, dead = false;
  const tick = (now) => {
    if (dead) return;
    if (!t0) t0 = now;
    const x = clamp((now - t0) / ms, 0, 1);
    step(x);
    if (x < 1) raf = requestAnimationFrame(tick); else if (done) done();
  };
  raf = requestAnimationFrame(tick);
  return () => { dead = true; cancelAnimationFrame(raf); };
}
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

/* ------------------------------------------------------------------ the report's numbers
   Output voltage at each water level: the readings recorded during the test, five of the mean and
   five of the max at each level, from the project's data workbook. Their averages are the two series
   in the report's Fig. 8, and the mean series gives its sensitivity:
   (98.00 - 92.16) mV over 60 mm = 0.0973 mV/mm. */
const LEVELS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6];
const READ_MEAN = [
  [92.2, 92.3, 92.2, 92.1, 92.0], [92.8, 93.3, 92.9, 92.7, 93.3], [93.2, 93.3, 93.2, 93.1, 93.3],
  [93.3, 93.4, 93.1, 94.0, 93.3], [95.7, 95.4, 95.8, 95.6, 95.8], [95.8, 95.9, 95.9, 95.8, 96.0],
  [95.9, 96.0, 96.2, 96.0, 96.1], [96.6, 96.7, 96.4, 96.7, 96.2], [96.8, 97.0, 96.3, 96.9, 96.9],
  [97.1, 97.2, 97.3, 97.2, 97.1], [97.3, 97.5, 97.4, 97.6, 97.3], [97.5, 97.7, 97.1, 97.4, 97.8],
  [98.0, 97.9, 98.0, 97.9, 98.2],
];
const READ_MAX = [
  [93.6, 94.0, 93.4, 93.2, 93.0], [94.1, 93.7, 94.2, 94.3, 93.9], [94.8, 95.2, 94.8, 94.9, 95.2],
  [93.3, 95.1, 95.6, 96.1, 94.5], [97.2, 97.6, 98.0, 96.9, 97.2], [97.2, 97.6, 97.2, 98.0, 98.4],
  [97.6, 98.4, 97.2, 98.4, 98.0], [98.4, 98.0, 98.4, 98.4, 98.4], [98.1, 98.0, 98.1, 99.0, 98.3],
  [99.4, 98.6, 99.2, 98.8, 98.8], [99.2, 98.8, 99.6, 98.8, 99.2], [100.0, 99.2, 99.4, 98.9, 99.5],
  [100.0, 99.6, 100.2, 99.6, 99.8],
];
const avg5 = (a) => Math.round(a.reduce((t, v) => t + v, 0) / a.length * 100) / 100;
const MEAN = READ_MEAN.map(avg5), MAX = READ_MAX.map(avg5);
const LAST = LEVELS.length - 1;
const N_FIBER = 1.49, N_AIR = 1.0, N_WATER = 1.33;
const crit = (n2) => deg(Math.asin(n2 / N_FIBER));
const CRIT_AIR = crit(N_AIR), CRIT_WATER = crit(N_WATER);
const cm = (i) => LEVELS[i].toFixed(1);
const mv = (v) => v.toFixed(2) + ' mV';

/* One water level is shared by every figure that shows it. */
let level = 0;
const levelSubs = [];
function setLevel(i) {
  const v = clamp(Math.round(i), 0, LAST);
  if (v === level) return;
  level = v;
  levelSubs.forEach((f) => f(level));
}
const figs = {};

/* ------------------------------------------------------------------ hero and Fig. 1: the sensor in its container */
function heroFig() {
  const svg = $('#hero-svg');
  const X0 = 130, X1 = 390, YB = 410, PX = 25;          // container walls, floor, pixels per centimeter
  const YZ = YB - 5 * PX;                                // the zero mark, 5 cm above the floor
  const yOf = (c) => YZ - c * PX;
  const LX = 222, RX = 298, TOP = 34, BEND = 362, R = 38; // the two legs of the U and its bend
  const STRIP_TOP = yOf(6) - 10;

  const water = S('rect', { class: 'h-water', x: X0 + 1, width: X1 - X0 - 2 }, svg);
  S('path', { class: 'h-plate', d: `M238 22H282V392H238Z` }, svg);
  const ticks = S('g', { class: 'h-ticks' }, svg);
  for (let i = 0; i <= LAST; i++) {
    const y = yOf(LEVELS[i]), whole = i % 2 === 0;
    S('line', { x1: whole ? 268 : 274, x2: 282, y1: y, y2: y }, ticks);
    if (whole) T(ticks, 262, y + 4, String(LEVELS[i]), { 'text-anchor': 'end' });
  }
  S('path', { class: 'h-wall', d: `M${X0} 62V${YB - 6}a6 6 0 0 0 6 6H${X1 - 6}a6 6 0 0 0 6 -6V62` }, svg);
  const surface = S('line', { class: 'h-surface', x1: X0 + 1, x2: X1 - 1 }, svg);
  S('line', { class: 'h-zero', x1: X0 - 6, x2: X1, y1: YZ, y2: YZ }, svg);

  // the fiber: jacketed, then a stripped length that starts at the zero mark, then jacketed again
  const rest = `M${LX} ${YZ}V${BEND}A${R} ${R} 0 0 0 ${RX} ${BEND}V${TOP}`;
  S('path', { class: 'h-jacket', d: `M${LX} ${TOP}V${STRIP_TOP}` }, svg);
  S('path', { class: 'h-core', d: `M${LX} ${STRIP_TOP}V${YZ}` }, svg);
  S('path', { class: 'h-jacket', d: rest }, svg);
  const lightA = S('path', { class: 'h-light' }, svg);
  const lightB = S('path', { class: 'h-light' }, svg);
  const leaks = [];
  for (let i = 1; i <= LAST; i++) {
    const y = yOf(LEVELS[i]) + PX / 4, g = S('g', { class: 'h-leak' }, svg);
    S('line', { x1: LX - 5, y1: y, x2: LX - 15, y2: y + 5 }, g);
    S('line', { x1: LX + 5, y1: y, x2: LX + 15, y2: y + 5 }, g);
    g.style.animationDelay = (i * 90) + 'ms';
    leaks.push(g);
  }

  // parts and labels
  S('rect', { class: 'h-box', x: LX - 28, y: 8, width: 56, height: 26, rx: 6 }, svg);
  S('rect', { class: 'h-box', x: RX - 28, y: 8, width: 56, height: 26, rx: 6 }, svg);
  T(svg, LX, 25, 'LED', { class: 'h-part', 'text-anchor': 'middle' });
  T(svg, RX, 25, 'PT', { class: 'h-part', 'text-anchor': 'middle' });
  T(svg, LX - 36, 19, 'Emitter', { 'text-anchor': 'end' });
  T(svg, LX - 36, 33, '940 nm LED', { class: 'h-sub', 'text-anchor': 'end' });
  T(svg, RX + 36, 19, 'Receiver');
  T(svg, RX + 36, 33, 'phototransistor', { class: 'h-sub' });
  T(svg, X0 - 10, YZ - 3, 'Zero mark', { 'text-anchor': 'end' });
  T(svg, X0 - 10, YZ + 11, '5 cm above the floor', { class: 'h-sub', 'text-anchor': 'end' });
  S('line', { class: 'h-lead', x1: X0 - 8, y1: STRIP_TOP + 5, x2: LX - 6, y2: STRIP_TOP + 5 }, svg);
  T(svg, X0 - 12, STRIP_TOP + 2, 'Stripped fiber', { 'text-anchor': 'end' });
  T(svg, X0 - 12, STRIP_TOP + 16, 'where light can leak', { class: 'h-sub', 'text-anchor': 'end' });
  const tag = S('g', { class: 'h-tag' }, svg);
  S('line', { x1: X1, x2: X1 + 8, y1: 0, y2: 0 }, tag);
  const tagText = T(tag, X1 + 12, 4, '');

  // readouts and the scrub track
  const out = $('#hero-level'), oMean = $('#hero-mean'), oMax = $('#hero-max');
  const input = $('#hero-t'), track = $('.scrub-track'), head = $('.scrub-head'), mini = $('#hero-mini'), play = $('#hero-play');
  mini.setAttribute('viewBox', '0 0 120 50');
  mini.setAttribute('preserveAspectRatio', 'none');
  const mx = (i) => (i / LAST) * 120, my = (v) => 44 - (v - 91) / 10 * 38;
  const line = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + mx(i).toFixed(1) + ' ' + my(v).toFixed(1)).join('');
  S('path', { class: 'mini-max', d: line(MAX), 'vector-effect': 'non-scaling-stroke' }, mini);
  S('path', { class: 'mini-mean', d: line(MEAN), 'vector-effect': 'non-scaling-stroke' }, mini);

  let yNow = YZ, stopTween = () => {};
  const place = (y) => {
    yNow = y;
    water.setAttribute('y', y);
    water.setAttribute('height', YB - 1 - y);
    surface.setAttribute('y1', y); surface.setAttribute('y2', y);
    tag.setAttribute('transform', `translate(0 ${y})`);
    lightA.setAttribute('d', `M${LX} ${TOP}V${Math.min(y, YZ)}`);
    lightB.setAttribute('d', `M${LX} ${Math.min(y, YZ)}V${BEND}A${R} ${R} 0 0 0 ${RX} ${BEND}V${TOP}`);
  };
  const render = (i) => {
    out.textContent = cm(i);
    oMean.textContent = mv(MEAN[i]);
    oMax.textContent = mv(MAX[i]);
    tagText.textContent = cm(i) + ' cm';
    input.value = i;
    head.style.left = (i / LAST * 100) + '%';
    lightB.style.opacity = (1 - 0.6 * i / LAST).toFixed(2);
    leaks.forEach((g, k) => g.setAttribute('data-on', k < i ? '1' : '0'));
    const from = yNow, to = yOf(LEVELS[i]);
    stopTween();
    stopTween = tween(360, (x) => place(from + (to - from) * easeOut(x)));
  };
  place(YZ);
  render(level);
  levelSubs.push(render);

  // filling: one measured level at a time
  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; play.dataset.on = '0'; play.setAttribute('aria-label', 'Fill the container'); };
  const start = () => {
    if (level >= LAST) setLevel(0);
    play.dataset.on = '1';
    play.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { if (level >= LAST) stop(); else setLevel(level + 1); }, 620);
  };
  play.addEventListener('click', () => (timer ? stop() : start()));
  input.addEventListener('input', () => { stop(); setLevel(+input.value); });
  const fromPointer = (e) => {
    const r = track.getBoundingClientRect();
    setLevel((e.clientX - r.left) / r.width * LAST);
  };
  track.addEventListener('pointerdown', (e) => { stop(); track.setPointerCapture(e.pointerId); fromPointer(e); input.focus({ preventScroll: true }); });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) fromPointer(e); });

  figs.fig1 = {
    el: $('#fig1'),
    set(o) {
      stop();
      if (o.play) { setLevel(0); start(); }
      else if (o.level != null) setLevel(o.level * 2);
    },
  };
}

/* ------------------------------------------------------------------ Fig. 2: total internal reflection */
function tirFig() {
  const svg = $('#f2-svg'), slider = $('#f2-angle'), out = $('#f2-angle-o');
  const PX = 260, PY = 150, DEF = { medium: 'water', angle: 55 };
  const st = Object.assign({}, DEF);

  const outside = S('rect', { class: 'd-outside', x: 0, y: 0, width: 520, height: PY }, svg);
  S('rect', { class: 'd-fiber', x: 0, y: PY, width: 520, height: 330 - PY }, svg);
  S('line', { class: 'd-edge', x1: 0, x2: 520, y1: PY, y2: PY }, svg);
  S('line', { class: 'd-normal', x1: PX, x2: PX, y1: 14, y2: 316 }, svg);
  const lblOut = S('g', {}, svg);
  TS(svg, 16, 312, ['Fiber, n', ['1'], ' = 1.49'], { class: 'd-lbl' });
  const critLine = S('line', { class: 'd-crit' }, svg);
  const critLbl = TS(svg, 0, 0, ['θ', ['crit']], { class: 'd-ang crit' });
  const arcI = S('path', { class: 'd-arc' }, svg);
  const lblI = TS(svg, 0, 0, ['θ', ['i']], { class: 'd-ang' });
  const arc2 = S('path', { class: 'd-arc lost' }, svg);
  const lbl2 = TS(svg, 0, 0, ['θ', ['2']], { class: 'd-ang lost' });
  const mk = (cls) => ({ l: S('line', { class: 'd-ray ' + cls }, svg), h: S('path', { class: 'd-head ' + cls }, svg) });
  const rIn = mk('in'), rRef = mk('in'), rOut = mk('lost');
  const ray = (r, x1, y1, x2, y2, at) => {
    r.l.setAttribute('x1', x1); r.l.setAttribute('y1', y1); r.l.setAttribute('x2', x2); r.l.setAttribute('y2', y2);
    const hx = x1 + (x2 - x1) * at, hy = y1 + (y2 - y1) * at, a = deg(Math.atan2(y2 - y1, x2 - x1));
    r.h.setAttribute('d', 'M-7 -5L5 0L-7 5Z');
    r.h.setAttribute('transform', `translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${a.toFixed(1)})`);
  };

  // the two rows underneath: which angles are kept, in air and in water
  const band = S('svg', { viewBox: '0 0 520 74', class: 'band-svg' }, $('#f2-band'));
  const bx = (a) => 64 + a / 90 * 440;
  const rows = {};
  [['air', CRIT_AIR, 10, 'In air'], ['water', CRIT_WATER, 32, 'In water']].forEach(([key, c, y, name]) => {
    const g = S('g', { class: 'b-row' }, band);
    S('rect', { class: 'b-lost', x: bx(0), y, width: bx(c) - bx(0), height: 16 }, g);
    S('rect', { class: 'b-kept', x: bx(c), y, width: bx(90) - bx(c), height: 16 }, g);
    T(g, 56, y + 12, name, { 'text-anchor': 'end', class: 'b-name' });
    T(g, bx(c / 2), y + 12, 'lost', { 'text-anchor': 'middle', class: 'b-in' });
    T(g, bx((c + 90) / 2), y + 12, 'kept', { 'text-anchor': 'middle', class: 'b-in' });
    rows[key] = g;
  });
  [[0, '0°'], [CRIT_AIR, CRIT_AIR.toFixed(1) + '°'], [CRIT_WATER, CRIT_WATER.toFixed(1) + '°'], [90, '90°']].forEach(([a, t]) => {
    S('line', { class: 'b-tick', x1: bx(a), x2: bx(a), y1: 50, y2: 55 }, band);
    T(band, bx(a), 68, t, { 'text-anchor': 'middle' });
  });
  const mark = S('line', { class: 'b-mark', y1: 4, y2: 54 }, band);

  $('#f2-ca').textContent = CRIT_AIR.toFixed(1) + '°';
  $('#f2-cw').textContent = CRIT_WATER.toFixed(1) + '°';

  const render = () => {
    const n2 = st.medium === 'water' ? N_WATER : N_AIR, c = crit(n2), a = st.angle, t = rad(a);
    const tir = a > c;
    svg.dataset.medium = st.medium;
    outside.setAttribute('data-medium', st.medium);
    lblOut.textContent = '';
    TS(lblOut, 16, 26, [st.medium === 'water' ? 'Water, n' : 'Air, n', ['2'], st.medium === 'water' ? ' = 1.33' : ' = 1.0'], { class: 'd-lbl' });
    const L = 150, sx = Math.sin(t), cx = Math.cos(t);
    ray(rIn, PX - L * sx, PY + L * cx, PX, PY, 0.55);
    ray(rRef, PX, PY, PX + L * sx, PY + L * cx, 0.55);
    rRef.l.style.opacity = rRef.h.style.opacity = tir ? 1 : 0.28;
    const tc = rad(c);
    critLine.setAttribute('x1', PX); critLine.setAttribute('y1', PY);
    critLine.setAttribute('x2', PX - 168 * Math.sin(tc)); critLine.setAttribute('y2', PY + 168 * Math.cos(tc));
    critLbl.setAttribute('x', PX - 182 * Math.sin(tc) - 8); critLbl.setAttribute('y', PY + 182 * Math.cos(tc) + 4);
    critLbl.setAttribute('text-anchor', 'end');
    arcI.setAttribute('d', `M${PX} ${PY + 46}A46 46 0 0 1 ${(PX - 46 * sx).toFixed(1)} ${(PY + 46 * cx).toFixed(1)}`);
    const th = rad(a / 2);
    lblI.setAttribute('x', PX - 64 * Math.sin(th) - 4); lblI.setAttribute('y', PY + 64 * Math.cos(th) + 4);
    let t2txt = 'None';
    if (tir) {
      rOut.l.style.display = rOut.h.style.display = arc2.style.display = lbl2.style.display = 'none';
    } else {
      const t2 = Math.asin(clamp(N_FIBER * sx / n2, -1, 1)), s2 = Math.sin(t2), c2 = Math.cos(t2);
      rOut.l.style.display = rOut.h.style.display = arc2.style.display = lbl2.style.display = '';
      ray(rOut, PX, PY, PX + 128 * s2, PY - 128 * c2, 0.6);
      arc2.setAttribute('d', `M${PX} ${PY - 38}A38 38 0 0 1 ${(PX + 38 * s2).toFixed(1)} ${(PY - 38 * c2).toFixed(1)}`);
      lbl2.setAttribute('x', PX + 56 * Math.sin(t2 / 2) - 4); lbl2.setAttribute('y', PY - 56 * Math.cos(t2 / 2) + 4);
      t2txt = deg(t2).toFixed(1) + '°';
    }
    out.textContent = a.toFixed(1) + '°';
    slider.value = a; setFill(slider);
    $('#f2-t2').textContent = t2txt;
    $('#f2-out').textContent = tir ? 'Stays in the fiber' : 'Leaves the fiber';
    const v = $('#f2-verdict');
    v.textContent = tir ? 'Reflected back inside' : 'Refracted out, and lost';
    v.dataset.lost = tir ? '0' : '1';
    mark.setAttribute('x1', bx(a)); mark.setAttribute('x2', bx(a));
    rows.air.dataset.on = st.medium === 'air' ? '1' : '0';
    rows.water.dataset.on = st.medium === 'water' ? '1' : '0';
    $$('input[name="f2-medium"]').forEach((r) => { r.checked = r.value === st.medium; });
  };
  slider.addEventListener('input', () => { st.angle = +slider.value; render(); });
  $$('input[name="f2-medium"]').forEach((r) => r.addEventListener('change', () => { st.medium = r.value; render(); }));
  render();
  figs.fig2 = {
    el: $('#fig2'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      if (o.medium) st.medium = o.medium;
      if (o.angle != null) st.angle = o.angle;
      render();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 3: surface roughening
   An illustration. Rays travel along the fiber at 72 degrees to the wall's normal. A notch tilts the
   wall, so a ray that lands on one meets it at 72 degrees less the tilt, and is lost when that is
   under the critical angle. The notch layout is fixed, so the figure always tells the same story. */
function roughFig() {
  const svg = $('#f3-svg');
  const Y0 = 75, Y1 = 155, XE = 640, TH = 72, M = Math.tan(rad(90 - TH));
  const NOTCHES = [
    ['t', 63, 22, 29], ['t', 158, 25, 35], ['t', 212, 24, 25], ['t', 271, 27, 37], ['t', 339, 25, 19], ['t', 392, 24, 41], ['t', 470, 28, 15], ['t', 535, 22, 41],
    ['b', 63, 25, 23], ['b', 159, 24, 32], ['b', 219, 30, 27], ['b', 298, 26, 21], ['b', 363, 28, 23], ['b', 420, 23, 39], ['b', 488, 24, 21], ['b', 550, 22, 35],
  ].map(([wall, x, w, tilt]) => ({ wall, x, w, tilt }));
  const RAYS = [[84, 1], [96, -1], [108, 1], [118, -1], [128, 1], [138, -1], [148, 1]];
  const DEF = { surface: 'rough', medium: 'water' };
  const st = Object.assign({}, DEF);

  const above = S('rect', { class: 'd-outside', x: 0, y: 0, width: XE, height: Y0 }, svg);
  const below = S('rect', { class: 'd-outside', x: 0, y: Y1, width: XE, height: 230 - Y1 }, svg);
  const body = S('path', { class: 'd-fiber' }, svg);
  const wallT = S('path', { class: 'd-edge' }, svg), wallB = S('path', { class: 'd-edge' }, svg);
  const lblOut = T(svg, 14, 24, '', { class: 'd-lbl' });
  T(svg, 14, 220, 'A length of the stripped fiber, seen from the side', { class: 'd-lbl quiet' });
  const rays = S('g', {}, svg);

  const wallPts = (wall, rough) => {
    const y = wall === 't' ? Y0 : Y1, s = wall === 't' ? 1 : -1, pts = [[0, y]];
    if (rough) NOTCHES.filter((n) => n.wall === wall).forEach((n) => {
      const depth = Math.min(11, (n.w / 2) * Math.tan(rad(n.tilt)));
      pts.push([n.x - n.w / 2, y], [n.x, y + s * depth], [n.x + n.w / 2, y]);
    });
    pts.push([XE, y]);
    return pts;
  };
  const toPath = (pts) => pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const trace = (rough, c) => RAYS.map(([ys, d0]) => {
    let x = 0, y = ys, d = d0, lost = null;
    const pts = [[x, y]];
    for (let k = 0; k < 40; k++) {
      const wy = d > 0 ? Y1 : Y0, xh = x + Math.abs(wy - y) / M;
      if (xh >= XE) { pts.push([XE, y + d * (XE - x) * M]); break; }
      pts.push([xh, wy]); x = xh; y = wy;
      const n = rough && NOTCHES.find((q) => q.wall === (d > 0 ? 'b' : 't') && Math.abs(q.x - xh) <= q.w / 2);
      if (n && TH - n.tilt < c) { lost = { x: xh, y: wy, d }; break; }
      d = -d;
    }
    return { pts, lost };
  });

  const render = () => {
    const rough = st.surface === 'rough', c = st.medium === 'water' ? CRIT_WATER : CRIT_AIR;
    above.setAttribute('data-medium', st.medium); below.setAttribute('data-medium', st.medium);
    lblOut.textContent = st.medium === 'water' ? 'Water outside' : 'Air outside';
    const top = wallPts('t', rough), bot = wallPts('b', rough);
    wallT.setAttribute('d', toPath(top)); wallB.setAttribute('d', toPath(bot));
    body.setAttribute('d', toPath(top.concat(bot.slice().reverse())) + 'Z');
    rays.textContent = '';
    const res = trace(rough, c);
    res.forEach((r, i) => {
      const d = r.pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
      const path = S('path', { class: 'd-ray in draw', d, pathLength: 1 }, rays);
      path.style.animationDelay = (i * 60) + 'ms';
      if (r.lost) {
        const s = r.lost.d, ex = r.lost.x + 26, ey = r.lost.y + s * 30;
        const g = S('g', { class: 'f3-out' }, rays);
        S('line', { class: 'd-ray lost', x1: r.lost.x, y1: r.lost.y, x2: ex, y2: ey }, g);
        const a = deg(Math.atan2(ey - r.lost.y, ex - r.lost.x));
        S('path', { class: 'd-head lost', d: 'M-6 -4.5L5 0L-6 4.5Z', transform: `translate(${ex} ${ey}) rotate(${a.toFixed(1)})` }, g);
        g.style.animationDelay = (500 + r.lost.x * 1.1) + 'ms';
      }
    });
    const lost = res.filter((r) => r.lost).length;
    $('#f3-in').textContent = RAYS.length;
    $('#f3-kept').textContent = RAYS.length - lost;
    $('#f3-lost').textContent = lost;
    $('#f3-crit').textContent = c.toFixed(1) + '°';
    $$('input[name="f3-surface"]').forEach((r) => { r.checked = r.value === st.surface; });
    $$('input[name="f3-medium"]').forEach((r) => { r.checked = r.value === st.medium; });
  };
  $$('input[name="f3-surface"]').forEach((r) => r.addEventListener('change', () => { st.surface = r.value; render(); }));
  $$('input[name="f3-medium"]').forEach((r) => r.addEventListener('change', () => { st.medium = r.value; render(); }));
  render();
  figs.fig3 = {
    el: $('#fig3'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      if (o.surface) st.surface = o.surface;
      if (o.medium) st.medium = o.medium;
      render();
    },
  };
}

/* ------------------------------------------------------------------ Fig. 5: the two circuits */
function circuitFig() {
  const svg = $('#f5-svg'), slider = $('#f5-level');
  const zig = (x, y0, y1) => {
    const n = 6, h = (y1 - y0) / n;
    let d = `M${x} ${y0}`;
    for (let i = 0; i < n; i++) d += `L${x + (i % 2 ? -8 : 8)} ${(y0 + h * (i + 0.5)).toFixed(1)}`;
    return d + `L${x} ${y1}`;
  };
  const ground = (x, y) => { [[14, 0], [9, 6], [4, 12]].forEach(([w, dy]) => S('line', { class: 'c-wire', x1: x - w, x2: x + w, y1: y + dy, y2: y + dy }, svg)); };
  const arrow = (x1, y1, x2, y2, cls) => {
    const g = S('g', { class: cls }, svg);
    S('line', { class: 'd-ray in thin', x1, y1, x2, y2 }, g);
    const a = deg(Math.atan2(y2 - y1, x2 - x1));
    S('path', { class: 'd-head in', d: 'M-6 -4L4 0L-6 4Z', transform: `translate(${x2} ${y2}) rotate(${a.toFixed(1)})` }, g);
    return g;
  };

  // emitter
  const EX = 112;
  TS(svg, EX, 22, ['V', ['C'], ' = 3 V'], { class: 'c-lbl', 'text-anchor': 'middle' });
  S('circle', { class: 'c-term', cx: EX, cy: 34, r: 3.5 }, svg);
  S('path', { class: 'c-wire', d: `M${EX} 38V66` }, svg);
  S('path', { class: 'c-wire', d: zig(EX, 66, 126) }, svg);
  T(svg, EX + 20, 100, 'R = 100 Ω', { class: 'c-lbl' });
  S('path', { class: 'c-wire', d: `M${EX} 126V162` }, svg);
  S('path', { class: 'c-part', d: `M${EX - 14} 162H${EX + 14}L${EX} 186Z` }, svg);
  S('line', { class: 'c-wire', x1: EX - 14, x2: EX + 14, y1: 186, y2: 186 }, svg);
  T(svg, EX - 22, 170, 'IF E91A', { class: 'c-lbl', 'text-anchor': 'end' });
  T(svg, EX - 22, 184, '940 nm LED', { class: 'c-sub', 'text-anchor': 'end' });
  S('path', { class: 'c-wire', d: `M${EX} 186V252` }, svg);
  ground(EX, 252);
  T(svg, EX, 296, 'Emitter', { class: 'c-title', 'text-anchor': 'middle' });

  // receiver
  const RX = 330;
  TS(svg, RX, 22, ['V', ['CC'], ' = 1 V'], { class: 'c-lbl', 'text-anchor': 'middle' });
  S('circle', { class: 'c-term', cx: RX, cy: 34, r: 3.5 }, svg);
  S('path', { class: 'c-wire', d: `M${RX} 38V66` }, svg);
  S('path', { class: 'c-wire', d: zig(RX, 66, 126) }, svg);
  TS(svg, RX - 20, 100, ['R', ['C'], ' = 100 Ω'], { class: 'c-lbl', 'text-anchor': 'end' });
  S('path', { class: 'c-wire', d: `M${RX} 126V172` }, svg);
  S('path', { class: 'c-wire', d: `M${RX} 146H${RX + 62}` }, svg);
  S('circle', { class: 'c-node', cx: RX, cy: 146, r: 3.5 }, svg);
  S('circle', { class: 'c-term', cx: RX + 66, cy: 146, r: 3.5 }, svg);
  TS(svg, RX + 78, 142, ['V', ['OUT']], { class: 'c-lbl' });
  const vout = T(svg, RX + 78, 164, '', { class: 'c-live' });
  const vat = T(svg, RX + 78, 180, '', { class: 'c-sub' });
  S('circle', { class: 'c-part', cx: RX - 4, cy: 196, r: 26 }, svg);
  S('line', { class: 'c-wire thick', x1: RX - 14, x2: RX - 14, y1: 182, y2: 210 }, svg);
  S('path', { class: 'c-wire', d: `M${RX} 172L${RX - 14} 188` }, svg);
  S('path', { class: 'c-wire', d: `M${RX - 14} 204L${RX} 220V252` }, svg);
  S('path', { class: 'c-arrow', d: 'M-7 -4L3 0L-7 4Z', transform: `translate(${RX - 2} 218) rotate(49)` }, svg);
  T(svg, RX + 30, 200, 'SDP8436', { class: 'c-lbl' });
  ground(RX, 252);
  T(svg, RX, 296, 'Receiver', { class: 'c-title', 'text-anchor': 'middle' });

  // the fiber between them
  const link = S('path', { class: 'c-fiber', d: `M${EX + 22} 190C${EX + 70} 262 ${RX - 110} 262 ${RX - 44} 204` }, svg);
  const a1 = arrow(EX + 16, 172, EX + 34, 184, 'c-light'), a2 = arrow(RX - 56, 184, RX - 34, 192, 'c-light');
  T(svg, (EX + RX) / 2, 268, 'through the fiber', { class: 'c-sub', 'text-anchor': 'middle' });

  const render = (i) => {
    slider.value = i; setFill(slider);
    $('#f5-level-o').textContent = cm(i) + ' cm';
    $('#f5-vout').textContent = mv(MEAN[i]);
    vout.textContent = mv(MEAN[i]);
    vat.textContent = 'at ' + cm(i) + ' cm';
    const o = (1 - 0.6 * i / LAST).toFixed(2);
    link.style.opacity = o; a2.style.opacity = o;
  };
  slider.addEventListener('input', () => setLevel(+slider.value));
  render(level);
  levelSubs.push(render);
  figs.fig5 = { el: $('#fig5'), set(o) { if (o.level != null) setLevel(o.level * 2); } };
}

/* ------------------------------------------------------------------ Fig. 8: output voltage against water level */
function resultsFig() {
  const host = $('#f8-plot'), stepsHost = $('#f8-steps'), tableHost = $('#f8-table'), empty = $('#f8-empty');
  const iFrom = $('#f8-from'), iTo = $('#f8-to'), reset = $('#f8-reset'), tableBtn = $('#f8-table-btn'), readsBtn = $('#f8-reads-btn');
  const DEF = { run: 'after', from: 0, to: LAST, readings: true };
  const st = Object.assign({ table: false }, DEF);
  const SPREAD = READ_MEAN.map((a) => Math.max(...a) - Math.min(...a));
  const STEPS = MEAN.slice(1).map((v, i) => v - MEAN[i]);
  const AVG = (MEAN[LAST] - MEAN[0]) / LAST;
  const jump = STEPS.indexOf(Math.max(...STEPS));
  $('#f8-jump').textContent = mv(STEPS[jump]);

  // table
  const tbl = H('table', 'dt');
  tbl.appendChild(H('caption', '', 'The averages plotted, from the readings recorded during the test'));
  const hr = H('tr');
  ['Water level', 'From the floor', 'Mean output', 'Max output', 'Step in mean', 'Spread of the five mean readings'].forEach((t) => hr.appendChild(H('th', '', t)));
  tbl.appendChild(H('thead')).appendChild(hr);
  const tb = tbl.appendChild(H('tbody'));
  const trs = LEVELS.map((l, i) => {
    const tr = H('tr');
    [l.toFixed(1) + ' cm', (l + 5).toFixed(1) + ' cm', mv(MEAN[i]), mv(MAX[i]), i ? '+' + STEPS[i - 1].toFixed(2) + ' mV' : '', SPREAD[i].toFixed(1) + ' mV'].forEach((t) => tr.appendChild(H('td', '', t)));
    tb.appendChild(tr);
    return tr;
  });
  tableHost.appendChild(tbl);

  let geo = null;
  const draw = () => {
    host.textContent = '';
    const W = Math.max(280, host.clientWidth), Hh = Math.max(220, host.clientHeight);
    const m = { l: 46, r: 16, t: 14, b: 38 };
    const svg = S('svg', { class: 'plot', viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img', 'aria-label': 'Output voltage in millivolts against water level in centimeters, for the averaged mean and the averaged max readings, with the five readings behind each average as faint dots.' }, host);
    const x = (l) => m.l + l / 6 * (W - m.l - m.r), y = (v) => m.t + (101 - v) / 10 * (Hh - m.t - m.b);
    const grid = S('g', { class: 'grid' }, svg);
    for (let v = 91; v <= 101; v++) {
      S('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: v === 91 ? 'base' : '' }, grid);
      if (v % 2 === 1 || Hh > 300) T(svg, m.l - 8, y(v) + 4, String(v), { 'text-anchor': 'end' });
    }
    for (let l = 0; l <= 6; l++) {
      S('line', { x1: x(l), x2: x(l), y1: m.t, y2: Hh - m.b }, grid);
      T(svg, x(l), Hh - m.b + 16, String(l), { 'text-anchor': 'middle' });
    }
    T(svg, (m.l + W - m.r) / 2, Hh - 4, 'Liquid level (cm)', { 'text-anchor': 'middle' });
    T(svg, 12, m.t + (Hh - m.t - m.b) / 2, 'Output voltage (mV)', { 'text-anchor': 'middle', transform: `rotate(-90 12 ${m.t + (Hh - m.t - m.b) / 2})` });
    const span = S('rect', { class: 'f8-span', y: m.t, height: Hh - m.t - m.b }, svg);
    const chord = S('line', { class: 'f8-chord' }, svg);
    const path = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + x(LEVELS[i]).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    // the five readings behind each average, set side by side
    const reads = S('g', { class: 'f8-reads' }, svg);
    LEVELS.forEach((l, i) => {
      READ_MAX[i].forEach((v, j) => S('circle', { class: 'r-max', cx: x(l) + (j - 2) * 3.4, cy: y(v), r: 2 }, reads));
      READ_MEAN[i].forEach((v, j) => S('circle', { class: 'r-mean', cx: x(l) + (j - 2) * 3.4, cy: y(v), r: 2.2 }, reads));
    });
    S('path', { class: 'ln s-max', d: path(MAX) }, svg);
    S('path', { class: 'ln s-mean', d: path(MEAN) }, svg);
    const dots = S('g', { class: 'mk' }, svg);
    MAX.forEach((v, i) => S('circle', { class: 'p-max', cx: x(LEVELS[i]), cy: y(v), r: 3.6 }, dots));
    MEAN.forEach((v, i) => S('circle', { class: 'p-mean', cx: x(LEVELS[i]), cy: y(v), r: 3.8 }, dots));
    const cross = S('g', { class: 'cross' }, svg);
    const cv = S('line', { class: 'v', y1: m.t, y2: Hh - m.b }, cross);
    const c1 = S('circle', { class: 'p-mean', r: 5.5 }, cross), c2 = S('circle', { class: 'p-max', r: 5.2 }, cross);
    const tag = S('g', { class: 'tag' }, cross);
    const tagR = S('rect', { rx: 4, height: 20, y: m.t - 4 }, tag), tagT = T(tag, 0, m.t + 10, '', { 'text-anchor': 'middle' });
    // the first run, before sanding: no readings were recorded, so it is drawn as a flat line at the starting value
    const before = S('g', { class: 'f8-before' }, svg);
    S('line', { x1: x(0), x2: x(6), y1: y(MEAN[0]), y2: y(MEAN[0]) }, before);
    T(before, x(3), y(MEAN[0]) - 12, 'Before sanding: about 92 mV at every level (not recorded)', { 'text-anchor': 'middle', class: 'lbl' });
    geo = { svg, x, y, m, W, Hh, span, chord, cv, c1, c2, tagR, tagT, reads };
    const pick = (e) => {
      const r = svg.getBoundingClientRect();
      setLevel(((e.clientX - r.left) / r.width * W - m.l) / (W - m.l - m.r) * LAST);
    };
    svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });
    svg.addEventListener('pointerdown', pick);
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { setLevel(level + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { setLevel(level - 1); e.preventDefault(); }
    });

    // the step bars underneath
    stepsHost.textContent = '';
    const SW = Math.max(280, stepsHost.clientWidth || W), SH = 132, sm = { l: 46, r: 16, t: 20, b: 30 };
    const sv = S('svg', { class: 'plot steps-svg', viewBox: `0 0 ${SW} ${SH}`, width: SW, height: SH, role: 'img', 'aria-label': 'Change in the mean output at each half centimeter step. The step from 1.5 to 2 centimeters is far larger than the rest.' }, stepsHost);
    const sy = (v) => sm.t + (2.5 - v) / 2.5 * (SH - sm.t - sm.b), bw = (SW - sm.l - sm.r) / LAST;
    const sg = S('g', { class: 'grid' }, sv);
    [0, 1, 2].forEach((v) => { S('line', { x1: sm.l, x2: SW - sm.r, y1: sy(v), y2: sy(v), class: v ? '' : 'base' }, sg); T(sv, sm.l - 8, sy(v) + 4, String(v), { 'text-anchor': 'end' }); });
    geo.bars = STEPS.map((v, i) => {
      const bx0 = sm.l + i * bw + bw * 0.18;
      const r = S('rect', { class: 'f8-bar', x: bx0, width: bw * 0.64, y: sy(Math.max(v, 0)), height: Math.max(1, Math.abs(sy(v) - sy(0))), rx: 2 }, sv);
      if (i % 2 === 1 || SW > 520) T(sv, bx0 + bw * 0.32, SH - sm.b + 15, LEVELS[i + 1].toFixed(1), { 'text-anchor': 'middle' });
      return r;
    });
    S('line', { class: 'f8-avg', x1: sm.l, x2: SW - sm.r, y1: sy(AVG), y2: sy(AVG) }, sv);
    T(sv, SW - sm.r, sy(AVG) - 6, 'average ' + AVG.toFixed(3) + ' mV', { 'text-anchor': 'end', class: 'lbl' });
    T(sv, sm.l + jump * bw + bw / 2, sy(STEPS[jump]) - 6, STEPS[jump].toFixed(2), { 'text-anchor': 'middle', class: 'lbl strong' });
    T(sv, sm.l, 11, 'Step in mean output (mV), by the level reached (cm)', { class: 'lbl' });
    render();
  };

  const render = () => {
    if (!geo) return;
    const after = st.run === 'after';
    geo.svg.dataset.run = st.run; stepsHost.hidden = !after; empty.hidden = after;
    tableHost.hidden = !(st.table && after);
    tableBtn.setAttribute('aria-pressed', String(st.table));
    tableBtn.disabled = !after;
    readsBtn.setAttribute('aria-pressed', String(st.readings));
    readsBtn.disabled = !after;
    geo.reads.style.display = st.readings ? '' : 'none';
    $('#f8-reads-at').textContent = cm(level) + ' cm';
    $('#f8-r-mean').textContent = after ? READ_MEAN[level].map((v) => v.toFixed(1)).join('  ') : 'No change measured';
    $('#f8-r-max').textContent = after ? READ_MAX[level].map((v) => v.toFixed(1)).join('  ') : 'No change measured';
    $('#f8-r-spread').textContent = after ? SPREAD[level].toFixed(1) + ' mV' : 'No change measured';
    iFrom.disabled = iTo.disabled = !after;
    $$('input[name="f8-run"]').forEach((r) => { r.checked = r.value === st.run; });
    const a = Math.min(st.from, st.to), b = Math.max(st.from, st.to);
    iFrom.value = st.from; iTo.value = st.to; setFill(iFrom); setFill(iTo);
    $('#f8-from-o').textContent = cm(st.from) + ' cm';
    $('#f8-to-o').textContent = cm(st.to) + ' cm';
    if (!after) {
      ['#f8-dv', '#f8-dl', '#f8-sens', '#f8-per5'].forEach((s) => { $(s).textContent = 'No change measured'; });
    } else if (a === b) {
      ['#f8-dv', '#f8-dl', '#f8-sens', '#f8-per5'].forEach((s) => { $(s).textContent = 'Pick two levels'; });
    } else {
      const dv = MEAN[b] - MEAN[a], dl = (LEVELS[b] - LEVELS[a]) * 10, sens = dv / dl;
      $('#f8-dv').textContent = mv(dv);
      $('#f8-dl').textContent = dl.toFixed(0) + ' mm';
      $('#f8-sens').textContent = sens.toFixed(4) + ' mV/mm';
      $('#f8-per5').textContent = (sens * 5).toFixed(2) + ' mV';
    }
    const { x, y, span, chord, cv, c1, c2, tagR, tagT, W, m } = geo;
    span.setAttribute('x', x(LEVELS[a])); span.setAttribute('width', Math.max(0, x(LEVELS[b]) - x(LEVELS[a])));
    chord.setAttribute('x1', x(LEVELS[a])); chord.setAttribute('y1', y(MEAN[a]));
    chord.setAttribute('x2', x(LEVELS[b])); chord.setAttribute('y2', y(MEAN[b]));
    chord.style.display = a === b ? 'none' : '';
    geo.bars.forEach((r, i) => r.setAttribute('data-on', i >= a && i < b ? '1' : '0'));
    const px = x(LEVELS[level]);
    cv.setAttribute('x1', px); cv.setAttribute('x2', px);
    c1.setAttribute('cx', px); c1.setAttribute('cy', y(MEAN[level]));
    c2.setAttribute('cx', px); c2.setAttribute('cy', y(MAX[level]));
    tagT.textContent = cm(level) + ' cm';
    const tw = 54, tx = clamp(px, m.l + tw / 2, W - m.r - tw / 2);
    tagR.setAttribute('x', tx - tw / 2); tagR.setAttribute('width', tw); tagT.setAttribute('x', tx);
    $('#f8-lg-mean').textContent = after ? mv(MEAN[level]) : '';
    $('#f8-lg-max').textContent = after ? mv(MAX[level]) : '';
    trs.forEach((tr, i) => tr.setAttribute('data-on', i === level ? '1' : '0'));
    reset.disabled = st.run === DEF.run && st.from === DEF.from && st.to === DEF.to && st.readings && !st.table;
  };

  iFrom.addEventListener('input', () => { st.from = +iFrom.value; render(); });
  iTo.addEventListener('input', () => { st.to = +iTo.value; render(); });
  $$('input[name="f8-run"]').forEach((r) => r.addEventListener('change', () => { st.run = r.value; render(); }));
  tableBtn.addEventListener('click', () => { st.table = !st.table; render(); });
  readsBtn.addEventListener('click', () => { st.readings = !st.readings; render(); });
  reset.addEventListener('click', () => { Object.assign(st, DEF, { table: false }); render(); });
  levelSubs.push(render);
  let wNow = 0;
  const ro = new ResizeObserver(() => { const w = host.clientWidth; if (w && Math.abs(w - wNow) > 1) { wNow = w; draw(); } });
  ro.observe(host);
  draw();
  figs.fig8 = {
    el: $('#fig8'),
    set(o) {
      if (o.reset) Object.assign(st, DEF);
      if (o.run) st.run = o.run;
      if (o.from != null) { st.run = 'after'; st.from = o.from; st.to = o.to; setLevel(o.to); }
      if (st.run === 'before') st.table = false;
      render();
    },
  };
}

/* ------------------------------------------------------------------ photographs: labels and a larger view */
function photoFigs() {
  const btn = $('#f4-labels'), fig = $('#fig4');
  if (btn) btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    fig.dataset.labels = on ? '1' : '0';
  });
  const dlg = $('#zoom');
  if (!dlg || !dlg.showModal) return;
  const big = $('img', dlg), cap = $('.zoom-cap', dlg);
  $$('.photo-zoom').forEach((b) => b.addEventListener('click', () => {
    const img = $('img', b);
    big.src = img.getAttribute('src');
    big.alt = img.alt;
    big.width = img.getAttribute('width'); big.height = img.getAttribute('height');
    cap.textContent = $('.cap-text', b.closest('figure')).textContent;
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

[heroFig, tirFig, roughFig, circuitFig, resultsFig, photoFigs, liveRefs, navSpy].forEach((f) => {
  try { f(); } catch (err) { console.error(f.name, err); }
});
})();
