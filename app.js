const $ = id => document.getElementById(id);
const KEY = 'ev-charge-calculator', MIN = 60000, OTHER = 'other';
const DEFAULTS = { car: 'BMW i4 eDrive35', cur: 40, tgt: 80, kw: 7.4, buf: 15, cap: 67.1, ac: 11, eff: 90,
  from: '23:30', to: '05:30', mode: 'off', set: false };
const S = { ...DEFAULTS, cars: {} }; // cars: each car's own cap, ac and eff
const isNum = v => typeof v === 'number' && isFinite(v);
const carId = c => c[0] + ' ' + c[1];
const findCar = id => CARS.find(c => carId(c) === id);

// ---- Calculation (no page access, so it can be tested on its own) ----
const mins = t => { const [h, m] = t.split(':'); return h * 60 + +m; };
function inWindow(d, s) {
  const n = d.getHours() * 60 + d.getMinutes(), a = mins(s.from), b = mins(s.to);
  return a < b ? n >= a && n < b : n >= a || n < b;
}
function nextTime(d, t) {
  const r = new Date(d), m = mins(t), h = Math.floor(m / 60);
  r.setHours(h, m % 60, 0, 0);
  if (r <= d) { r.setDate(r.getDate() + 1); r.setHours(h, m % 60, 0, 0); }
  return r;
}
function valid(s) {
  return !!s.from && !!s.to && s.from !== s.to && s.kw >= 1 && s.kw <= 50 && s.ac >= 1 && s.ac <= 50 &&
    s.cap >= 1 && s.cap <= 300 && s.eff >= 50 && s.eff <= 100 && s.buf >= 0 && s.buf <= 600;
}
function calc(s, now) {
  const rate = Math.min(s.kw, s.ac) * s.eff / s.cap; // % per hour
  const start = s.mode === 'now' || inWindow(now, s) ? new Date(now) : nextTime(now, s.from);
  const ms = Math.max(0, s.tgt - s.cur) / rate * 3600000, fin = new Date(+start + ms);
  let peak = 0;
  for (let t = 0; t < ms; t += MIN) if (!inWindow(new Date(+start + t), s)) peak += Math.min(MIN, ms - t);
  const ok = inWindow(start, s), end = nextTime(start, s.to);
  const avail = ok ? Math.max(0, end - start - s.buf * MIN) : 0;
  const max = ok ? Math.min(100, Math.floor(s.cur + avail / 3600000 * rate + 1e-9)) : null;
  return { rate, start, ms, fin, peak, ok, end, max };
}

