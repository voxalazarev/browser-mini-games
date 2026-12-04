(() => {
'use strict';
// =====================================================================
//  MOTO DUEL - 2D split-screen motorbike game
//  P1 (top):    W/S throttle/reverse, A lean back, D lean forward, Z/X tricks
//  P2 (bottom): arrows,                                           ./ tricks
// =====================================================================
const W = 1280, H = 720, HALF = 360, STEP = 4, G = 1300, SUB = 6, TAU = Math.PI * 2;
const OX = W * 0.38, OY = HALF * 0.64, ZM = 0.85;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
cv.width = W; cv.height = H;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrap = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- input
const KM = [
  { up: 'KeyW', dn: 'KeyS', l: 'KeyA', r: 'KeyD', z: 'KeyZ', x: 'KeyX', respawn: 'KeyR' },
  { up: 'ArrowUp', dn: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', z: 'Period', x: 'Slash', respawn: 'Enter' },
];
const down = new Set(), pressed = new Set(), gpressed = new Set();
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Period', 'Backspace']);
addEventListener('keydown', e => {
  if (BLOCK.has(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
  audioInit();
});
addEventListener('keyup', e => down.delete(e.code));
addEventListener('blur', () => down.clear());
function keysOf(i) {
  const m = KM[i];
  return { up: down.has(m.up), dn: down.has(m.dn), l: down.has(m.l), r: down.has(m.r), z: down.has(m.z), x: down.has(m.x),
    zp: gpressed.has(m.z), xp: gpressed.has(m.x), rp: gpressed.has(m.respawn) };
}
const anyPressed = (...c) => c.some(k => pressed.has(k));
const NAV = { up: ['ArrowUp', 'KeyW'], dn: ['ArrowDown', 'KeyS'], ok: ['Enter', 'Space', 'KeyZ', 'Period'], back: ['Escape', 'Backspace'] };

// ---------------------------------------------------------------- save
const SAVE_KEY = 'motoDuel_v1';
function newProf() { return { coins: 0, owned: [0], sel: 0, obby: 0 }; }
let save = (() => {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.p && s.p.length === 2) return s; } catch (e) {}
  return { p: [newProf(), newProf()] };
})();
function doSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------------------------------------------------------------- data
// 10 bikes. The last one needs the Obby key (all 20 levels) AND slightly more coins than the whole Obby pays.
const OBBY_LEVELS = 20;
const obbyBase = l => 30 + 10 * l, obbyBonus = l => 20 + 5 * l;
let OBBY_TOTAL = 0; for (let l = 1; l <= OBBY_LEVELS; l++) OBBY_TOTAL += obbyBase(l) + obbyBonus(l);
const BIKES = [
  { name: 'Mud Pup',   price: 0,    speed: 520, acc: 870,  lean: 26000, R: 15, color: '#43c463', accent: '#1e7a35' },
  { name: 'Dirt Dart',     price: 150,  speed: 545, acc: 928,  lean: 27000, R: 16, color: '#ff8a1f', accent: '#222' },
  { name: 'Trail Hawk',    price: 350,  speed: 570, acc: 986,  lean: 28000, R: 16, color: '#2f9bff', accent: '#fff' },
  { name: 'Sand Fox',    price: 600,  speed: 600, acc: 1044,  lean: 29000, R: 15, color: '#e8d21c', accent: '#222' },
  { name: 'Moto Wolf',     price: 900,  speed: 625, acc: 1102,  lean: 30000, R: 16, color: '#9aa6b8', accent: '#e33' },
  { name: 'Thunder MX',       price: 1300, speed: 655, acc: 1174,  lean: 31000, R: 17, color: '#8b3dff', accent: '#ffe14a', fat: 1 },
  { name: 'Ridge Runner',  price: 1800, speed: 685, acc: 1247,  lean: 33000, R: 17, color: '#13b3a2', accent: '#073', fat: 1 },
  { name: 'Phantom MX',       price: 2400, speed: 715, acc: 1334,  lean: 35000, R: 16, color: '#23232b', accent: '#bf2cff' },
  { name: 'Inferno MX',       price: 3200, speed: 750, acc: 1436,  lean: 37000, R: 17, color: '#e5200f', accent: '#ffb300', fat: 1 },
  { name: 'Golden Comet',  price: Math.ceil((OBBY_TOTAL + 200) / 100) * 100, speed: 800, acc: 1566, lean: 40000, R: 17, color: '#ffc61a', accent: '#fff', road: 1, key: true },
];
const THEMES = [
  { sky0: '#6ec1ff', sky1: '#dff3ff', m: ['#a9cdbd', '#82ad9a', '#648f7d'], top: '#4caf50', dirt: '#7a5230', spec: '#5e3d20' },
  { sky0: '#ffb86b', sky1: '#ffe9c4', m: ['#e2b67c', '#c99860', '#a97b48'], top: '#d8b25a', dirt: '#b57d42', spec: '#8f5f30' },
  { sky0: '#8fb4e8', sky1: '#eef6ff', m: ['#c4d4ea', '#a3b8d6', '#8399bb'], top: '#f4f8ff', dirt: '#6f7f98', spec: '#566580' },
  { sky0: '#0b1030', sky1: '#38326e', m: ['#2b2a63', '#221f52', '#1a1842'], top: '#48b87d', dirt: '#3a2f4f', spec: '#2a2140', night: 1 },
  { sky0: '#3a0d0d', sky1: '#a8441c', m: ['#5a1d12', '#45140d', '#310d08'], top: '#d3541d', dirt: '#3b221c', spec: '#27130f' },
];

// ---------------------------------------------------------------- terrain builder
const PITD = 1600;
function makeBuilder(seed) {
  const b = { r: rng(seed), h: [0], y: 0, f: { water: [], rocks: [], boosts: [], checks: [], pits: [], kicks: [] } };
  b.x = () => (b.h.length - 1) * STEP;
  b.seg = (len, fn) => { const n = Math.max(1, Math.round(len / STEP)), y0 = b.y; for (let i = 1; i <= n; i++) b.h.push(y0 + fn(i / n)); b.y = y0 + fn(1); };
  b.flat = len => b.seg(len, () => 0);
  b.climb = (len, rise) => b.seg(len, t => -rise * smooth(t));
  b.drop = (len, d) => b.seg(len, t => d * smooth(t));
  b.hill = (len, amp) => b.seg(len, t => -amp * Math.pow(Math.sin(Math.PI * t), 2));
  b.bumps = (len, amp, wl) => b.seg(len, t => -amp * (0.5 - 0.5 * Math.cos(t * len / wl * TAU)) * Math.min(1, t * 6, (1 - t) * 6));
  b.check = () => b.f.checks.push({ x: b.x() });
  b.water = (len, depth) => {
    const x0 = b.x(), lvl = b.y + 5;
    b.seg(len, t => depth * smooth(Math.min(1, t / 0.35)) * smooth(Math.min(1, (1 - t) / 0.35)));
    b.f.water.push({ x0, x1: b.x(), y: lvl });
  };
  b.boost = len => { const x0 = b.x(); b.flat(len); b.f.boosts.push({ x0, x1: b.x() }); };
  b.rocks = (len, count, smax) => {
    const x0 = b.x(), list = [], slot = len / count;
    for (let i = 0; i < count; i++) {
      const rr = 14 + b.r() * (smax - 14);
      const c = clamp(slot * i + slot * 0.5 + (b.r() - 0.5) * slot * 0.4, rr + 20, len - rr - 20);
      list.push({ c, rr, hh: rr * 0.4 });
    }
    const base = b.y;
    b.seg(len, t => { const x = t * len; let y = 0; for (const q of list) { const dx = (x - q.c) / q.rr; if (Math.abs(dx) < 1) y = Math.min(y, -q.hh * 0.5 * (1 + Math.cos(Math.PI * dx))); } return y; });
    for (const q of list) b.f.rocks.push({ x0: x0 + q.c - q.rr, x1: x0 + q.c + q.rr, base });
  };
  b.pit = (len, ex) => {
    const x0 = b.x(); ex = ex || 0;
    b.seg(STEP * 2, t => PITD * t); b.seg(len - STEP * 4, () => 0); b.seg(STEP * 2, t => -(PITD - ex) * t);
    b.f.pits.push({ x0, x1: b.x() });
  };
  // ramp that launches over a downhill landing
  b.jump = (h, len = 130) => { b.seg(len, t => -h * t); b.seg(320, t => h * smooth(t)); };
  // ramp, gap (pit), landing slope
  b.gap = (h, gap) => { b.seg(90, t => -h * t); b.pit(gap, 28 + gap * 0.3); b.seg(300, t => (h + 20) * smooth(t)); };
  // big launch jump: the lip kicks the bike high enough for a full flip
  b.big = gap => {
    b.seg(150, t => -45 * t); b.f.kicks.push({ x: b.x() });
    b.pit(gap, 70); b.seg(550, t => 90 * smooth(t)); b.flat(150);
  };
  return b;
}

function randSeg(b, d, pits) {
  const r = b.r;
  if (b.y > 520) { b.climb(800, 200 + r() * 80); return; }
  if (b.y < -520) { b.drop(800, 200 + r() * 100); return; }
  const opts = [['hill', 3], ['rocks', 3 + d * 0.3], ['water', 2], ['jump', 2], ['slide', 2], ['boost', 1.5], ['bumps', 2], ['climb', 1.5]];
  if (pits && d > 1.6) opts.push(['gap', 1.6 + d * 0.15]);
  let tot = 0; for (const o of opts) tot += o[1];
  let k = r() * tot, pick = 'hill';
  for (const o of opts) { k -= o[1]; if (k <= 0) { pick = o[0]; break; } }
  switch (pick) {
    case 'hill': b.hill(500 + r() * 300, 25 + r() * 45); break;
    case 'rocks': b.rocks(500 + r() * 300, 3 + Math.floor(r() * 4) + Math.floor(d / 2.5), 24 + Math.min(10, d)); break;
    case 'water': b.water(500 + r() * 300, 28 + r() * 16); break;
    case 'jump': b.flat(250); b.jump(40 + r() * 35); break;
    case 'slide': b.drop(500 + r() * 250, 140 + r() * 100); break;
    case 'boost': b.flat(100); b.boost(260); b.flat(100); break;
    case 'bumps': b.bumps(450 + r() * 300, 8 + r() * 8, 90 + r() * 50); break;
    case 'climb': b.climb(500 + r() * 250, 70 + r() * 70); break;
    case 'gap': { b.check(); b.flat(560); const gap = Math.min(150, 55 + d * 8 + r() * 15); b.gap(14 + gap * 0.08, gap); break; }
  }
}

function worldFrom(b, o) {
  const w = { h: b.h, f: b.f, b, theme: o.theme | 0, finishX: o.finishX || 1e9, parts: [], kind: o.kind };
  return w;
}
function buildRace(seed, len) {
  const b = makeBuilder(seed);
  b.flat(900);
  let last = 0;
  while (b.x() < len) {
    randSeg(b, 1 + b.x() / 9000, false);
    b.flat(140 + b.r() * 260);
    if (b.x() - last > 2600) { b.check(); last = b.x(); }
  }
  b.flat(900);
  const fx = b.x(); b.flat(1800);
  return worldFrom(b, { theme: seed % THEMES.length, finishX: fx, kind: 'race' });
}
function buildEndless(seed) {
  const b = makeBuilder(seed);
  b.flat(1200);
  const w = worldFrom(b, { theme: seed % THEMES.length, kind: 'endless' });
  w.ensure = x => { while (b.x() < x) { randSeg(b, 1 + b.x() / 5000, true); b.flat(130 + b.r() * 250); } };
  w.ensure(4000);
  return w;
}
// every level has its own name, look and mix of obstacles
const OBBY_SPECS = [
  ['First Flight', ['big', 'gap']],
  ['Kicker Park', ['big', 'jump', 'gap']],
  ['Gap Attack', ['gap', 'big', 'gap', 'jump']],
  ['Stairway', ['jump', 'big', 'gap']],
  ['Hop Scotch', ['multi', 'big']],
  ['Big Air', ['big', 'jump', 'big', 'gap']],
  ['Double Trouble', ['double', 'gap']],
  ['Drop Zone', ['slidegap', 'big']],
  ['Speed Demon', ['mega', 'gap']],
  ['Cliff Dive', ['slidegap', 'jump', 'big']],
  ['Frog Leaps', ['multi', 'gap', 'big']],
  ['Mountain Climb', ['big', 'slidegap', 'jump']],
  ['Stepping Stones', ['multi', 'double', 'gap']],
  ['Mega Ramps', ['mega', 'slidegap', 'big']],
  ['Air Time', ['double', 'multi', 'jump']],
  ['Leap Of Faith', ['multi', 'big', 'slidegap', 'gap']],
  ['Sky High', ['mega', 'double']],
  ['No Rest', ['double', 'multi', 'slidegap']],
  ['Gauntlet', ['mega', 'multi', 'slidegap', 'double']],
  ['The Final Jump', ['double', 'multi', 'mega', 'slidegap']],
];
function buildObby(l) {
  const b = makeBuilder(5000 + l * 131), r = b.r, d = l, mix = OBBY_SPECS[l - 1][1];
  b.flat(800);
  b.check();
  let last = 0;
  // about 500 m (HUD metres are 40 px) including the finale
  for (let i = 0; b.x() < 18200; i++) {
    const pick = mix[i % mix.length];
    switch (pick) {
      case 'rocks': b.rocks(450 + d * 14, 3 + Math.floor(d * 0.5), 22 + Math.min(14, d * 0.8)); break;
      case 'rockfield': b.rocks(900, 8 + Math.floor(d / 2), 24 + Math.min(14, d * 0.7)); break;
      case 'water': b.water(500 + d * 18, 40); break;
      case 'bumps': b.bumps(600, 8 + d * 0.7, 90 + d * 3); break;
      case 'climb': { const rs = 80 + d * 6; b.climb(rs * 3.4, rs); break; }
      case 'hill': { const am = 50 + d * 4; b.hill(Math.max(500, am * 9), am); break; }
      case 'jump': b.flat(300); b.jump(45 + d * 1.5); break;
      case 'gap': { b.check(); last = b.x(); b.flat(620); const gp = Math.min(148, 55 + d * 6); b.gap(14 + gp * 0.08, gp); break; }
      case 'big': b.check(); last = b.x(); b.flat(520); b.big(Math.min(330, 170 + d * 8)); break;
      case 'multi': {
        b.check(); last = b.x(); b.flat(450);
        const cnt = 2 + Math.floor(d / 6);
        for (let j = 0; j < cnt; j++) { b.flat(230); b.seg(80, t => -14 * t); b.pit(Math.min(85, 50 + d * 2), 30); b.seg(110, t => 14 * smooth(t)); }
        b.flat(200);
        break;
      }
      case 'slidegap': {
        b.check(); last = b.x(); b.flat(200); b.drop(500, 190); b.flat(120);
        const gp = Math.min(150, 60 + d * 6);
        b.gap(14 + gp * 0.08, gp);
        break;
      }
      case 'mega': b.check(); last = b.x(); b.flat(320); b.boost(260); b.flat(220); b.big(Math.min(420, 270 + d * 8)); break;
      case 'double': b.check(); last = b.x(); b.flat(520); b.big(170 + d * 5); b.flat(260); b.big(190 + d * 6); break;
      case 'stairs': for (let j = 0; j < 4; j++) { b.climb(190, 42 + d); b.flat(110); } b.drop(560, 160 + d * 4); break;
      case 'valley': b.drop(520, 190 + d * 3); b.flat(200); b.climb(760, 190 + d * 3); break;
      case 'rollers': for (let j = 0; j < 3; j++) b.hill(620, 55 + d * 1.5); break;
      case 'boost': b.flat(120); b.boost(420); b.flat(200); break;
    }

    b.flat(160 + Math.max(0, 200 - d * 9) + r() * 80);
    if (b.x() - last > 1500) { b.check(); last = b.x(); }
    if (b.y > 520) b.climb(900, 300);
    if (b.y < -520) b.drop(800, 300);
  }
  // every level ends on a finale jump
  b.check(); b.flat(520); b.big(Math.min(340, 200 + d * 7));
  b.flat(500);
  const fx = b.x(); b.flat(1500);
  return worldFrom(b, { theme: (l - 1) % THEMES.length, finishX: fx, kind: 'obby' });
}

// ---------------------------------------------------------------- terrain queries
function gY(w, x) {
  const h = w.h; const i = x / STEP;
  if (i <= 0) return h[0];
  if (i >= h.length - 1) return h[h.length - 1];
  const i0 = i | 0; return h[i0] + (h[i0 + 1] - h[i0]) * (i - i0);
}
const slopeAt = (w, x) => Math.atan2(clamp(gY(w, x + 25) - gY(w, x - 25), -55, 55), 50);
const Q = { nx: 0, ny: -1, pen: 0, px: 0, py: 0 };
function query(w, cx, cy, r) {
  const h = w.h;
  const i0 = Math.max(0, Math.floor((cx - r) / STEP) - 1), i1 = Math.min(h.length - 2, Math.floor((cx + r) / STEP) + 1);
  let bd = 1e18, bi = -1, bt = 0, bin = false, bpx = 0, bpy = 0;
  for (let i = i0; i <= i1; i++) {
    const ax = i * STEP, ay = h[i], ey = h[i + 1] - ay;
    let t = ((cx - ax) * STEP + (cy - ay) * ey) / (STEP * STEP + ey * ey);
    const inside = t > 0 && t < 1;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + t * STEP, py = ay + t * ey, dx = cx - px, dy = cy - py, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; bi = i; bin = inside; bpx = px; bpy = py; }
  }
  if (bi < 0) return null;
  const d = Math.sqrt(bd);
  const ey = h[bi + 1] - h[bi], len = Math.hypot(STEP, ey);
  const sx = ey / len, sy = -STEP / len; // up-normal of the segment
  const dx = cx - bpx, dy = cy - bpy;
  if (bin && dx * sx + dy * sy < 0) { Q.nx = sx; Q.ny = sy; Q.pen = Math.min(r + d, r * 2.2); Q.px = bpx; Q.py = bpy; return Q; }
  if (d >= r) return null;
  if (d < 1e-6) { Q.nx = sx; Q.ny = sy; } else { Q.nx = dx / d; Q.ny = dy / d; }
  Q.pen = r - d; Q.px = bpx; Q.py = bpy;
  return Q;
}
function waterAt(w, x) { const a = w.f.water; for (let i = 0; i < a.length; i++) if (x > a[i].x0 && x < a[i].x1) return a[i].y; return null; }
function boostAt(w, x) { const a = w.f.boosts; for (let i = 0; i < a.length; i++) if (x > a[i].x0 && x < a[i].x1) return true; return false; }

// ---------------------------------------------------------------- bike
const KS = 9000, KD = 140, MU = 1.4, INERT = 900;
function makeBike(def, w, x, vx) {
  const sl = slopeAt(w, x);
  const gy = gY(w, x);
  return {
    def, x, y: gy - 8 - def.R - 4, vx: vx || 0, vy: 0, th: sl, w: 0, riderOn: true,
    wr: 0, wf: 0, air: 0, onR: false, onF: false, bodyHit: false, headHit: false, impact: 0,
    fallRef: gy, gAng: sl, whip: 0, whipOn: false, bar: 0, barOn: false, rot: 0, wheelT: 0, stopT: 0, speedMul: 1, inW: false, spd: 0, thr: 0,
    contacts: [
      { id: 'r', x: -29, y: 8, r: def.R }, { id: 'f', x: 29, y: 8, r: def.R },
      { id: 't', x: -42, y: -9, r: 4 }, { id: 'b', x: 33, y: -30, r: 4 }, { id: 'h', x: 4, y: -58, r: 8 },
    ],
  };
}
function stepBike(P, k, dt) {
  const b = P.bike, d = b.def, w = P.world;
  const ctl = (b.riderOn && P.canDrive) ? k : null;
  const thr = ctl ? (ctl.up ? 1 : 0) - (ctl.dn ? 1 : 0) : 0, lean = ctl ? (ctl.r ? 1 : 0) - (ctl.l ? 1 : 0) : 0;
  b.thr = thr;
  const cs = Math.cos(b.th), sn = Math.sin(b.th);
  let Fx = 0, Fy = G, T = 0, rC = false, fC = false, hH = false, bH = false, inW = false, gs = 0, gn = 0;
  const pad = boostAt(w, b.x), boosting = pad || b.boostT > 0;
  const cList = b.contacts;
  for (let ci = 0; ci < cList.length; ci++) {
    const c = cList[ci];
    if (c.id === 'h' && (!b.riderOn || P.hop || P.handT > 0)) continue;
    const rx = c.x * cs - c.y * sn, ry = c.x * sn + c.y * cs;
    const cx = b.x + rx, cy = b.y + ry;
    if (c.id === 'r' || c.id === 'f') { const wl = waterAt(w, cx); if (wl !== null && cy + c.r * 0.4 > wl) inW = true; }
    const hit = query(w, cx, cy, c.r);
    if (!hit) continue;
    const nx = hit.nx, ny = hit.ny, arx = hit.px - b.x, ary = hit.py - b.y;
    const vx = b.vx - b.w * ary, vy = b.vy + b.w * arx;
    const vn = vx * nx + vy * ny, tx = -ny, ty = nx, vt = vx * tx + vy * ty;
    let N = KS * hit.pen - KD * vn; if (N < 0) N = 0;
    if (-vn > b.impact) b.impact = -vn;
    let Ft = 0;
    const vmax = (d.speed * b.speedMul + (boosting ? 220 : 0)) * (inW ? 0.68 : 1);
    if (c.id === 'r' || c.id === 'f') { gs += Math.atan2(nx, -ny); gn++; }
    if (c.id === 'r') {
      rC = true;
      if (b.riderOn) {
        if (thr > 0) { Ft = d.acc * clamp(1 - vt / vmax, 0, 1.3) * (inW ? 0.75 : 1); if (vt > vmax) Ft = -(vt - vmax) * 2; }
        else if (thr < 0) { Ft = vt > 40 ? -520 : -(d.acc / 3) * clamp(1 + vt / (vmax / 3), 0, 1.3); }
        else Ft = Math.abs(vt) < 25 ? -vt * 40 : -vt * 0.35;
      } else Ft = -vt * 0.45;
      Ft = clamp(Ft, -MU * N, MU * N);
      if (boosting) Ft += pad ? 1000 : 600;
    } else if (c.id === 'f') {
      fC = true;
      Ft = -vt * (b.riderOn ? ((b.onF && !b.onR) ? 0.5 : 0.1) : 0.45);
      Ft = clamp(Ft, -MU * N, MU * N);
    } else {
      if (c.id === 'h') hH = true; else bH = true;
      Ft = clamp(-vt * 25, -0.9 * N, 0.9 * N);
    }
    const fx = N * nx + Ft * tx, fy = N * ny + Ft * ty;
    Fx += fx; Fy += fy; T += arx * fy - ary * fx;
    if (c.id === 'r' && rC && Math.random() < 0.25 && Math.abs(vt) > 120) addPart(w, hit.px, hit.py, -vt * 0.2, -60 - Math.random() * 60, inW ? 2 : 0);
  }
  if (inW) { Fx -= 1.2 * b.vx; Fy -= 0.5 * b.vy; }
  Fx -= 0.00022 * b.vx * Math.abs(b.vx); Fy -= 0.00022 * b.vy * Math.abs(b.vy);
  T += lean * d.lean * (inW ? 0.6 : 1) * ((rC || fC) ? 1.45 : 0.7);
  b.vx += Fx * dt; b.vy += Fy * dt; b.w += (T / INERT) * dt;
  b.w /= (1 + (2.2 + (inW ? 4 : 0) + (rC && !fC ? 3 : 0)) * dt);
  b.w = clamp(b.w, -16, 16);
  b.x += b.vx * dt; b.y += b.vy * dt; b.th += b.w * dt;
  if (b.x < 30) { b.x = 30; if (b.vx < 0) b.vx = 0; }
  if (gn) b.gAng = clamp(gs / gn, -0.9, 0.9);
  b.onR = rC; b.onF = fC; b.headHit = hH; b.bodyHit = bH; b.inW = inW;
}

// ---------------------------------------------------------------- particles
function addPart(w, x, y, vx, vy, kind) {
  if (w.parts.length > 160) return;
  w.parts.push({ x, y, vx, vy, t: 0, life: 0.5 + Math.random() * 0.4, kind });
}
function stepParts(w, dt) {
  for (let i = w.parts.length - 1; i >= 0; i--) {
    const p = w.parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === 2 ? 900 : 120) * dt;
    if (p.t > p.life) w.parts.splice(i, 1);
  }
}

// ---------------------------------------------------------------- rider pose + ragdoll
const LEN = { sh: 27, head: 13, th: 18, sk: 18, ua: 15, fa: 15 };
function poseTarget(name) {
  let hx, hy, lean, fa, fb, ha, hb;
  const sh = () => ({ x: hx + LEN.sh * Math.sin(lean), y: hy - LEN.sh * Math.cos(lean) });
  switch (name) {
    case 'seat': hx = -17; hy = -59; lean = 0.1; fa = [-18, -25]; fb = [-8, -25]; { const s = sh(); ha = [s.x + 24, s.y - 6]; hb = [s.x - 22, s.y - 8]; } break;
    case 'bar':  hx = 22; hy = -65; lean = 0.15; fa = [23, -31]; fb = [31, -31]; { const s = sh(); ha = [s.x - 20, s.y - 8]; hb = [s.x + 18, s.y - 10]; } break;
    case 'lean': hx = 2; hy = -26; lean = 1.4; fa = [-1, 0]; fb = [3, 0]; { const s = sh(); ha = [s.x + 22, s.y + 28]; hb = [s.x + 18, s.y + 30]; } break;
    default:     hx = -15; hy = -24; lean = 0.55; fa = [-1, 0]; fb = [3, -1]; ha = [24, -35]; hb = [22, -34];
  }
  return { hx, hy, lean, fax: fa[0], fay: fa[1], fbx: fb[0], fby: fb[1], hax: ha[0], hay: ha[1], hbx: hb[0], hby: hb[1] };
}
function ik(a, b, l1, l2, dir) {
  const dx = b.x - a.x, dy = b.y - a.y; const dd = Math.hypot(dx, dy) || 1;
  const d = clamp(dd, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const aa = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - aa * aa));
  const ux = dx / dd, uy = dy / dd;
  return { x: a.x + ux * aa + (-uy) * hh * dir, y: a.y + uy * aa + ux * hh * dir };
}
function riderJoints(P) {
  const p = P.pose, hh = P.hop ? 70 * Math.sin(Math.PI * P.hop.t / 0.75) : 0;
  const hip = { x: p.hx, y: p.hy - hh };
  const sh = { x: hip.x + LEN.sh * Math.sin(p.lean), y: hip.y - LEN.sh * Math.cos(p.lean) };
  const hd = p.lean - clamp(wrap(p.lean + (P.bike ? P.bike.th : 0)) * 0.35, -0.7, 0.7);
  const head = { x: sh.x + LEN.head * Math.sin(hd), y: sh.y - LEN.head * Math.cos(hd) };
  const reach = (a, t, max) => { const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy); return d > max ? { x: a.x + dx / d * max, y: a.y + dy / d * max } : t; };
  const L = LEN.th + LEN.sk - 0.5, A = LEN.ua + LEN.fa - 0.3;
  const fA = reach(hip, { x: p.fax, y: p.fay - hh * 1.15 }, L), fB = reach(hip, { x: p.fbx, y: p.fby - hh * 1.15 }, L);
  const hA = reach(sh, { x: p.hax, y: p.hay - hh * 0.9 }, A), hB = reach(sh, { x: p.hbx, y: p.hby - hh * 0.9 }, A);
  return { head, sh, hip, kA: ik(hip, fA, LEN.th, LEN.sk, -1), fA, kB: ik(hip, fB, LEN.th, LEN.sk, -1), fB,
    eA: ik(sh, hA, LEN.ua, LEN.fa, 1), hA, eB: ik(sh, hB, LEN.ua, LEN.fa, 1), hB };
}
const RAG_NAMES = ['head', 'sh', 'hip', 'kA', 'fA', 'kB', 'fB', 'eA', 'hA', 'eB', 'hB'];
const RAG_BONES = [['head', 'sh', LEN.head], ['sh', 'hip', LEN.sh], ['hip', 'kA', LEN.th], ['kA', 'fA', LEN.sk], ['hip', 'kB', LEN.th], ['kB', 'fB', LEN.sk],
  ['sh', 'eA', LEN.ua], ['eA', 'hA', LEN.fa], ['sh', 'eB', LEN.ua], ['eB', 'hB', LEN.fa]];
const RAG_SOFT = [['head', 'hip', 38, 0.25], ['hip', 'fA', 34, 0.08], ['hip', 'fB', 34, 0.08], ['sh', 'kA', 38, 0.05]];
function makeRagdoll(P) {
  const b = P.bike, j = riderJoints(P), cs = Math.cos(b.th), sn = Math.sin(b.th), rg = {};
  const dt = 1 / 120;
  for (const n of RAG_NAMES) {
    const l = j[n], rx = l.x * cs - l.y * sn, ry = l.x * sn + l.y * cs;
    const vx = b.vx - b.w * ry + (Math.random() - 0.5) * 120, vy = b.vy + b.w * rx - 60 - Math.random() * 120;
    rg[n] = { x: b.x + rx, y: b.y + ry, ox: b.x + rx - vx * dt, oy: b.y + ry - vy * dt };
  }
  return rg;
}
function stepRagdoll(P, w, dt) {
  const rg = P.ragdoll; if (!rg) return;
  for (const n of RAG_NAMES) {
    const p = rg[n]; const vx = (p.x - p.ox) * 0.995, vy = (p.y - p.oy) * 0.995;
    p.ox = p.x; p.oy = p.y; p.x += vx; p.y += vy + G * dt * dt;
  }
  for (let it = 0; it < 6; it++) {
    for (const [a, c, L] of RAG_BONES) {
      const A = rg[a], B = rg[c]; let dx = B.x - A.x, dy = B.y - A.y; const d = Math.hypot(dx, dy) || 1, f = (d - L) / d * 0.5;
      A.x += dx * f; A.y += dy * f; B.x -= dx * f; B.y -= dy * f;
    }
    for (const [a, c, L, s] of RAG_SOFT) {
      const A = rg[a], B = rg[c]; let dx = B.x - A.x, dy = B.y - A.y; const d = Math.hypot(dx, dy) || 1;
      if (d > L) { const f = (d - L) / d * 0.5 * s; A.x += dx * f; A.y += dy * f; B.x -= dx * f; B.y -= dy * f; }
    }
    for (const n of RAG_NAMES) {
      const p = rg[n], g = gY(w, p.x) - 3;
      if (p.y > g) {
        const vy = p.y - p.oy; p.y = g; p.oy = p.y + vy * 0.25;
        p.ox = p.x - (p.x - p.ox) * 0.72;
      }
    }
  }
}