// ---- Page ----
const hm = ms => { const m = Math.ceil(ms / MIN - 1e-6), h = Math.floor(m / 60); return h ? `${h}h ${m % 60}m` : `${m}m`; };
const clock = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
function say(v, d, bad) {
  text('verdict', v); text('detail', d);
  $('top').className = bad ? 'bad' : '';
  document.querySelector('meta[name=theme-color]').content = getComputedStyle($('top')).backgroundColor;
}
function draw() {
  const listed = findCar(S.car);
  const name = String(S.cars[OTHER]?.name || '').trim();
  text('title', listed ? S.car : name || 'EV charge calculator');
  $('nameRow').hidden = !!listed;
  $('car').lastElementChild.textContent = name || "My car isn't listed";
  text('curO', S.cur + '%'); text('tgtO', S.tgt + '%');
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
  document.querySelectorAll('[data-kw]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.kw === S.kw));
  $('sample').hidden = S.set;
  $('acwarn').hidden = !listed || listed[3] > 0 || isNum(S.cars[S.car]?.ac);
  $('custom').hidden = !!listed;
  text('limit', S.kw > S.ac ? `Your car accepts at most ${S.ac} kW, so that's what is used.` : '');
  $('have').style.width = S.cur + '%'; $('add').style.width = Math.max(S.cur, S.tgt) + '%';
  if (!valid(S)) {
    say('Check your settings', 'Fill in the car, charger and off-peak details. The two off-peak times must differ.', true);
    for (const i of ['dur', 'fin', 'lim']) text(i, '–');
    $('mark').hidden = true; $('max').disabled = true; text('max', 'No target to suggest yet');
    return;
  }
  const r = calc(S, new Date()), st = clock(r.start), use = r.max !== null && r.max > S.cur;
  text('dur', hm(r.ms));
  text('fin', r.ms ? clock(new Date(Math.ceil(r.fin / MIN) * MIN)) : '–');
  text('lim', r.max === null ? '–' : r.max + '%');
  $('mark').hidden = r.max === null; $('mark').style.left = `min(${r.max}%, calc(100% - 3px))`;
  $('max').disabled = !use || r.max === S.tgt; $('max').dataset.v = r.max;
  text('max', !use ? (r.ok ? 'No off-peak time left to charge' : 'Start at off-peak to get a safe target')
    : r.max === S.tgt ? `Target is at the off-peak limit, ${r.max}%` : `Set target to the off-peak limit, ${r.max}%`);
  if (!r.ms) say('Nothing to charge', 'The target is at or below the current battery level.');
  else if (r.peak > 0) say(r.ok ? `Too high by ${S.tgt - r.max}%` : 'Peak rate if you start now',
    `Starting at ${st}, about ${hm(r.peak)} of charging falls outside off-peak.`, true);
  else if (S.tgt > r.max) say('Cutting it fine', `Starting at ${st}, it finishes inside your ${S.buf}-minute safety margin before ${S.to}.`, true);
  else say(`${S.tgt}% fits off-peak`, `Starting at ${st}, it finishes ${hm(Math.floor((r.end - r.fin) / MIN) * MIN)} before off-peak ends at ${S.to}.`);
}
const NUMS = ['cur', 'tgt', 'kw', 'buf', 'cap', 'ac', 'eff'], TIMES = ['from', 'to'], PER_CAR = ['cap', 'ac', 'eff'];
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} draw(); }
function fields() {
  $('car').value = S.car; $('name').value = S.cars[OTHER]?.name || '';
  for (const i of [...NUMS, ...TIMES]) $(i).value = typeof S[i] === 'number' && !isNum(S[i]) ? '' : S[i];
}
function pickCar(id) {
  const c = findCar(id), own = S.cars[id] || {};
  S.car = c ? id : OTHER;
  const base = c ? { cap: c[2], ac: c[3] || 6.6, eff: 90 } : { cap: NaN, ac: 6.6, eff: 90 };
  for (const k of PER_CAR) S[k] = isNum(own[k]) ? own[k] : base[k];
}
function setCarValue(k, v) { S[k] = v; (S.cars[S.car] ||= {})[k] = v; }

const makes = [...new Set(CARS.map(c => c[0]))];
for (const m of makes) {
  const g = document.createElement('optgroup'); g.label = m;
  for (const c of CARS) if (c[0] === m) g.append(new Option(carId(c), carId(c)));
  $('car').append(g);
}
$('car').append(new Option('My car isn\'t listed', OTHER));

$('car').addEventListener('change', e => { pickCar(e.target.value); text('calmsg', ''); fields(); save(); });
$('name').addEventListener('input', e => { (S.cars[OTHER] ||= {}).name = e.target.value; save(); });
for (const i of NUMS) $(i).addEventListener('input', e => {
  const v = e.target.value === '' ? NaN : +e.target.value;
  if (PER_CAR.includes(i)) setCarValue(i, v); else S[i] = v;
  save();
});
for (const i of TIMES) $(i).addEventListener('input', e => { S[i] = e.target.value; S.set = true; save(); });
function calibrate() {
  const h = +$('ch').value + $('cm').value / 60, p = $('cb').value - $('ca').value;
  if (!(p > 0 && h > 0)) return text('calmsg', 'Enter both percentages and how long the charge took.');
  const x = Math.round(p * S.cap / (h * Math.min(S.kw, S.ac)));
  if (!(x >= 50 && x <= 100)) return text('calmsg', isNum(x) ? `That works out at ${x}%, which isn't plausible. Check the charger output and the times.` : 'Fill in the car and charger details first.');
  setCarValue('eff', x); text('calmsg', `Efficiency set to ${x}% for this car.`);
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.step) { const [k, n] = d.step.split(','); S[k] = Math.min(100, Math.max(0, S[k] + +n)); }
  else if (d.mode) S.mode = d.mode;
  else if (d.kw) S.kw = +d.kw;
  else if (b.id === 'max') S.tgt = +d.v;
  else if (b.id === 'cal') calibrate();
  else return;
  fields(); save();
});

try {
  const o = JSON.parse(localStorage.getItem(KEY));
  if (o) {
    for (const k in DEFAULTS) if (typeof o[k] === typeof DEFAULTS[k]) S[k] = o[k];
    if (o.cars && typeof o.cars === 'object') S.cars = o.cars;
    pickCar(S.car);
  }
} catch {}
fields(); draw();
setInterval(draw, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => text('offline', 'Saved on this device. It works without a connection.')).catch(() => {});
}