// ---------------------------------------------------------------- players
function newPlayer(i) {
  const prof = save.p[i];
  return {
    i, prof, def: BIKES[prof.sel], bike: null, world: null, cam: { x: 0, y: 0 }, status: 'ride', timer: 0, cpX: 300,
    canDrive: false, popups: [], coinsRun: 0, ragdoll: null, hop: null, poseName: 'ride', pose: poseTarget('ride'),
    t: 0, finishT: null, lvl: 1, over: null, tickT: 0, deadReason: '', nextCheck: 0, lastTrick: '',
  };
}
function popup(P, text, col) { P.popups.push({ t: 0, text, col: col || '#fff' }); if (P.popups.length > 4) P.popups.shift(); }
function spawn(P, x, vx) {
  P.bike = makeBike(P.def, P.world, x, vx || 0);
  P.bike.speedMul = P.speedMul || 1;
  P.canDrive = !!game && game.phase === 'play';
  P.status = 'ride'; P.ragdoll = null; P.hop = null; P.handT = 0; P.poseName = 'ride'; P.pose = poseTarget('ride');
  P.cam.x = P.bike.x + 120; P.cam.y = P.bike.y - 40;
}
function crash(P, why) {
  if (P.status !== 'ride') return;
  const b = P.bike;
  P.ragdoll = makeRagdoll(P);
  b.riderOn = false; b.whip = 0; b.bar = 0;
  P.status = 'crashed'; P.timer = 0; P.deadReason = why;
  popup(P, why, '#ff5a4a');
  onCrash(P);
}

// ---------------------------------------------------------------- tricks
// trick poses are built in world space so the rider balances against gravity while the bike tilts
function trickPose(P, name) {
  const b = P.bike, cs = Math.cos(b.th), sn = Math.sin(b.th);
  const local = (x, y) => ({ x: (x - b.x) * cs + (y - b.y) * sn, y: -(x - b.x) * sn + (y - b.y) * cs });
  const world = (x, y) => ({ x: b.x + x * cs - y * sn, y: b.y + x * sn + y * cs });
  const make = (hipW, leanW, fa, fb, ha, hb) => {
    const h = local(hipW.x, hipW.y);
    return { hx: h.x, hy: h.y, lean: wrap(leanW - b.th), fax: fa.x, fay: fa.y, fbx: fb.x, fby: fb.y, hax: ha.x, hay: ha.y, hbx: hb.x, hby: hb.y };
  };
  const torso = (hipW, lean, dx, dy) => local(hipW.x + LEN.sh * Math.sin(lean) + dx, hipW.y - LEN.sh * Math.cos(lean) + dy);
  if (name === 'seat') { // crouched stand on the seat, reaching for the bars
    const m = world(-14, -18), hip = { x: m.x - 7, y: m.y - 29 };
    return make(hip, 0.6, { x: -20, y: -18 }, { x: -9, y: -19 }, { x: 22, y: -35 }, { x: 19, y: -34 });
  }
  if (name === 'bar') { // stand on the handlebars, arms out for balance
    const m = world(22, -32), hip = { x: m.x - 8, y: m.y - 30 };
    return make(hip, 0.35, { x: 19, y: -32 }, { x: 25, y: -32 }, torso(hip, 0.35, 24, 12), torso(hip, 0.35, -24, 8));
  }
  // 'hand': hang off the back, one hand skimming the ground, the other holding on
  const rw = world(-29, 8), wx = rw.x - b.def.R - 10, wy = gY(P.world, wx) - 3;
  const sh = { x: wx + 9, y: wy - 26 }, hip = { x: sh.x + 23, y: sh.y - 14 };
  const p = make(hip, Math.atan2(sh.x - hip.x, hip.y - sh.y), { x: -2, y: -4 }, { x: 3, y: -6 }, local(wx, wy), { x: -8, y: -20 });
  p.wx = wx; p.wy = wy;
  return p;
}
function updateTricks(P, k, dt) {
  const b = P.bike, a = wrap(b.th - b.gAng);
  const grounded = b.onR || b.onF;
  // hysteresis + short grace period, so bumps don't make the rider flicker between poses
  const wNow = b.onR && !b.onF && a < (b.wh > 0 ? -0.12 : -0.28), fNow = b.onF && !b.onR && a > (b.fr > 0 ? 0.1 : 0.22);
  b.wh = wNow ? 0.25 : Math.max(0, (b.wh || 0) - dt); b.fr = fNow ? 0.25 : Math.max(0, (b.fr || 0) - dt);
  const mid = b.air > (b.wh > 0 || b.fr > 0 ? 0.25 : 0.1);
  const wheelie = b.wh > 0 && !mid, frontie = b.fr > 0 && !wheelie && !mid;
  const canTrick = P.canDrive;
  // spins: move whip/bar angle toward held direction or nearest multiple of 2PI
  const spin = (v, held, speed) => {
    if (held) return v + speed * dt;
    const t = Math.round(v / TAU) * TAU, dd = t - v;
    return Math.abs(dd) < speed * dt ? t : v + Math.sign(dd) * speed * dt;
  };
  let pose = 'ride';
  const zH = canTrick && k.z, xH = canTrick && k.x;
  if (mid) {
    b.whip = spin(b.whip, zH, 6.5); b.bar = spin(b.bar, xH, 8.5);
  } else if (wheelie) {
    b.bar = spin(b.bar, false, 8.5); b.whip = spin(b.whip, false, 6.5);
    if (xH) pose = 'hand'; else if (zH) pose = 'seat';
  } else if (frontie) {
    b.whip = spin(b.whip, false, 6.5);
    if (zH) pose = 'bar'; else if (xH) pose = 'lean';
    b.bar = spin(b.bar, false, 8.5);
  } else {
    b.whip = spin(b.whip, false, 6.5); b.bar = spin(b.bar, false, 8.5);
    if (canTrick && grounded) {
      if (k.zp && b.onR && b.onF) { b.vy -= 520; popup(P, 'JUMP', '#cde'); }
      if (xH) pose = 'seat';
    }
  }
  if (P.hop) { P.hop.t += dt; if (P.hop.t > 0.75) P.hop = null; }
  if (pose === 'hand' && P.poseName !== 'hand') popup(P, 'HAND TOUCH', '#ffd23a');
  P.poseName = pose;
  b.boostT = Math.max(0, (b.boostT || 0) - dt);
  if ((wheelie || frontie) && pose !== 'ride') { if (b.boostT === 0) popup(P, 'SPEED BOOST!', '#ffb300'); b.boostT = Math.max(b.boostT, 0.4); }
  // head can't crash while hanging off, nor while climbing back up
  P.handT = pose === 'hand' ? 0.3 : Math.max(0, (P.handT || 0) - dt);
  // pose blending
  const tg = pose === 'hand' || pose === 'seat' || pose === 'bar' ? trickPose(P, pose) : poseTarget(pose), p = P.pose, f = Math.min(1, dt * 11);
  for (const key in p) p[key] = key === 'lean' ? p[key] + wrap(tg[key] - p[key]) * f : lerp(p[key], tg[key], f);
  if (pose === 'hand' && Math.abs(b.spd) > 80 && Math.random() < 0.5) addPart(P.world, tg.wx, tg.wy, -b.spd * 0.15, -40 - Math.random() * 50, 0);
  // head contact point follows the rider
  const j = riderJoints(P); const hc = b.contacts[4]; hc.x = j.head.x; hc.y = j.head.y - 2;
  // air tracking
  if (grounded || b.bodyHit) { b.airPrev = b.air; b.air = 0; } else { b.airPrev = 0; b.air += dt; }
  // flips counted while airborne
  if (mid) b.rot += wrap(b.th - (b.lastTh === undefined ? b.th : b.lastTh));
  b.lastTh = b.th;
  // wheelie / stoppie timers
  if (wheelie) { b.wheelT += dt; } else if (b.wheelT > 0) { if (b.wheelT > 1.2) popup(P, 'WHEELIE ' + b.wheelT.toFixed(1) + 's', '#ffd23a'); b.wheelT = 0; }
  if (frontie) { b.stopT += dt; } else if (b.stopT > 0) { if (b.stopT > 0.6) popup(P, 'FRONT WHEEL ' + b.stopT.toFixed(1) + 's', '#7be0ff'); b.stopT = 0; }
}
function landingCheck(P) {
  const b = P.bike, w = P.world;
  const rel = wrap(b.th - b.gAng);
  if (Math.abs(rel) > 1.15) return crash(P, 'BAD LANDING');
  if (b.impact > 1500) return crash(P, 'HARD LANDING');
  const we = Math.abs(b.whip - Math.round(b.whip / TAU) * TAU), be = Math.abs(b.bar - Math.round(b.bar / TAU) * TAU);
  if (we > 1.1) return crash(P, 'TAILWHIP FAIL');
  if (be > 1.5) return crash(P, 'BARSPIN FAIL');
  const nw = Math.round(Math.abs(b.whip) / TAU), nb = Math.round(Math.abs(b.bar) / TAU), fl = Math.round(Math.abs(b.rot) / TAU);
  const names = [];
  if (nw) names.push((nw > 1 ? nw + 'x ' : '') + 'TAILWHIP');
  if (nb) names.push((nb > 1 ? nb + 'x ' : '') + 'BARSPIN');
  if (fl && Math.abs(b.rot) > 5.2) names.push((fl > 1 ? fl + 'x ' : '') + (b.rot < 0 ? 'BACKFLIP' : 'FRONTFLIP'));
  if (names.length) { popup(P, names.join(' + '), '#ff9bf0'); popup(P, 'SPEED BOOST!', '#ffb300'); b.boostT = 1.2 + 0.4 * names.length; }
  b.whip = 0; b.bar = 0; b.rot = 0;
}
function crashCheck(P) {
  const b = P.bike, w = P.world;
  if (b.headHit && !P.hop) return crash(P, 'HEAD HIT');
  if (b.airPrev > 0.06 && b.air === 0) landingCheck(P);
  if (P.status !== 'ride') return;
  const rel = wrap(b.th - b.gAng), grounded = b.onR || b.onF || b.bodyHit;
  if (b.onR && !b.onF && rel < -1.32) return crash(P, 'LOOPED OUT');
  if (b.onF && !b.onR && rel > 1.2) return crash(P, 'OVER THE BARS');
  if (b.bodyHit && Math.abs(rel) > 1.4) return crash(P, 'WIPEOUT');
  if (grounded && !b.bodyHit) b.fallRef = b.y;
  if (b.y > b.fallRef + 700) return crash(P, 'FELL');
}

// ---------------------------------------------------------------- game / modes
let scene = 'menu', game = null, sel = 0;
const menuItems = [
  ['RACE', 'Random map: hills, rocks, water, ramps, slides, boosts. First to the flag.'],
  ['OBBY', '20 jumping levels. Beat one to unlock the next. Gets harder every level.'],
  ['TAG', 'Runner vs Tagger. Survive the longest as the runner. 2 rounds.'],
  ['ENDLESS RIDE', 'Never-ending road. If one dies, the other must survive 30s from the lava.'],
  ['GARAGE', 'Buy and pick your bike. 10 bikes, the best needs the Obby key.'],
];
let obbySel = [1, 1];
function startGame(mode, o) {
  o = o || {};
  const seed = (Math.random() * 1e9) | 0;
  game = { mode, players: [newPlayer(0), newPlayer(1)], phase: 'count', cd: 3.2, t: 0, paused: false, over: null, seed };
  const [A, B] = game.players;
  if (mode === 'race') {
    const w = buildRace(seed, 24000); A.world = B.world = w; spawn(A, 300); spawn(B, 300);
  } else if (mode === 'obby') {
    for (const P of game.players) { P.lvl = o.lv ? o.lv[P.i] : 1; startObbyLevel(P); }
  } else if (mode === 'tag') {
    const w = buildRace(seed, 60000); A.world = B.world = w;
    game.tag = { round: 1, runner: Math.random() < 0.5 ? 0 : 1, times: [null, null], rt: 0, phase: 'run', brk: 0, msg: '' };
    setupTagRound();
  } else if (mode === 'endless') {
    const w = buildEndless(seed); A.world = B.world = w; spawn(A, 300); spawn(B, 300);
    game.lava = null; game.surv = 0; game.waiter = -1; game.dist = [0, 0];
  }
  scene = 'game'; gpressed.clear();
}
function startObbyLevel(P) {
  P.world = buildObby(P.lvl); P.cpX = 300; P.t = 0; P.finishT = null; P.over = null; P.canDrive = false;
  spawn(P, 300);
}
function setupTagRound() {
  const T = game.tag, [A, B] = game.players;
  T.rt = 0; T.phase = 'run'; T.msg = '';
  const rn = game.players[T.runner], tg = game.players[1 - T.runner];
  rn.speedMul = 1; tg.speedMul = 1.07;
  spawn(rn, 1000); spawn(tg, 480);
  game.phase = 'count'; game.cd = 3.2;
}
function onCrash(P) {
  const g = game;
  if (g.mode === 'race' || g.mode === 'obby') { P.timer = 1.8; }
  else if (g.mode === 'tag') {
    const T = g.tag;
    if (P.i === T.runner && T.phase === 'run') endTagRound('fell');
    else P.timer = 1.5;
  } else if (g.mode === 'endless') {
    P.status = 'dead';
    const other = g.players[1 - P.i];
    if (other.status === 'dead' || other.status === 'crashed') { endEndless(); return; }
    if (g.waiter < 0) {
      g.waiter = P.i; g.surv = 30;
      g.lava = { x: other.bike.x - 520, speed: other.def.speed * 0.5 };
      popup(other, 'SURVIVE 30s! KEEP MOVING', '#ffb300');
    } else endEndless();
  }
}
function respawnAtCheckpoint(P) {
  const w = P.world; let x = P.cpX;
  spawn(P, x, 0);
  P.canDrive = game.phase === 'play';
}
function endTagRound(how) {
  const T = game.tag;
  T.times[T.runner] = T.rt; T.phase = 'break'; T.brk = 3.6;
  T.msg = (how === 'fell' ? 'FELL! ' : how === 'end' ? 'REACHED THE END! ' : 'TAGGED! ') + 'P' + (T.runner + 1) + ' ran ' + T.rt.toFixed(1) + 's';
}
function endEndless() {
  if (game.over) return;
  const g = game, lines = [];
  for (const P of g.players) { const c = P.coinsRun; P.prof.coins += c; lines.push('P' + (P.i + 1) + ': ' + Math.round(g.dist[P.i] / 40) + ' m   +' + c + ' coins'); }
  doSave();
  g.phase = 'over'; g.over = { title: 'GAME OVER', lines };
}
function finishRace(P) {
  P.status = 'finished'; P.finishT = game.t; P.canDrive = false;
  popup(P, 'FINISH!', '#7dff9a');
}
function awardRace() {
  const g = game, [A, B] = g.players, lines = [];
  const win = A.finishT !== null && (B.finishT === null || A.finishT <= B.finishT) ? A : (B.finishT !== null ? B : null);
  for (const P of g.players) {
    let c;
    if (P.finishT === null) c = 15; else c = Math.round(30 + P.finishT * 1.6) + (P === win ? 30 : 0);
    P.prof.coins += c;
    lines.push('P' + (P.i + 1) + ': ' + (P.finishT === null ? 'DNF' : P.finishT.toFixed(1) + 's') + (P === win ? '  (WINNER)' : '') + '   +' + c + ' coins');
  }
  doSave(); g.phase = 'over'; g.over = { title: win ? 'P' + (win.i + 1) + ' WINS THE RACE!' : 'NO FINISHERS', lines };
}
function awardTag() {
  const g = game, T = g.tag, lines = [];
  const t0 = T.times[0], t1 = T.times[1];
  const win = t0 === t1 ? -1 : t0 > t1 ? 0 : 1;
  for (let i = 0; i < 2; i++) {
    const t = T.times[i], c = i === win ? Math.round(40 + t * 2) : Math.round(15 + t * 1.5) + (win < 0 ? 15 : 0);
    save.p[i].coins += c; lines.push('P' + (i + 1) + ' ran ' + t.toFixed(1) + 's   +' + c + ' coins');
  }
  doSave(); g.phase = 'over'; g.over = { title: win < 0 ? 'TIE!' : 'P' + (win + 1) + ' WINS TAG!', lines };
}

function stepGame(dt) {
  const g = game; if (!g || g.paused) return;
  if (g.phase === 'count') {
    g.cd -= dt;
    if (g.cd <= 0) { g.phase = 'play'; for (const P of g.players) if (P.status === 'ride') P.canDrive = true; }
  } else if (g.phase === 'play') g.t += dt;
  const ws = new Set();
  for (const P of g.players) {
    ws.add(P.world);
    if (g.mode === 'endless' && P.world.ensure) P.world.ensure(Math.max(g.players[0].bike.x, g.players[1].bike.x) + 4200);
    playerFrame(P, dt);
  }
  for (const w of ws) stepParts(w, dt);
  modeUpdate(dt);
}

function playerFrame(P, dt) {
  const g = game, k = keysOf(P.i), b = P.bike, w = P.world;
  P.t += g.phase === 'play' ? dt : 0;
  for (const p of P.popups) p.t += dt;
  P.popups = P.popups.filter(p => p.t < 2);
  if (P.status === 'ride' || P.status === 'finished' || P.status === 'complete') {
    if (P.status === 'ride') updateTricks(P, k, dt);
    const h = dt / SUB;
    b.impact = 0;
    const front = b.x + 29;
    for (let s = 0; s < SUB; s++) stepBike(P, k, h);
    if (P.status === 'ride') for (const j of w.f.kicks) if (front < j.x && b.x + 29 >= j.x && (b.onR || b.onF)) {
      b.vy = -680; b.vx = Math.max(b.vx, 480); b.w = 0; b.y -= 6; popup(P, 'BIG AIR - FLIP IT!', '#ffd23a');
    }
    // wheels
    const sp = b.vx * Math.cos(b.th) + b.vy * Math.sin(b.th);
    b.spd = sp;
    b.wr += (b.onR ? sp / b.def.R : (b.thr > 0 ? 28 : sp / b.def.R * 0.9)) * dt;
    b.wf += (b.onF ? sp / b.def.R : b.wf * 0 + 4) * dt;
    if (P.status === 'ride') {
      crashCheck(P);
      // manual respawn
      if (k.rp && g.phase === 'play' && g.mode !== 'endless' && !(g.mode === 'tag' && P.i === g.tag.runner)) { P.world.parts.length = 0; respawnAtCheckpoint(P); }
    }
    // checkpoints
    if (P.status === 'ride') for (const c of w.f.checks) if (c.x > P.cpX && b.x > c.x) { P.cpX = c.x; popup(P, 'CHECKPOINT', '#7dff9a'); }
  } else {
    // crashed / dead: bike coasts without rider
    const h = dt / SUB; b.impact = 0;
    for (let s = 0; s < SUB; s++) stepBike(P, k, h);
    b.wr += b.spd / b.def.R * dt;
    for (let s = 0; s < 2; s++) stepRagdoll(P, w, dt / 2);
    P.timer -= dt;
    if (P.status === 'crashed' && P.timer <= 0 && g.phase !== 'over') {
      if (g.mode === 'race' || g.mode === 'obby') respawnAtCheckpoint(P);
      else if (g.mode === 'tag') {
        const T = g.tag;
        if (P.i !== T.runner && T.phase === 'run') { const rn = g.players[T.runner].bike; spawn(P, rn.x - 260, rn.vx * 0.8); P.canDrive = true; }
      }
    }
  }
  // fall into the void well below everything
  if (P.status === 'crashed' || P.status === 'dead') {
    const hip = P.ragdoll ? P.ragdoll.hip : b;
    P.cam.x = lerp(P.cam.x, hip.x + 100, Math.min(1, dt * 4)); P.cam.y = lerp(P.cam.y, hip.y - 30, Math.min(1, dt * 3));
  } else {
    const tx = b.x + clamp(b.vx * 0.25, -80, 260) + 100, ty = b.y - 50;
    P.cam.x = lerp(P.cam.x, tx, Math.min(1, dt * 7)); P.cam.y = lerp(P.cam.y, ty, Math.min(1, dt * 4));
  }
  engineSound(P);
}

function modeUpdate(dt) {
  const g = game, [A, B] = g.players;
  if (g.mode === 'race') {
    if (g.phase === 'play') {
      for (const P of g.players) if (P.status === 'ride' && P.bike.x >= P.world.finishX) finishRace(P);
      const fin = g.players.filter(P => P.finishT !== null);
      if (fin.length === 2 || (fin.length === 1 && g.t - fin[0].finishT > 25) || g.t > 300) { if (!g.endT) g.endT = 2; }
      if (g.endT) { g.endT -= dt; if (g.endT <= 0) awardRace(); }
    }
  } else if (g.mode === 'obby') {
    for (const P of g.players) {
      if (P.status === 'ride' && g.phase === 'play' && P.bike.x >= P.world.finishX) {
        P.status = 'complete'; P.canDrive = false; P.finishT = P.t;
        const first = P.lvl > P.prof.obby, f = first ? 1 : 0.3;
        const base = Math.round(obbyBase(P.lvl) * f), bonus = Math.round(obbyBonus(P.lvl) * f);
        P.prof.coins += base + bonus; if (first) P.prof.obby = P.lvl; doSave();
        P.over = { base, bonus, first };
      }
      if (P.status === 'complete') {
        const k = keysOf(P.i);
        if (k.zp && P.lvl < OBBY_LEVELS) { P.lvl++; startObbyLevel(P); P.canDrive = true; }
        else if (k.xp) { startObbyLevel(P); P.canDrive = true; }
      }
    }
  } else if (g.mode === 'tag') {
    const T = g.tag;
    if (g.phase === 'play' && T.phase === 'run') {
      T.rt += dt;
      const rn = g.players[T.runner], tg = g.players[1 - T.runner];
      if (rn.status === 'ride' && tg.status === 'ride') {
        if (Math.abs(rn.bike.x - tg.bike.x) < 50 && Math.abs(rn.bike.y - tg.bike.y) < 70) endTagRound('tag');
      }
      if (T.phase === 'run' && rn.status === 'ride' && rn.bike.x > rn.world.finishX) endTagRound('end');
    } else if (T.phase === 'break') {
      T.brk -= dt;
      if (T.brk <= 0) {
        if (T.round === 1) { T.round = 2; T.runner = 1 - T.runner; setupTagRound(); }
        else awardTag();
      }
    }
  } else if (g.mode === 'endless') {
    if (g.phase === 'play') {
      for (const P of g.players) {
        if (P.status === 'ride') {
          g.dist[P.i] = Math.max(g.dist[P.i], P.bike.x);
          P.tickT += dt;
          if (P.tickT >= 2.5) { P.tickT = 0; if (P.bike.spd > 100) { const c = 2 + Math.floor(P.bike.x / 8000); P.coinsRun += c; popup(P, '+' + c + ' coins', '#ffd23a'); } }
        }
      }
      if (g.lava) {
        const alive = g.players[1 - g.waiter];
        g.lava.x += g.lava.speed * dt;
        if (alive.status === 'ride') {
          g.surv -= dt;
          if (alive.bike.x - 20 < g.lava.x) { crash(alive, 'BURNED!'); }
          else if (g.surv <= 0) {
            const wP = g.players[g.waiter];
            spawn(wP, alive.bike.x - 170, alive.bike.vx * 0.9); wP.canDrive = true; wP.tickT = 0;
            g.lava = null; g.waiter = -1; popup(alive, 'SURVIVED! PARTNER IS BACK', '#7dff9a'); popup(wP, 'BACK IN THE RACE', '#7dff9a');
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------- audio
let AC = null; const eng = [null, null]; let muted = false;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < 2; i++) {
      const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(), pan = AC.createStereoPanner ? AC.createStereoPanner() : null;
      o.type = 'sawtooth'; g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 420;
      o.connect(f); f.connect(g); if (pan) { pan.pan.value = i ? 0.35 : -0.35; g.connect(pan); pan.connect(AC.destination); } else g.connect(AC.destination);
      o.start(); eng[i] = { o, g };
    }
  } catch (e) { AC = null; }
}
function engineSound(P) {
  const e = eng[P.i]; if (!e || !AC) return;
  const on = !muted && scene === 'game' && !game.paused && P.bike && (P.status === 'ride' || P.status === 'finished' || P.status === 'complete');
  const f = on ? clamp(Math.abs(P.bike.spd) / P.def.speed, 0, 1.3) : 0;
  e.o.frequency.setTargetAtTime(48 + f * 95 + (P.bike && P.bike.thr > 0 ? 18 : 0), AC.currentTime, 0.05);
  e.g.gain.setTargetAtTime(on ? 0.035 + (P.bike.thr > 0 ? 0.02 : 0) : 0, AC.currentTime, 0.08);
}
function muteAll() { for (const e of eng) if (e && AC) e.g.gain.setTargetAtTime(0, AC.currentTime, 0.02); }

// ====================================================================
//  RENDERING
// ====================================================================
function txt(s, x, y, size, col, align, font) {
  ctx.font = (font || 'bold') + ' ' + size + 'px "Trebuchet MS",Arial,sans-serif';
  ctx.fillStyle = col || '#fff'; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function shadowTxt(s, x, y, size, col, align) {
  ctx.save(); ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineJoin = 'round';
  ctx.font = 'bold ' + size + 'px "Trebuchet MS",Arial,sans-serif'; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.strokeText(s, x, y); ctx.fillStyle = col || '#fff'; ctx.fillText(s, x, y); ctx.restore();
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function drawWheel(c, x, y, R, rot, fat, road) {
  c.save(); c.translate(x, y);
  if (!road) { c.save(); c.rotate(rot); c.setLineDash([3, 3.5]); c.lineWidth = 2.5; c.strokeStyle = '#15151a'; c.beginPath(); c.arc(0, 0, R + 0.3, 0, TAU); c.stroke(); c.restore(); }
  c.lineWidth = fat ? 7 : 5.5; c.strokeStyle = '#15151a'; c.beginPath(); c.arc(0, 0, R - 2.5, 0, TAU); c.stroke();
  c.lineWidth = 2; c.strokeStyle = '#c8ccd4'; c.beginPath(); c.arc(0, 0, R - 6.5, 0, TAU); c.stroke();
  c.rotate(rot); c.strokeStyle = '#8d929c'; c.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { c.rotate(TAU / 5); c.beginPath(); c.moveTo(0, 0); c.lineTo(R - 7, 0); c.stroke(); }
  c.fillStyle = '#444'; c.beginPath(); c.arc(0, 0, 2.8, 0, TAU); c.fill(); c.restore();
}
function poly(c, col, pts) { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); }
function line(c, col, wd, x0, y0, x1, y1) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function drawBike(c, def, o) {
  const R = def.R, wy = 8, rx = -29, fx = 29, road = def.road;
  let k = Math.cos(o.whip || 0); if (Math.abs(k) < 0.05) k = 0.05 * (k < 0 ? -1 : 1);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // rear section (tail-whip swings it around the steering axis)
  c.save(); c.translate(22, 0); c.scale(k, 1); c.translate(-22, 0);
  drawWheel(c, rx, wy, R, o.wr || 0, def.fat, road);
  line(c, '#2b2d33', 5, rx, wy, -6, 3);
  if (road) {
    poly(c, def.color, [-6, -16, -22, -20, -46, -27, -40, -15, -24, -9, -8, -6]);
    poly(c, '#17171b', [-8, -17, -28, -21, -26, -17, -8, -13]);
    line(c, '#cfd3da', 5.5, -12, 9, -40, 1);
  } else {
    line(c, '#9aa0aa', 3, -8, -10, -24, 4);                       // rear shock
    poly(c, def.color, [-6, -17, -45, -22, -43, -18, -26, -13, -22, -5, -6, -3]); // high rear fender + side plate
    poly(c, '#f4f4f4', [-22, -12, -10, -13, -9, -5, -20, -6]);     // number plate
    poly(c, '#17171b', [10, -22, -30, -20, -29, -16, 6, -15]);     // long flat seat
    line(c, '#b8bcc6', 3.5, -2, 4, -16, -4); line(c, '#777d88', 5, -16, -4, -36, -12); // high exhaust
  }
  c.restore();
  // front
  drawWheel(c, fx, wy, R, o.wf || 0, def.fat, road);
  poly(c, '#34363d', [-9, -4, 15, -9, 19, 8, -4, 11]);
  c.fillStyle = '#6b6f7a'; c.beginPath(); c.arc(5, 3, 4, 0, TAU); c.fill();
  if (road) {
    line(c, '#e8c860', 4.5, 23, -22, fx, wy);
    // full fairing, tank and windscreen
    poly(c, def.color, [-8, -15, 0, -25, 12, -27, 24, -31, 38, -20, 34, -9, 20, -4, 16, 11, -4, 11, -6, -6]);
    poly(c, 'rgba(160,220,255,.75)', [24, -31, 31, -39, 37, -22]);
    line(c, def.accent, 2, -2, -8, 33, -16); line(c, '#a87800', 2, 0, 6, 16, 5);
    poly(c, '#fff6b0', [34, -22, 39, -19, 35, -16]);
    c.strokeStyle = def.color; c.lineWidth = 4; c.beginPath(); c.arc(fx, wy, R + 2, Math.PI * 1.15, Math.PI * 1.75); c.stroke();
  } else {
    line(c, '#c9cdd6', 4.5, 22, -29, fx, wy);                       // long-travel fork
    line(c, def.accent, 5, 26, -10, 28.5, 3);                       // fork guard
    poly(c, def.color, [-6, -15, 8, -26, 20, -25, 27, -12, 14, -4, 6, -13]); // tank shroud
    line(c, def.accent, 2.5, 4, -18, 21, -15);
    poly(c, def.color, [22, -14, 33, -13, 46, -8, 44, -6, 30, -9, 22, -9]);  // high front fender
    poly(c, '#f4f4f4', [23, -30, 29, -28, 31, -17, 25, -17]);       // front number plate
  }
  // handlebars (spin around the steering axis)
  const bc = Math.cos(o.bar || 0), gx = 9 * bc, gy = 3 * bc;
  line(c, '#17171b', 3.4, 22 + gx, -34 - gy, 22 - gx, -34 + gy);
}
function limb(c, a, m, b, col, wd) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(m.x, m.y); c.lineTo(b.x, b.y); c.stroke(); }
function drawRiderJ(c, j, pc, alpha) {
  c.save(); c.globalAlpha = alpha === undefined ? 1 : alpha; c.lineCap = 'round'; c.lineJoin = 'round';
  limb(c, j.hip, j.kB, j.fB, '#1c2036', 6.5); limb(c, j.sh, j.eB, j.hB, '#8b2b2b', 5);
  c.strokeStyle = pc; c.lineWidth = 9; c.beginPath(); c.moveTo(j.hip.x, j.hip.y); c.lineTo(j.sh.x, j.sh.y); c.stroke();
  limb(c, j.hip, j.kA, j.fA, '#2a3052', 7); limb(c, j.sh, j.eA, j.hA, pc, 5.5);
  c.fillStyle = '#222'; c.beginPath(); c.arc(j.fA.x + 1, j.fA.y, 3.4, 0, TAU); c.fill(); c.beginPath(); c.arc(j.fB.x + 1, j.fB.y, 3.4, 0, TAU); c.fill();
  c.fillStyle = '#f1c9a0'; c.beginPath(); c.arc(j.hA.x, j.hA.y, 2.6, 0, TAU); c.fill();
  c.fillStyle = pc; c.beginPath(); c.arc(j.head.x, j.head.y, 7.8, 0, TAU); c.fill();
  c.fillStyle = '#1a1a22'; c.beginPath(); c.arc(j.head.x + 3, j.head.y + 1, 4.2, -0.9, 1.4); c.lineTo(j.head.x + 3, j.head.y + 1); c.fill();
  c.restore();
}
const PCOL = ['#e5392b', '#2a8cff'];

// ---- world drawing
function drawBackground(P, th, i) {
  const g = ctx.createLinearGradient(0, 0, 0, HALF); g.addColorStop(0, th.sky0); g.addColorStop(1, th.sky1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, HALF);
  if (th.night) { ctx.fillStyle = '#fff'; for (let s = 0; s < 40; s++) { const sx = (s * 337 + 13) % W, sy = (s * 97) % (HALF * 0.6); ctx.globalAlpha = 0.4 + (s % 3) * 0.2; ctx.fillRect(sx, sy, 2, 2); } ctx.globalAlpha = 1; ctx.fillStyle = '#f4f1d0'; ctx.beginPath(); ctx.arc(W * 0.8, 70, 26, 0, TAU); ctx.fill(); }
  else { ctx.fillStyle = 'rgba(255,255,255,.7)'; for (let c = 0; c < 6; c++) { const cx = ((c * 330 - P.cam.x * 0.05) % (W + 300) + W + 300) % (W + 300) - 150, cy = 40 + (c * 53) % 90; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, TAU); ctx.arc(cx + 26, cy + 4, 20, 0, TAU); ctx.arc(cx - 26, cy + 6, 18, 0, TAU); ctx.fill(); } }
  for (let l = 0; l < 3; l++) {
    ctx.fillStyle = th.m[l]; ctx.beginPath(); ctx.moveTo(0, HALF);
    const par = 0.06 + 0.1 * l, base = HALF * (0.5 + 0.1 * l) - P.cam.y * 0.03 * (l + 1);
    for (let x = 0; x <= W + 20; x += 20) { const wx = x + P.cam.x * par; ctx.lineTo(x, base - (Math.sin(wx * 0.004 + l * 3) * 38 + Math.sin(wx * 0.011 + l) * 16) * (1 + l * 0.35)); }
    ctx.lineTo(W, HALF); ctx.fill();
  }
}
function drawWorldLayer(P, th) {
  const w = P.world, cam = P.cam;
  const x0 = cam.x - OX / ZM - 60, x1 = cam.x + (W - OX) / ZM + 60, yT = cam.y - OY / ZM - 80, yB = cam.y + (HALF - OY) / ZM + 80;
  // pits
  ctx.fillStyle = '#06060b';
  for (const p of w.f.pits) if (p.x1 > x0 && p.x0 < x1) ctx.fillRect(p.x0, gY(w, p.x0 - 4) - 2, p.x1 - p.x0, 3000);
  // terrain
  const h = w.h, i0 = Math.max(0, Math.floor(x0 / STEP)), i1 = Math.min(h.length - 1, Math.ceil(x1 / STEP));
  ctx.beginPath(); ctx.moveTo(i0 * STEP, yB + 300);
  for (let i = i0; i <= i1; i++) ctx.lineTo(i * STEP, h[i]);
  ctx.lineTo(i1 * STEP, yB + 300); ctx.closePath(); ctx.fillStyle = th.dirt; ctx.fill();
  // dirt specks
  ctx.fillStyle = th.spec;
  for (let x = Math.floor(x0 / 70) * 70; x < x1; x += 70) { const s = Math.sin(x * 12.9898) * 43758.5453, f = s - Math.floor(s), gy = gY(w, x); ctx.beginPath(); ctx.ellipse(x + f * 40, gy + 30 + f * 90, 8 + f * 10, 4 + f * 5, 0, 0, TAU); ctx.fill(); }
  // grass
  ctx.beginPath(); for (let i = i0; i <= i1; i++) { if (i === i0) ctx.moveTo(i * STEP, h[i]); else ctx.lineTo(i * STEP, h[i]); }
  ctx.strokeStyle = th.top; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  // rocks
  for (const r of w.f.rocks) {
    if (r.x1 < x0 || r.x0 > x1) continue;
    ctx.beginPath(); ctx.moveTo(r.x0, r.base + 3);
    for (let x = r.x0; x <= r.x1; x += STEP) ctx.lineTo(x, gY(w, x) + 1);
    ctx.lineTo(r.x1, r.base + 3); ctx.closePath(); ctx.fillStyle = '#8b8d95'; ctx.fill();
    ctx.strokeStyle = '#5b5d66'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse((r.x0 + r.x1) / 2 - 3, (r.base + gY(w, (r.x0 + r.x1) / 2)) / 2, (r.x1 - r.x0) * 0.18, (r.base - gY(w, (r.x0 + r.x1) / 2)) * 0.2, 0, 0, TAU); ctx.fill();
  }
  // boosts
  for (const bo of w.f.boosts) {
    if (bo.x1 < x0 || bo.x0 > x1) continue;
    ctx.fillStyle = '#ffd400'; ctx.fillRect(bo.x0, gY(w, bo.x0) - 6, bo.x1 - bo.x0, 5);
    ctx.fillStyle = '#ff7a00';
    for (let x = bo.x0 + 10; x < bo.x1 - 20; x += 36) { const y = gY(w, x) - 3; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 18, y - 6); ctx.lineTo(x, y); ctx.lineTo(x + 6, y - 6); ctx.closePath(); ctx.fill(); }
  }
  // launch lips
  ctx.fillStyle = '#ffd400';
  for (const j of w.f.kicks) {
    if (j.x < x0 || j.x - 150 > x1) continue;
    for (let x = j.x - 110; x < j.x - 10; x += 32) { const y = gY(w, x) - 5; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 18, y - 11); ctx.lineTo(x, y); ctx.lineTo(x + 6, y - 7); ctx.closePath(); ctx.fill(); }
  }
  // checkpoints + finish
  for (const c of w.f.checks) {
    if (c.x < x0 || c.x > x1) continue; const gy = gY(w, c.x), on = P.cpX >= c.x;
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(c.x, gy); ctx.lineTo(c.x, gy - 90); ctx.stroke();
    ctx.fillStyle = on ? '#35d36a' : '#e5a52b'; ctx.beginPath(); ctx.moveTo(c.x, gy - 90); ctx.lineTo(c.x + 38, gy - 78); ctx.lineTo(c.x, gy - 64); ctx.fill();
  }
  if (w.finishX < 1e8 && w.finishX > x0 - 100 && w.finishX < x1 + 100) {
    const fx = w.finishX, gy = gY(w, fx);
    ctx.fillStyle = '#ddd'; ctx.fillRect(fx - 3, gy - 170, 6, 170); ctx.fillRect(fx + 117, gy - 170, 6, 170);
    for (let a = 0; a < 12; a++) for (let b2 = 0; b2 < 3; b2++) { ctx.fillStyle = (a + b2) % 2 ? '#111' : '#fff'; ctx.fillRect(fx + a * 10, gy - 170 + b2 * 10, 10, 10); }
    shadowTxt('FINISH', fx + 60, gy - 195, 22, '#fff', 'center');
  }
  // signs for pits
  // other player (ghost)
  const O = game.players[1 - P.i];
  if (O.world === P.world && O.bike) drawPlayerWorld(O, 0.55);
  drawPlayerWorld(P, 1);
  // water
  for (const wa of w.f.water) {
    if (wa.x1 < x0 || wa.x0 > x1) continue;
    ctx.beginPath(); ctx.moveTo(wa.x0, wa.y);
    for (let x = wa.x0; x <= wa.x1; x += STEP) ctx.lineTo(x, Math.max(wa.y, gY(w, x)));
    ctx.lineTo(wa.x1, wa.y); ctx.closePath(); ctx.fillStyle = 'rgba(40,130,230,.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(190,230,255,.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(wa.x0, wa.y);
    const tm = performance.now() / 400; for (let x = wa.x0; x <= wa.x1; x += 12) ctx.lineTo(x, wa.y + Math.sin(x * 0.05 + tm) * 2); ctx.stroke();
  }
  // particles
  for (const p of w.parts) { const a = 1 - p.t / p.life; ctx.globalAlpha = a * 0.8; ctx.fillStyle = p.kind === 2 ? '#bfe3ff' : '#c8b08a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 2 ? 3 : 4 * (1 + p.t), 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  // lava
  if (game.lava && game.mode === 'endless') {
    const lx = game.lava.x, tm = performance.now() / 200;
    const g = ctx.createLinearGradient(lx - 400, 0, lx, 0); g.addColorStop(0, '#6b0a00'); g.addColorStop(0.7, '#ff4a00'); g.addColorStop(1, '#ffb300');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx - 2500, yT);
    for (let y = yT; y <= yB; y += 24) ctx.lineTo(lx + Math.sin(y * 0.06 + tm) * 14, y);
    ctx.lineTo(lx - 2500, yB); ctx.closePath(); ctx.fill();
  }
}
function drawPlayerWorld(P, alpha) {
  const b = P.bike; if (!b) return;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(b.x, b.y); ctx.rotate(b.th);
  // shadow-free bike
  drawBike(ctx, b.def, b);
  if (b.riderOn) drawRiderJ(ctx, riderJoints(P), PCOL[P.i], 1);
  ctx.restore();
  if (P.ragdoll) { ctx.save(); ctx.globalAlpha = alpha; drawRiderJ(ctx, P.ragdoll, PCOL[P.i], 1); ctx.restore(); }
  if (alpha < 1) { ctx.globalAlpha = 1; shadowTxt('P' + (P.i + 1), b.x, b.y - 90, 16, PCOL[P.i], 'center'); }
}

function drawView(P) {
  const i = P.i, w = P.world, th = THEMES[w.theme];
  ctx.save(); ctx.beginPath(); ctx.rect(0, i * HALF, W, HALF); ctx.clip(); ctx.translate(0, i * HALF);
  drawBackground(P, th, i);
  ctx.save(); ctx.translate(OX, OY); ctx.scale(ZM, ZM); ctx.translate(-P.cam.x, -P.cam.y);
  drawWorldLayer(P, th);
  ctx.restore();
  drawHUD(P);
  ctx.restore();
}
function drawHUD(P) {
  const g = game, b = P.bike, pc = PCOL[P.i];
  // speed
  ctx.fillStyle = 'rgba(0,0,0,.45)'; rrect(ctx, 10, 8, 150, 52, 10); ctx.fill();
  shadowTxt('P' + (P.i + 1), 22, 24, 18, pc);
  shadowTxt(Math.round(Math.abs(b.spd) * 0.18) + ' km/h', 62, 24, 18, '#fff');
  txt(P.def.name, 20, 46, 13, '#cfd3e6', 'left', 'normal');
  // coins
  shadowTxt('Coins ' + P.prof.coins + (P.coinsRun ? '  (+' + P.coinsRun + ')' : ''), W - 14, 22, 18, '#ffd23a', 'right');
  // mode info
  let info = '', info2 = '';
  if (g.mode === 'race') {
    const o = g.players[1 - P.i], ahead = P.bike.x >= o.bike.x;
    info = (P.finishT !== null ? 'FINISHED ' + P.finishT.toFixed(1) + 's' : 'TIME ' + g.t.toFixed(1) + 's');
    info2 = 'Position ' + (ahead ? '1st' : '2nd') + '   ' + Math.max(0, Math.round((P.world.finishX - b.x) / 40)) + ' m to go';
  } else if (g.mode === 'obby') {
    info = 'LEVEL ' + P.lvl + ' / ' + OBBY_LEVELS + '  -  ' + OBBY_SPECS[P.lvl - 1][0]; info2 = 'Time ' + P.t.toFixed(1) + 's   ' + Math.max(0, Math.round((P.world.finishX - b.x) / 40)) + ' m to go';
  } else if (g.mode === 'tag') {
    const T = g.tag, run = P.i === T.runner;
    info = (run ? 'YOU ARE THE RUNNER' : 'YOU ARE THE TAGGER') + '  (round ' + T.round + '/2)';
    info2 = 'Run time ' + T.rt.toFixed(1) + 's' + (T.times[P.i] !== null ? '   your run: ' + T.times[P.i].toFixed(1) + 's' : '');
  } else if (g.mode === 'endless') {
    info = 'DISTANCE ' + Math.round(P.bike.x / 40) + ' m';
    if (g.lava) info2 = g.waiter === P.i ? 'Waiting... respawn in ' + Math.max(0, g.surv).toFixed(1) + 's' : 'SURVIVE ' + Math.max(0, g.surv).toFixed(1) + 's  - KEEP MOVING!';
    else info2 = P.status === 'ride' && P.bike.spd < 100 ? 'Move to earn coins' : '';
  }
  shadowTxt(info, W / 2, 22, 20, '#fff', 'center');
  if (info2) shadowTxt(info2, W / 2, 46, 16, g.lava ? '#ffb300' : '#e8ecff', 'center');
  // popups
  let py = 100; for (const p of P.popups) { ctx.globalAlpha = clamp(2 - p.t, 0, 1); shadowTxt(p.text, W / 2, py - p.t * 10, 26, p.col, 'center'); py += 30; }
  ctx.globalAlpha = 1;
  // status overlays
  if (P.status === 'crashed' && g.phase !== 'over' && g.mode !== 'tag') shadowTxt('Respawning at checkpoint...', W / 2, HALF * 0.5, 22, '#fff', 'center');
  if (P.status === 'dead' && g.phase !== 'over') shadowTxt(g.lava ? 'WAITING - ' + Math.max(0, g.surv).toFixed(0) + 's until you respawn' : 'DEAD', W / 2, HALF * 0.45, 28, '#ff6a5a', 'center');
  if (P.status === 'complete' && P.over) {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; rrect(ctx, W / 2 - 250, HALF * 0.14, 500, HALF * 0.74, 14); ctx.fill();
    shadowTxt('LEVEL ' + P.lvl + ' COMPLETE!', W / 2, HALF * 0.27, 30, '#7dff9a', 'center');
    shadowTxt('Time ' + P.finishT.toFixed(1) + 's', W / 2, HALF * 0.38, 18, '#fff', 'center');
    shadowTxt('+' + P.over.base + ' coins   +' + P.over.bonus + ' bonus' + (P.over.first ? '' : '  (replay: 30%)'), W / 2, HALF * 0.49, 20, '#ffd23a', 'center');
    if (P.lvl === OBBY_LEVELS && P.over.first) shadowTxt('ALL 20 DONE - KEY UNLOCKED!', W / 2, HALF * 0.6, 20, '#ffd23a', 'center');
    shadowTxt((P.lvl < OBBY_LEVELS ? KM[P.i].z.replace('Key', '').replace('Period', '.') + ' = next level   ' : '') + KM[P.i].x.replace('Key', '').replace('Slash', '/') + ' = retry   Esc = menu', W / 2, HALF * 0.77, 16, '#fff', 'center');
  }
  if (P.status === 'finished' && g.mode === 'race' && g.phase !== 'over') shadowTxt('FINISHED! ' + P.finishT.toFixed(1) + 's', W / 2, HALF * 0.4, 30, '#7dff9a', 'center');
  // countdown
  if (g.phase === 'count') { const n = Math.ceil(g.cd - 0.2); shadowTxt(n > 0 ? String(n) : 'GO!', W / 2, HALF * 0.38, 70, n > 0 ? '#fff' : '#7dff9a', 'center'); }
  if (g.mode === 'tag' && g.tag.phase === 'break') shadowTxt(g.tag.msg, W / 2, HALF * 0.4, 28, '#ffd23a', 'center');
  if (g.phase === 'count' && g.t === 0) { const k = KM[P.i]; txt(P.i ? 'Arrows: drive/lean   . / : tricks' : 'W/S drive   A/D lean   Z/X tricks', W / 2, HALF - 16, 15, 'rgba(255,255,255,.85)', 'center', 'normal'); }
}
function drawGame() {
  const g = game;
  for (const P of g.players) drawView(P);
  ctx.fillStyle = '#000'; ctx.fillRect(0, HALF - 2, W, 4);
  if (g.paused) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, W, H); shadowTxt('PAUSED', W / 2, H / 2 - 20, 60, '#fff', 'center'); shadowTxt('P = resume   Esc = menu', W / 2, H / 2 + 30, 22, '#ddd', 'center'); }
  if (g.phase === 'over' && g.over) {
    ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(0, 0, W, H);
    shadowTxt(g.over.title, W / 2, H / 2 - 110, 54, '#ffd23a', 'center');
    g.over.lines.forEach((l, i) => shadowTxt(l, W / 2, H / 2 - 30 + i * 44, 30, PCOL[i], 'center'));
    shadowTxt('Enter = play again     Esc = menu', W / 2, H / 2 + 120, 24, '#fff', 'center');
  }
}

// ---- menus
function menuBG(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#10122a'); g.addColorStop(1, '#3a1d52'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1b1431'; ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * 0.78 - Math.sin(x * 0.006 + t * 0.2) * 40 - Math.sin(x * 0.015) * 14); ctx.lineTo(W, H); ctx.fill();
}
let tm = 0;
function drawMenu() {
  menuBG(tm);
  shadowTxt('MOTO DUEL', W / 2, 90, 76, '#ffd23a', 'center');
  txt('2-player split-screen motorbike madness', W / 2, 142, 22, '#c8cdf0', 'center', 'normal');
  menuItems.forEach((m, i) => {
    const y = 215 + i * 78, on = i === sel;
    ctx.fillStyle = on ? 'rgba(255,210,58,.22)' : 'rgba(255,255,255,.07)'; rrect(ctx, W / 2 - 330, y - 32, 660, 64, 14); ctx.fill();
    if (on) { ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 3; ctx.stroke(); }
    shadowTxt(m[0], W / 2 - 310, y - 8, 28, on ? '#ffd23a' : '#fff');
    txt(m[1], W / 2 - 310, y + 18, 15, '#c8cdf0', 'left', 'normal');
  });
  txt('W/S or Up/Down to choose,  Enter / Z to select', W / 2, 626, 18, '#fff', 'center', 'normal');
  txt('P1 (top): W S A D + Z X        P2 (bottom): Arrow keys + . /        R / Enter = respawn at checkpoint        M = mute', W / 2, 656, 15, '#aab', 'center', 'normal');
  shadowTxt('P1 coins: ' + save.p[0].coins + '   Obby: ' + save.p[0].obby + '/20', 40, 692, 20, PCOL[0]);
  shadowTxt('P2 coins: ' + save.p[1].coins + '   Obby: ' + save.p[1].obby + '/20', W - 40, 692, 20, PCOL[1], 'right');
}
let garSel = [0, 0], garMsg = ['', ''];
function drawStat(x, y, label, v, max, col) {
  txt(label, x, y, 14, '#c8cdf0', 'left', 'normal'); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x + 80, y - 6, 170, 12);
  ctx.fillStyle = col; ctx.fillRect(x + 80, y - 6, 170 * clamp(v / max, 0, 1), 12);
}
function drawGarage() {
  menuBG(tm);
  shadowTxt('GARAGE', W / 2, 50, 44, '#ffd23a', 'center');
  for (let i = 0; i < 2; i++) {
    const x0 = i ? W / 2 + 20 : 40, pw = W / 2 - 60, pr = save.p[i], bi = garSel[i], def = BIKES[bi];
    ctx.fillStyle = 'rgba(255,255,255,.08)'; rrect(ctx, x0, 90, pw, 560, 16); ctx.fill();
    shadowTxt('PLAYER ' + (i + 1), x0 + 20, 120, 28, PCOL[i]);
    shadowTxt('Coins ' + pr.coins, x0 + pw - 20, 120, 24, '#ffd23a', 'right');
    ctx.save(); ctx.translate(x0 + pw / 2, 270); ctx.scale(2.6, 2.6); drawBike(ctx, def, { wr: tm * 6, wf: tm * 6 }); ctx.restore();
    shadowTxt((bi + 1) + '/10  ' + def.name, x0 + pw / 2, 390, 30, '#fff', 'center');
    drawStat(x0 + 70, 430, 'Speed', def.speed - 480, 340, '#ff6a4a');
    drawStat(x0 + 70, 458, 'Accel', def.acc - 800, 800, '#ffc83a');
    drawStat(x0 + 70, 486, 'Handling', def.lean - 24000, 18000, '#4ad0ff');
    drawStat(x0 + 70, 514, 'Wheels', def.R - 13, 6, '#9be06a');
    const owned = pr.owned.includes(bi), equipped = pr.sel === bi;
    let st, col;
    if (equipped) { st = 'EQUIPPED'; col = '#7dff9a'; }
    else if (owned) { st = 'OWNED - press ' + (i ? '.' : 'Z') + ' to equip'; col = '#bfe3ff'; }
    else if (def.key && pr.obby < OBBY_LEVELS) { st = 'LOCKED - needs the Obby key (' + pr.obby + '/20 levels)'; col = '#ff8a7a'; }
    else { st = 'Price ' + def.price + ' coins - press ' + (i ? '.' : 'Z') + ' to buy' + (def.key ? '  (KEY UNLOCKED)' : ''); col = pr.coins >= def.price ? '#ffd23a' : '#ff8a7a'; }
    shadowTxt(st, x0 + pw / 2, 565, 20, col, 'center');
    if (garMsg[i]) shadowTxt(garMsg[i], x0 + pw / 2, 600, 18, '#fff', 'center');
    txt(i ? 'Left/Right browse' : 'A/D browse', x0 + pw / 2, 630, 15, '#aab', 'center', 'normal');
  }
  txt('Esc = back', W / 2, 690, 16, '#aab', 'center', 'normal');
}
function drawObbySel() {
  menuBG(tm);
  shadowTxt('OBBY', W / 2, 60, 52, '#ffd23a', 'center');
  txt('Each player picks their own level. Beat a level to unlock the next one.', W / 2, 108, 18, '#c8cdf0', 'center', 'normal');
  for (let i = 0; i < 2; i++) {
    const x0 = i ? W / 2 + 20 : 40, pw = W / 2 - 60, pr = save.p[i], max = Math.min(OBBY_LEVELS, pr.obby + 1), l = obbySel[i];
    ctx.fillStyle = 'rgba(255,255,255,.08)'; rrect(ctx, x0, 150, pw, 440, 16); ctx.fill();
    shadowTxt('PLAYER ' + (i + 1), x0 + pw / 2, 190, 28, PCOL[i], 'center');
    shadowTxt('LEVEL ' + l, x0 + pw / 2, 280, 70, '#fff', 'center');
    shadowTxt(OBBY_SPECS[l - 1][0], x0 + pw / 2, 232, 24, '#bfe3ff', 'center');
    shadowTxt('< ' + (i ? 'Left/Right' : 'A/D') + ' >', x0 + pw / 2, 345, 20, '#aab', 'center');
    const done = l <= pr.obby;
    shadowTxt(done ? 'Completed' : 'New!', x0 + pw / 2, 390, 24, done ? '#7dff9a' : '#ffd23a', 'center');
    txt('Reward: ' + obbyBase(l) + ' + ' + obbyBonus(l) + ' bonus coins' + (done ? ' (30% on replay)' : ''), x0 + pw / 2, 430, 18, '#ffd23a', 'center', 'normal');
    txt('Unlocked: ' + max + ' / ' + OBBY_LEVELS, x0 + pw / 2, 470, 18, '#c8cdf0', 'center', 'normal');
    if (pr.obby >= OBBY_LEVELS) shadowTxt('KEY OWNED', x0 + pw / 2, 520, 24, '#ffd23a', 'center');
    else txt('Finish all 20 to get the key for the best bike', x0 + pw / 2, 520, 16, '#aab', 'center', 'normal');
  }
  shadowTxt('Enter = start      Esc = back', W / 2, 650, 26, '#fff', 'center');
}

function updateMenus() {
  if (scene === 'menu') {
    if (anyPressed(...NAV.up)) sel = (sel + menuItems.length - 1) % menuItems.length;
    if (anyPressed(...NAV.dn)) sel = (sel + 1) % menuItems.length;
    if (anyPressed(...NAV.ok)) {
      if (sel === 0) startGame('race');
      else if (sel === 1) { scene = 'obby'; obbySel = [Math.min(OBBY_LEVELS, save.p[0].obby + 1), Math.min(OBBY_LEVELS, save.p[1].obby + 1)]; }
      else if (sel === 2) startGame('tag');
      else if (sel === 3) startGame('endless');
      else { scene = 'garage'; garSel = [save.p[0].sel, save.p[1].sel]; garMsg = ['', '']; }
    }
  } else if (scene === 'garage') {
    for (let i = 0; i < 2; i++) {
      const k = keysOf(i), pr = save.p[i];
      if (pressed.has(KM[i].l)) { garSel[i] = (garSel[i] + 9) % 10; garMsg[i] = ''; }
      if (pressed.has(KM[i].r)) { garSel[i] = (garSel[i] + 1) % 10; garMsg[i] = ''; }
      if (k.zp) {
        const bi = garSel[i], def = BIKES[bi];
        if (pr.owned.includes(bi)) { pr.sel = bi; garMsg[i] = 'Equipped ' + def.name; }
        else if (def.key && pr.obby < OBBY_LEVELS) garMsg[i] = 'Beat all 20 Obby levels first!';
        else if (pr.coins < def.price) garMsg[i] = 'Not enough coins (need ' + (def.price - pr.coins) + ' more)';
        else { pr.coins -= def.price; pr.owned.push(bi); pr.sel = bi; garMsg[i] = 'Bought ' + def.name + '!'; }
        doSave();
      }
    }
    if (anyPressed(...NAV.back)) scene = 'menu';
  } else if (scene === 'obby') {
    for (let i = 0; i < 2; i++) {
      const max = Math.min(OBBY_LEVELS, save.p[i].obby + 1);
      if (pressed.has(KM[i].l)) obbySel[i] = obbySel[i] > 1 ? obbySel[i] - 1 : max;
      if (pressed.has(KM[i].r)) obbySel[i] = obbySel[i] < max ? obbySel[i] + 1 : 1;
    }
    if (anyPressed('Enter', 'Space')) startGame('obby', { lv: obbySel.slice() });
    if (anyPressed(...NAV.back)) scene = 'menu';
  } else if (scene === 'game') {
    if (anyPressed('Escape')) { scene = 'menu'; game = null; muteAll(); return; }
    if (anyPressed('KeyP') && game.phase !== 'over') game.paused = !game.paused;
    if (game.phase === 'over' && anyPressed('Enter')) { const m = game.mode; if (m === 'obby') startGame('obby', { lv: [game.players[0].lvl, game.players[1].lvl] }); else startGame(m); }
  }
  if (anyPressed('KeyM')) { muted = !muted; if (muted) muteAll(); }
}

// ---------------------------------------------------------------- main loop
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; tm += dt; acc += dt;
  for (const c of pressed) gpressed.add(c);
  updateMenus();
  if (scene === 'game' && game) { while (acc >= 1 / 60) { stepGame(1 / 60); gpressed.clear(); acc -= 1 / 60; } } else { acc = 0; gpressed.clear(); }
  pressed.clear();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (scene === 'menu') drawMenu(); else if (scene === 'garage') drawGarage(); else if (scene === 'obby') drawObbySel();
  else if (scene === 'game' && game) drawGame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug / test hooks
window.__moto = { drawBike, drawRiderJ, riderJoints, poseTarget, trickPose, ctx, crash, startGame, stepGame, get game() { return game; }, down, pressed, BIKES, save, buildObby, buildRace, query, gY, set scene(s) { scene = s; }, get scene() { return scene; }, KM, OBBY_TOTAL };
})();
