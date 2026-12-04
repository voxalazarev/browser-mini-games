'use strict';
// FORTINITE - 2 player side-view build-and-shoot duel.
const cv = document.getElementById('c'), g = cv.getContext('2d');
const W = 1280, H = 720, T = 128, COLS = 10, ROWS = 5, TH = 24, PW = 26, PH = 52;
const GRAV = 2400, JV = 810, SPEED = 250, MAXV = 1100, PIECE_HP = 80, WIN = 3, CONE = 0.38;

const CTL = [
  { name: 'PLAYER 1', col: '#3aa0ff', dk: '#1d5fa8', l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', wall: 'KeyZ', floor: 'KeyX', stair: 'KeyC', smg: 'Digit1', sg: 'Digit2', pick: 'KeyF', edit: 'KeyE',
    lab: { smg: '1', sg: '2', pick: 'F', wall: 'Z', floor: 'X', stair: 'C', edit: 'E' }, gun: 'SMG' },
  { name: 'PLAYER 2', col: '#ff5a4a', dk: '#a8261b', l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', wall: 'Comma', floor: 'Period', stair: 'Slash', smg: 'Semicolon', sg: 'Quote', pick: 'KeyP', edit: 'KeyL',
    lab: { smg: ';', sg: "'", pick: 'P', wall: ',', floor: '.', stair: '/', edit: 'L' }, gun: 'SCAR' },
];
const GAMEKEYS = new Set();
CTL.forEach(c => ['l', 'r', 'u', 'd', 'wall', 'floor', 'stair', 'smg', 'sg', 'pick', 'edit'].forEach(k => GAMEKEYS.add(c[k])));
GAMEKEYS.add('Enter'); GAMEKEYS.add('Space');

const keys = new Set(), edges = new Set();
addEventListener('keydown', e => {
  if (GAMEKEYS.has(e.code)) e.preventDefault();
  if (!e.repeat) edges.add(e.code);
  keys.add(e.code);
  if (AC && AC.state === 'suspended') AC.resume();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
function fit() { const s = Math.min(innerWidth / W, innerHeight / H); cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; }
addEventListener('resize', fit); fit();

// ---------------------------------------------------------------- audio
let AC = null;
function snd(k) {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    const t = AC.currentTime;
    const tone = (f0, f1, d, type, v) => {
      const o = AC.createOscillator(), gn = AC.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
      gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(gn).connect(AC.destination); o.start(t); o.stop(t + d);
    };
    const noise = (d, v, f) => {
      const n = Math.floor(AC.sampleRate * d), b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0);
      for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = AC.createBufferSource(); s.buffer = b;
      const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = f;
      const gn = AC.createGain(); gn.gain.value = v;
      s.connect(fl).connect(gn).connect(AC.destination); s.start(t);
    };
    switch (k) {
      case 'build': tone(180, 320, .08, 'square', .06); break;
      case 'smg': noise(.05, .12, 5000); tone(300, 120, .05, 'square', .04); break;
      case 'sg': noise(.28, .4, 1800); tone(120, 40, .25, 'sawtooth', .15); break;
      case 'hit': tone(500, 200, .08, 'triangle', .12); break;
      case 'break': noise(.18, .25, 2500); break;
      case 'swing': noise(.07, .08, 1500); break;
      case 'pick': tone(900, 500, .05, 'square', .05); break;
      case 'edit': tone(500, 800, .09, 'sine', .1); break;
      case 'no': tone(160, 120, .07, 'square', .04); break;
      case 'jump': tone(220, 440, .09, 'sine', .05); break;
      case 'ko': tone(400, 60, .6, 'sawtooth', .18); noise(.4, .2, 900); break;
    }
  } catch (e) { }
}

// ---------------------------------------------------------------- terrain
const terr = [];
for (let r = 0; r < 7; r++) terr.push(new Array(COLS).fill(0));
function fill(c0, c1, r0, r1) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) terr[r][c] = 1; }
fill(0, 3, 5, 6); fill(6, 9, 5, 6);              // two grounds, void in the middle
fill(0, 0, 4, 4); fill(9, 9, 4, 4);                // edge walls
fill(4, 5, 2, 2);                                  // floating island
fill(1, 1, 3, 3); fill(8, 8, 3, 3);                // side islands
function solidCell(c, r) {
  if (c < 0 || c >= COLS || r < 0) return true;
  if (r >= terr.length) return false;
  return terr[r][c] === 1;
}

// ---------------------------------------------------------------- state
let P = [], pieces = [], pmap = new Map(), bullets = [], parts = [], tracers = [], texts = [];
let time = 0;
const S = { mode: 'title', round: 1, score: [0, 0], timer: 0, msg: '', sub: '', shake: 0 };

function mkPlayer(i) {
  return { i, ctl: CTL[i], x: i ? 950 : 330, y: 640, vx: 0, vy: 0, tvx: 0, face: i ? -1 : 1, ax: i ? -1 : 1, ay: 0, hp: 100, alive: true,
    grounded: true, on: null, coy: 0, jb: 0, bcd: 0, smg: 0, burst: 0, bt: 0, sg: 0, pk: 0, swing: 0, hold: '', holdT: 0, flash: 0, mf: 0, anim: 0, bfail: 0 };
}
function newRound() {
  P = [mkPlayer(0), mkPlayer(1)];
  S.lock = 3;
  pieces = []; pmap = new Map(); bullets = []; parts = []; tracers = []; texts = [];
}
function prect(p) { return { x: p.x - PW / 2, y: p.y - PH, w: PW, h: PH }; }
function ov(a, b, tol) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > tol && oy > tol;
}

// ---------------------------------------------------------------- pieces
function mkPiece(t, a, b, dir, owner) {
  const pc = { t, a, b, dir: dir || 0, owner, hp: PIECE_HP, max: PIECE_HP, edited: false, rs: [], key: t + a + ',' + b, born: time, hit: 0 };
  if (t === 'w') pc.rs.push({ x: a * T - TH / 2, y: b * T, w: TH, h: T });
  else if (t === 'f') pc.rs.push({ x: a * T, y: b * T, w: T, h: TH });
  else {
    const x0 = a * T;
    for (let i = 0; i < T / 8; i++) {
      const xa = x0 + i * 8;
      const top = stairY(pc, dir > 0 ? xa + 8 : xa);
      pc.rs.push({ x: xa, y: top, w: 8, h: Math.min(TH, (b + 1) * T - top) });
    }
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const r of pc.rs) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  pc.bb = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  return pc;
}
function stairY(pc, x) {
  const x0 = pc.a * T;
  const u = Math.max(0, Math.min(T, pc.dir > 0 ? x - x0 : x0 + T - x));
  return (pc.b + 1) * T - u;
}
function canPlace(pc) {
  if (pmap.has(pc.key)) return false;
  if (pc.t === 'w' && (pc.a < 1 || pc.a > COLS - 1 || pc.b < 0 || pc.b > ROWS - 1)) return false;
  if (pc.t === 'f' && (pc.a < 0 || pc.a >= COLS || pc.b < 0 || pc.b > ROWS)) return false;
  if (pc.t === 's' && (pc.a < 0 || pc.a >= COLS || pc.b < 0 || pc.b > ROWS - 1)) return false;
  if (pc.t === 'w' && solidCell(pc.a, pc.b) && solidCell(pc.a - 1, pc.b)) return false;
  if (pc.t === 'f' && solidCell(pc.a, pc.b)) return false;
  if (pc.t === 's' && solidCell(pc.a, pc.b)) return false;
  for (const o of pieces) {
    if (!ov(o.bb, pc.bb, 0)) continue;
    if (o.t !== pc.t && (o.t === 'w' || pc.t === 'w')) continue; // walls sit beside floors and stairs
    if (o.t === 's' && pc.t === 'f' && pc.b === o.b) continue;     // a floor can cap the top of a stair
    if (o.t === 'f' && pc.t === 's' && o.b === pc.b) continue;
    for (const ra of o.rs) for (const rb of pc.rs) if (ov(ra, rb, 2)) return false;
  }
  if (pc.t !== 's') for (const p of P) { if (!p.alive) continue; if (ov(prect(p), pc.bb, 0.5)) return false; }
  if (!touchesTerrain(pc) && !pieces.some(o => touches(o, pc))) return false; // nothing to hold it up
  return true;
}
// A build only stands while it is connected (through touching builds) to the ground, a map wall or the roof.
function touchesTerrain(pc) {
  for (const r of pc.rs) {
    const c0 = Math.floor((r.x - 2) / T), c1 = Math.floor((r.x + r.w + 2) / T), r0 = Math.floor((r.y - 2) / T), r1 = Math.floor((r.y + r.h + 2) / T);
    for (let rr = r0; rr <= r1; rr++) for (let c = c0; c <= c1; c++) if (solidCell(c, rr)) return true;
  }
  return false;
}
function touches(a, b) {
  if (!ov(a.bb, b.bb, -2)) return false;
  for (const ra of a.rs) for (const rb of b.rs) if (ov(ra, rb, -2)) return true;
  return false;
}
function collapse() {
  const ok = new Set(), q = [];
  for (const pc of pieces) if (touchesTerrain(pc)) { ok.add(pc); q.push(pc); }
  while (q.length) { const a = q.pop(); for (const b of pieces) if (!ok.has(b) && touches(a, b)) { ok.add(b); q.push(b); } }
  const fall = pieces.filter(pc => !ok.has(pc));
  for (const pc of fall) breakPiece(pc, true);
}
function addPiece(pc) { pieces.push(pc); pmap.set(pc.key, pc); }
function removePiece(pc) { const i = pieces.indexOf(pc); if (i >= 0) pieces.splice(i, 1); pmap.delete(pc.key); }
function pieceAt(x, y) {
  for (const pc of pieces) {
    const b = pc.bb; if (x < b.x - 1 || x > b.x + b.w + 1 || y < b.y - 1 || y > b.y + b.h + 1) continue;
    for (const r of pc.rs) if (x >= r.x - 1 && x <= r.x + r.w + 1 && y >= r.y - 1 && y <= r.y + r.h + 1) return pc;
  }
  return null;
}
function breakPiece(pc, noCascade) {
  const b = pc.bb;
  for (let i = 0; i < 14; i++) parts.push({ x: b.x + Math.random() * b.w, y: b.y + Math.random() * b.h, vx: (Math.random() - .5) * 320, vy: -Math.random() * 280, life: .6 + Math.random() * .4, max: 1, c: Math.random() < .5 ? TEAM[pc.owner].a : TEAM[pc.owner].b, s: 3 + Math.random() * 4, g: 900 });
  removePiece(pc); snd('break');
  if (!noCascade) collapse();
}
function hurtPiece(pc, d) {
  pc.hp -= d; pc.hit = .12; snd('pick');
  const b = pc.bb;
  for (let i = 0; i < 3; i++) parts.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vx: (Math.random() - .5) * 200, vy: -Math.random() * 160, life: .35, max: .35, c: '#e0b070', s: 2.5, g: 700 });
  if (pc.hp <= 0) breakPiece(pc);
}

function solidsNear(r, p) {
  const out = [];
  const c0 = Math.floor(r.x / T), c1 = Math.floor((r.x + r.w - 0.001) / T), r0 = Math.floor(r.y / T), r1 = Math.floor((r.y + r.h - 0.001) / T);
  for (let rr = r0; rr <= r1; rr++) for (let c = c0; c <= c1; c++) if (solidCell(c, rr)) out.push({ x: c * T, y: rr * T, w: T, h: T });
  for (const pc of pieces) {
    if (pc.edited || !ov(pc.bb, r, 0)) continue;
    if (pc.t !== 's') { out.push(pc.rs[0]); continue; }
    // stairs are solid too, except the low part you can walk up onto (the ramp snap handles standing on it)
    for (const sl of pc.rs) if (ov(sl, r, 0) && !(p && sl.y >= p.y - 24)) out.push(sl);
  }
  return out;
}

// ---------------------------------------------------------------- physics
function moveX(p, dx) {
  const pl = p.x - PW / 2, pr = p.x + PW / 2;
  p.x += dx;
  for (const s of solidsNear(prect(p), p)) {
    if (!ov(prect(p), s, 0.01)) continue;
    if (dx > 0 && pr <= s.x + 0.5) { p.x = s.x - PW / 2; p.vx = 0; }
    else if (dx < 0 && pl >= s.x + s.w - 0.5) { p.x = s.x + s.w + PW / 2; p.vx = 0; }
  }
}
function moveY(p, dy) {
  const pf = p.y, pt = p.y - PH;
  p.y += dy;
  for (const s of solidsNear(prect(p), p)) {
    if (!ov(prect(p), s, 0.01)) continue;
    if (dy > 0 && pf <= s.y + 0.5) { p.y = s.y; p.vy = 0; p.grounded = true; }
    else if (dy < 0 && pt >= s.y + s.h - 0.5) { p.y = s.y + s.h + PH; if (p.vy < 0) p.vy = 0; }
  }
}
function stairSnap(p, dt, was) {
  let best = null, by = 1e9;
  if (p.vy < 0) return;
  for (const pc of pieces) {
    if (pc.t !== 's' || pc.edited) continue;
    const x0 = pc.a * T; if (p.x < x0 || p.x >= x0 + T) continue;
    const s = stairY(pc, p.x), pen = p.y - s;
    if (pen >= -(was ? 10 : 0) - 0.01 && pen <= 14 + p.vy * dt && s < by) { by = s; best = pc; }
  }
  if (best) { p.y = by; p.vy = 0; p.grounded = true; p.on = best; }
}
function depen(p) {
  for (let k = 0; k < 3; k++) {
    let moved = false;
    for (const s of solidsNear(prect(p), p)) {
      const r = prect(p); if (!ov(r, s, 0.5)) continue;
      const l = r.x + r.w - s.x, rr = s.x + s.w - r.x, u = r.y + r.h - s.y, d = s.y + s.h - r.y;
      const m = Math.min(l, rr, u, d);
      if (m === u) { p.y = s.y; if (p.vy > 0) p.vy = 0; p.grounded = true; }
      else if (m === d) p.y = s.y + s.h + PH;
      else if (m === l) p.x = s.x - PW / 2;
      else p.x = s.x + s.w + PW / 2;
      moved = true;
    }
    if (!moved) break;
  }
}
function physics(p, dt) {
  if (p.jb > 0 && (p.grounded || p.coy > 0)) {
    p.vy = -JV; p.coy = 0; p.jb = 0; p.grounded = false; p.on = null; snd('jump');
    for (let i = 0; i < 4; i++) parts.push({ x: p.x, y: p.y, vx: (Math.random() - .5) * 120, vy: -Math.random() * 60, life: .3, max: .3, c: 'rgba(255,255,255,.6)', s: 3, g: 0 });
  }
  const was = p.on; p.on = null; p.grounded = false;
  p.vx += (p.tvx - p.vx) * Math.min(1, dt * (was || p.coy > 0 ? 16 : 9));
  p.vy = Math.min(MAXV, p.vy + GRAV * dt);
  moveX(p, p.vx * dt);
  moveY(p, p.vy * dt);
  stairSnap(p, dt, was);
  depen(p);
  p.coy = p.grounded ? 0.07 : Math.max(0, p.coy - dt);
  if (Math.abs(p.vx) > 20 && p.grounded) p.anim += dt;
}

// ---------------------------------------------------------------- combat
function aimAngle(p, cap) {
  const a0 = Math.atan2(p.ay, p.ax), o = P[1 - p.i];
  let a = a0;
  if (o && o.alive) {
    const tx = o.x - p.x, ty = o.y - 26 - (p.y - 30), d = Math.hypot(tx, ty);
    if (d < 950) {
      let df = Math.atan2(ty, tx) - a0;
      while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      if (Math.abs(df) < CONE) a += Math.max(-cap, Math.min(cap, df * 0.7));
    }
  }
  return a;
}
function muzzle(p, a) { return { x: p.x + Math.cos(a) * 6, y: p.y - 30 + Math.sin(a) * 6 }; }
function hurtPlayer(p, d, kx, ky, num) {
  if (!p.alive) return;
  p.hp -= d; p.flash = .12; p.vx += kx; if (ky) p.vy = Math.min(p.vy, ky);
  texts.push({ x: p.x + (Math.random() - .5) * 14, y: p.y - PH - 6, t: .8, s: '' + Math.round(d), c: d >= 20 ? '#ffd23a' : '#fff' });
  for (let i = 0; i < 5; i++) parts.push({ x: p.x, y: p.y - 28, vx: (Math.random() - .5) * 260, vy: -Math.random() * 200, life: .4, max: .4, c: '#ff4a4a', s: 3, g: 600 });
  snd('hit');
  if (p.hp <= 0) { p.hp = 0; p.alive = false; snd('ko'); S.shake = 14;
    for (let i = 0; i < 40; i++) parts.push({ x: p.x, y: p.y - 26, vx: (Math.random() - .5) * 600, vy: -Math.random() * 500, life: 1, max: 1, c: i % 2 ? p.ctl.col : '#fff', s: 4, g: 800 }); }
}
function fireSMG(p) {
  const a = aimAngle(p, 0.12) + (Math.random() - .5) * 0.04, m = muzzle(p, a);
  bullets.push({ x: m.x, y: m.y, vx: Math.cos(a) * 1800, vy: Math.sin(a) * 1800, d: 0, max: 950, k: 'b', o: p.i, dmg: 7, pd: 8 });
  p.mf = .05; p.hold = 'smg'; p.holdT = 1.5; p.vx -= p.ax * 8; snd('smg');
}
function fireShotgun(p) {
  const a0 = aimAngle(p, 0.09), m = muzzle(p, a0);
  for (let i = 0; i < 8; i++) {
    const a = a0 + ((i - 3.5) / 3.5) * 0.13 + (Math.random() - .5) * 0.03;
    bullets.push({ x: m.x, y: m.y, vx: Math.cos(a) * 2000, vy: Math.sin(a) * 2000, d: 0, max: 520, k: 'p', o: p.i, dmg: 15, pd: 999 });
  }
  p.mf = .09; p.hold = 'sg'; p.holdT = 1.5; p.vx -= p.ax * 160; S.shake = Math.max(S.shake, 4); snd('sg');
}
function swingPick(p) {
  p.pk = .4; p.swing = .25; p.hold = 'pick'; p.holdT = 1.5; snd('swing');
  const a = Math.atan2(p.ay, p.ax), dx = Math.cos(a), dy = Math.sin(a), o = P[1 - p.i];
  for (let d = 6; d <= 84; d += 4) {
    const x = p.x + dx * d, y = p.y - 28 + dy * d;
    if (o.alive && x > o.x - PW / 2 - 4 && x < o.x + PW / 2 + 4 && y > o.y - PH - 4 && y < o.y + 4) { hurtPlayer(o, 18, dx * 140, -80); return; }
    const pc = pieceAt(x, y); if (pc) { hurtPiece(pc, 34); return; }
    if (solidCell(Math.floor(x / T), Math.floor(y / T))) { snd('pick'); return; }
  }
}
function editAct(p) {
  const a = Math.atan2(p.ay, p.ax), dx = Math.cos(a), dy = Math.sin(a);
  for (let d = 4; d <= 130; d += 4) {
    const x = p.x + dx * d, y = p.y - 28 + dy * d;
    if (solidCell(Math.floor(x / T), Math.floor(y / T))) break;
    const pc = pieceAt(x, y);
    if (pc) {
      if (pc.owner !== p.i) { snd('no'); p.bfail = .2; return; } // can't edit the other player's builds
      if (pc.edited && pc.t !== 's') for (const q of P) if (q.alive && ov(prect(q), pc.bb, 0.5)) { snd('no'); p.bfail = .2; return; }
      pc.edited = !pc.edited; pc.flip = .25; snd('edit'); return;
    }
  }
  snd('no'); p.bfail = .15;
}
function tryBuild(p, t) {
  const f = p.face, ax = p.ax, ay = p.ay;
  let col = Math.floor(p.x / T), L = Math.round(p.y / T);
  if (p.on) { col = p.on.a; L = p.on.dir === f ? p.on.b : p.on.b + 1; }
  const cand = [];
  if (t === 'w') {
    const line = f > 0 ? Math.ceil((p.x + 20) / T) : Math.floor((p.x - 20) / T);
    const row = (p.on ? p.on.b : L - 1) + ay;
    cand.push(mkPiece('w', line, row, 0, p.i));
    if (ay === 0) cand.push(mkPiece('w', line, row - 1, 0, p.i)); // spot taken: stack it on top
  } else if (t === 'f') {
    const c = ax === 0 ? col : col + f;
    if (p.on && ax === 0 && ay < 0) cand.push(mkPiece('f', col, p.on.b, 0, p.i)); // cap the stair you stand on
    if (ay === 0) { cand.push(mkPiece('f', c, L, 0, p.i), mkPiece('f', c, L - 1, 0, p.i)); }
    else if (ay < 0) cand.push(mkPiece('f', c, L - 1, 0, p.i));
    else cand.push(mkPiece('f', c, Math.ceil((p.y - 0.5) / T), 0, p.i));
  } else cand.push(mkPiece('s', col + f, L - 1 + ay, f, p.i));
  for (const pc of cand) if (canPlace(pc)) { addPiece(pc); snd('build'); return true; }
  p.bfail = .15; return false;
}

function control(p, dt) {
  const k = p.ctl;
  const Lh = keys.has(k.l), Rh = keys.has(k.r);
  if (Lh && !Rh) p.face = -1; else if (Rh && !Lh) p.face = 1;
  p.tvx = ((Rh ? 1 : 0) - (Lh ? 1 : 0)) * SPEED;
  if (edges.has(k.u)) p.jb = .12; else p.jb = Math.max(0, p.jb - dt);
  const ay = (keys.has(k.d) ? 1 : 0) - (keys.has(k.u) ? 1 : 0);
  p.ay = ay; p.ax = (ay !== 0 && !Lh && !Rh) ? 0 : p.face;
  p.bcd -= dt; p.sg -= dt; p.pk -= dt; p.swing = Math.max(0, p.swing - dt); p.mf = Math.max(0, p.mf - dt);
  p.flash = Math.max(0, p.flash - dt); p.bfail = Math.max(0, p.bfail - dt);
  p.holdT -= dt; if (p.holdT <= 0) p.hold = '';
  if (p.bcd <= 0) {
    if (keys.has(k.wall)) { tryBuild(p, 'w'); p.bcd = .15; }
    else if (keys.has(k.floor)) { tryBuild(p, 'f'); p.bcd = .15; }
    else if (keys.has(k.stair)) { tryBuild(p, 's'); p.bcd = .15; }
  }
  if (edges.has(k.edit)) editAct(p);
  if (S.lock > 0) return;
  if (p.burst > 0) {
    p.bt -= dt;
    if (p.bt <= 0) { fireSMG(p); p.burst--; p.bt = .065; if (p.burst === 0) p.smg = 3; }
  } else {
    if (p.smg > 0) p.smg -= dt;
    if (keys.has(k.smg) && p.smg <= 0) { p.burst = 10; p.bt = 0; }
  }
  if (keys.has(k.sg) && p.sg <= 0) { fireShotgun(p); p.sg = 3; }
  if (keys.has(k.pick) && p.pk <= 0) swingPick(p);
}

function updBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i], sp = Math.hypot(b.vx, b.vy) * dt, n = Math.max(1, Math.ceil(sp / 4));
    const sx = b.vx * dt / n, sy = b.vy * dt / n, sl = sp / n, ox = b.x, oy = b.y;
    let dead = false;
    for (let s = 0; s < n && !dead; s++) {
      b.x += sx; b.y += sy; b.d += sl;
      if (b.d > b.max || b.x < -30 || b.x > W + 30 || b.y < -200 || b.y > H + 60) { dead = true; break; }
      if (solidCell(Math.floor(b.x / T), Math.floor(b.y / T))) {
        for (let q = 0; q < 3; q++) parts.push({ x: b.x, y: b.y, vx: (Math.random() - .5) * 240, vy: -Math.random() * 160, life: .25, max: .25, c: '#ffe9a0', s: 2, g: 600 });
        dead = true; break;
      }
      const pc = pieceAt(b.x, b.y);
      if (pc) { if (b.k === 'p') breakPiece(pc); else hurtPiece(pc, b.pd); dead = true; break; }
      const o = P[1 - b.o];
      if (o.alive && b.x > o.x - PW / 2 - 2 && b.x < o.x + PW / 2 + 2 && b.y > o.y - PH - 2 && b.y < o.y + 2) {
        const d = b.k === 'p' ? b.dmg * (1 - 0.8 * Math.min(1, b.d / 520)) : b.dmg;
        hurtPlayer(o, d, Math.sign(b.vx) * (b.k === 'p' ? 40 : 14), 0);
        dead = true;
      }
    }
    tracers.push({ x1: ox, y1: oy, x2: b.x, y2: b.y, life: .05, k: b.k });
    if (dead) bullets.splice(i, 1);
  }
}

// ---------------------------------------------------------------- round flow
function startMatch() { S.score = [0, 0]; S.round = 1; newRound(); S.mode = 'play'; }
function updateGame(dt) {
  time += dt;
  S.shake = Math.max(0, S.shake - dt * 30);
  if (S.mode === 'title') { if (edges.has('Enter') || edges.has('Space')) startMatch(); return; }
  if (S.mode === 'match') { if (edges.has('Enter')) { S.mode = 'title'; newRound(); } }
  if (S.mode === 'round') { S.timer -= dt; if (S.timer <= 0) { S.round++; newRound(); S.mode = 'play'; } }
  if (S.mode === 'play') S.lock = Math.max(0, S.lock - dt);
  for (const p of P) if (p.alive && S.mode === 'play') control(p, dt);
  const n = 2, sd = dt / n;
  for (let s = 0; s < n; s++) {
    for (const p of P) if (p.alive) { physics(p, sd); if (p.y > H + 70) { p.hp = 0; p.alive = false; snd('ko'); } }
    updBullets(sd);
  }
  for (const pc of pieces) { pc.hit = Math.max(0, pc.hit - dt); if (pc.flip) pc.flip = Math.max(0, pc.flip - dt); }
  for (const q of parts) { q.life -= dt; q.vy += (q.g || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
  parts = parts.filter(q => q.life > 0);
  for (const t of tracers) t.life -= dt; tracers = tracers.filter(t => t.life > 0);
  for (const t of texts) { t.t -= dt; t.y -= 40 * dt; } texts = texts.filter(t => t.t > 0);
  if (S.mode === 'play') {
    const d0 = !P[0].alive, d1 = !P[1].alive;
    if (d0 || d1) {
      if (d0 && !d1) S.score[1]++; else if (d1 && !d0) S.score[0]++;
      const w = S.score[0] >= WIN ? 0 : S.score[1] >= WIN ? 1 : -1;
      if (w >= 0) { S.mode = 'match'; S.msg = CTL[w].name + ' WINS!'; S.sub = 'Press ENTER for the menu'; S.win = w; }
      else { S.mode = 'round'; S.timer = 2.3; S.msg = d0 && d1 ? 'DRAW' : (d0 ? CTL[1].name : CTL[0].name) + ' SCORES'; S.sub = ''; S.win = d0 && d1 ? -1 : (d0 ? 1 : 0); }
    }
  }
  if (S.mode !== 'play') { /* let dying player's particles play out */ }
}

// ---------------------------------------------------------------- rendering
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
function buildBg() {
  const b = bg.getContext('2d');
  let gr = b.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#4aa6e8'); gr.addColorStop(.6, '#9bd8f5'); gr.addColorStop(1, '#f6e7c0');
  b.fillStyle = gr; b.fillRect(0, 0, W, H);
  gr = b.createRadialGradient(1020, 120, 10, 1020, 120, 130); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(.25, 'rgba(255,240,170,.8)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
  b.fillStyle = gr; b.fillRect(800, 0, 440, 320);
  const ridge = (base, amp, col, seed) => {
    b.fillStyle = col; b.beginPath(); b.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) b.lineTo(x, base - Math.abs(Math.sin(x * .004 + seed)) * amp - Math.sin(x * .013 + seed * 2) * amp * .2);
    b.lineTo(W, H); b.fill();
  };
  ridge(560, 190, '#8fb4d6', 1); ridge(600, 140, '#6f9bbd', 3); ridge(630, 90, '#4f8aa0', 5);
  // terrain
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < terr.length; r++) for (let c = 0; c < COLS; c++) {
    if (!terr[r][c]) continue;
    const x = c * T, y = r * T, top = !solidCell(c, r - 1) && r > 0;
    const gd = b.createLinearGradient(0, y, 0, y + T); gd.addColorStop(0, '#7a5230'); gd.addColorStop(1, '#52341d');
    b.fillStyle = gd; b.fillRect(x, y, T, T);
    for (let i = 0; i < 9; i++) { b.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.14)' : 'rgba(255,220,160,.1)'; b.fillRect(x + rnd() * 56, y + rnd() * 56, 4 + rnd() * 8, 3 + rnd() * 5); }
    b.strokeStyle = 'rgba(0,0,0,.18)'; b.lineWidth = 1; b.strokeRect(x + .5, y + .5, T - 1, T - 1);
    if (top) {
      b.fillStyle = '#4cb04a'; b.fillRect(x, y, T, 12);
      b.fillStyle = '#6ad163'; b.fillRect(x, y, T, 4);
      b.fillStyle = '#3a8f3a'; for (let i = 0; i < 8; i++) b.fillRect(x + i * 8 + 2, y + 12, 5, 3 + rnd() * 5);
    }
  }
}
buildBg();
const clouds = [[100, 90, 1.2], [420, 160, .8], [760, 70, 1], [1080, 190, .7], [260, 260, .6]];
function drawClouds() {
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (const [x, y, s] of clouds) {
    const cx = ((x + time * 8 * s) % (W + 300)) - 150;
    g.beginPath(); g.arc(cx, y, 24 * s, 0, 7); g.arc(cx + 28 * s, y - 10 * s, 30 * s, 0, 7); g.arc(cx + 60 * s, y, 22 * s, 0, 7); g.arc(cx + 30 * s, y + 8 * s, 26 * s, 0, 7); g.fill();
  }
}
function drawPit() {
  const x = 4 * T, w = 2 * T, y = 5 * T;
  const gr = g.createLinearGradient(0, y, 0, H); gr.addColorStop(0, '#1b0a33'); gr.addColorStop(1, '#6a1fb0');
  g.fillStyle = gr; g.fillRect(x, y, w, H - y);
  g.strokeStyle = 'rgba(200,120,255,.5)'; g.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    for (let i = 0; i <= w; i += 8) { const yy = y + 14 + k * 16 + Math.sin(i * .05 + time * 2 + k) * 5; i ? g.lineTo(x + i, yy) : g.moveTo(x, yy); }
    g.stroke();
  }
  g.fillStyle = 'rgba(230,170,255,.7)';
  for (let i = 0; i < 14; i++) { const px = x + ((i * 53 + time * 20 * (1 + i % 3)) % w), py = H - ((i * 37 + time * 40) % (H - y)); g.fillRect(px, py, 3, 3); }
  g.fillStyle = 'rgba(255,255,255,.65)'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.fillText('THE STORM', x + w / 2, y + 60);
}
const TEAM = [{ a: '#8fc8ff', b: '#2f78d0', d: '#123e73', p: 'rgba(10,40,90,.5)' }, { a: '#ff9a8a', b: '#d03a2a', d: '#6f160e', p: 'rgba(90,15,8,.5)' }];
function drawPiece(pc) {
  const e = pc.edited, c = '#ffffff', tm = TEAM[pc.owner];
  g.save();
  if (pc.t === 'w' || pc.t === 'f') {
    const r = pc.rs[0], pop = Math.min(1, (time - pc.born) / .1);
    if (pop < 1) { g.globalAlpha = .4 + .6 * pop; }
    if (e) {
      g.fillStyle = 'rgba(150,160,172,.55)'; g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = 'rgba(235,242,250,.9)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); g.setLineDash([]);
    } else {
      const gr = pc.t === 'w' ? g.createLinearGradient(r.x, 0, r.x + r.w, 0) : g.createLinearGradient(0, r.y, 0, r.y + r.h);
      gr.addColorStop(0, tm.a); gr.addColorStop(1, tm.b);
      g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = tm.p; g.lineWidth = 1; g.beginPath();
      if (pc.t === 'w') for (let y = r.y + 16; y < r.y + r.h; y += 16) { g.moveTo(r.x, y); g.lineTo(r.x + r.w, y); }
      else for (let x = r.x + 16; x < r.x + r.w; x += 16) { g.moveTo(x, r.y); g.lineTo(x, r.y + r.h); }
      g.stroke();
      g.strokeStyle = tm.d; g.lineWidth = 2; g.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    }
    g.fillStyle = c; g.globalAlpha = (g.globalAlpha || 1) * .9;
    if (pc.t === 'w') g.fillRect(r.x + 3, r.y + r.h / 2 - 3, 6, 6); else g.fillRect(r.x + r.w / 2 - 3, r.y + 3, 6, 6);
  } else {
    const x0 = pc.a * T, yb = (pc.b + 1) * T;
    g.translate(pc.dir > 0 ? x0 : x0 + T, 0); if (pc.dir < 0) g.scale(-1, 1);
    g.beginPath(); g.moveTo(0, yb);
    for (let i = 0; i < T / 16; i++) { const yt = yb - (i + 1) * 16; g.lineTo(i * 16, yt); g.lineTo((i + 1) * 16, yt); }
    g.lineTo(T, yb - T + TH); g.lineTo(TH, yb); g.closePath();
    if (e) {
      g.fillStyle = 'rgba(150,160,172,.55)'; g.fill();
      g.strokeStyle = 'rgba(235,242,250,.9)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
    } else {
      const gr = g.createLinearGradient(0, yb - T, 0, yb); gr.addColorStop(0, tm.a); gr.addColorStop(1, tm.b);
      g.fillStyle = gr; g.fill(); g.strokeStyle = tm.d; g.lineWidth = 2; g.stroke();
    }
    g.fillStyle = c; g.fillRect(T / 2 - 3, yb - T / 2 + 4, 6, 6);
  }
  g.restore();
  const b = pc.bb, f = pc.hp / pc.max;
  if (f < .7 && !pc.edited) {
    g.strokeStyle = 'rgba(30,15,5,.8)'; g.lineWidth = 1.5; g.beginPath();
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    g.moveTo(cx - 4, cy - 10); g.lineTo(cx + 3, cy - 2); g.lineTo(cx - 3, cy + 4);
    if (f < .4) { g.moveTo(cx + 3, cy - 2); g.lineTo(cx + 9, cy + 7); g.moveTo(cx - 3, cy + 4); g.lineTo(cx - 8, cy + 12); }
    g.stroke();
  }
  if (pc.hit > 0) { g.fillStyle = 'rgba(255,255,255,' + pc.hit * 3 + ')'; g.fillRect(b.x, b.y, b.w, b.h); }
  if (pc.flip) { g.strokeStyle = 'rgba(255,255,255,' + pc.flip * 3 + ')'; g.lineWidth = 3; g.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6); }
}

function drawGun(p, a) {
  const k = p.hold;
  g.save(); g.rotate(a); if (Math.cos(a) < 0) g.scale(1, -1);
  if (k === 'smg') {
    g.fillStyle = '#2a2d33'; g.fillRect(-2, -3, 22, 6); g.fillStyle = '#4a4f58'; g.fillRect(18, -2, 12, 4); g.fillStyle = '#15171b'; g.fillRect(6, 3, 5, 9); g.fillStyle = '#6a3b1d'; g.fillRect(-9, -3, 8, 5);
    g.fillStyle = p.ctl.col; g.fillRect(8, -2, 4, 2);
  } else if (k === 'sg') {
    g.fillStyle = '#6a3b1d'; g.fillRect(-10, -3, 14, 6); g.fillStyle = '#2a2d33'; g.fillRect(2, -3, 32, 4); g.fillStyle = '#8a8f98'; g.fillRect(4, 1, 24, 3); g.fillStyle = '#4a2a14'; g.fillRect(14, 3, 10, 3);
  } else if (k === 'pick') {
    g.fillStyle = '#7a4f27'; g.fillRect(-4, -2, 30, 4);
    g.fillStyle = '#b8c0cc'; g.beginPath(); g.moveTo(24, -12); g.quadraticCurveTo(36, -2, 24, 12); g.lineTo(27, 12); g.quadraticCurveTo(42, -2, 27, -12); g.closePath(); g.fill();
    g.fillStyle = '#e8eef6'; g.fillRect(23, -2, 6, 4);
  }
  if (p.mf > 0 && (k === 'smg' || k === 'sg')) {
    const x = k === 'smg' ? 32 : 36; g.fillStyle = '#ffe27a'; g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 5 : 13; g.lineTo(x + Math.cos(i * .785) * r, Math.sin(i * .785) * r); } g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 0, 4, 0, 7); g.fill();
  }
  g.restore();
}
function drawPlayer(p) {
  if (!p.alive) return;
  const c = p.ctl, f = p.face, fl = p.flash > 0;
  const mov = Math.abs(p.vx) > 30 && p.grounded, sw = mov ? Math.sin(p.anim * 16) * 7 : 0;
  g.save(); g.translate(p.x, p.y);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, 0, 11, 3, 0, 0, 7); g.fill();
  const bob = mov ? -Math.abs(Math.sin(p.anim * 16)) * 1.5 : 0;
  g.translate(0, bob);
  // legs
  g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = fl ? '#fff' : '#2b3347';
  const air = !p.grounded;
  g.beginPath(); g.moveTo(-3, -18); g.lineTo(air ? -7 : -3 + sw, 0); g.moveTo(3, -18); g.lineTo(air ? 6 : 3 - sw, 0); g.stroke();
  // backpack + torso
  g.fillStyle = fl ? '#fff' : c.dk; g.fillRect(-f * 12 - 4, -37, 8, 16);
  const tg = g.createLinearGradient(-9, 0, 9, 0); tg.addColorStop(0, fl ? '#fff' : c.col); tg.addColorStop(1, fl ? '#fff' : c.dk);
  g.fillStyle = tg; g.beginPath(); g.roundRect(-9, -38, 18, 22, 4); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(-9, -38, 18, 4);
  // head
  g.fillStyle = fl ? '#fff' : '#f2c9a0'; g.beginPath(); g.arc(0, -45, 8.5, 0, 7); g.fill();
  g.fillStyle = fl ? '#fff' : c.col; g.beginPath(); g.arc(0, -46, 9.2, Math.PI, 0); g.fill();
  g.fillRect(f > 0 ? 2 : -13, -47, 11, 3);
  g.fillStyle = '#222'; g.fillRect(f * 3.5 - 1, -45, 2.4, 3);
  // arm + tool
  const a = Math.atan2(p.ay, p.ax);
  let ar = a; if (p.hold === 'pick' && p.swing > 0) ar += (Math.cos(a) < 0 ? -1 : 1) * (1.1 - (1 - p.swing / .25) * 2.2);
  g.save(); g.translate(0, -31);
  if (p.hold) {
    g.strokeStyle = fl ? '#fff' : '#f2c9a0'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ar) * 12, Math.sin(ar) * 12); g.stroke();
    g.translate(Math.cos(ar) * 11, Math.sin(ar) * 11); drawGun(p, ar);
  } else {
    g.strokeStyle = fl ? '#fff' : '#f2c9a0'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(f * 3 + sw * .4, 13); g.stroke();
  }
  g.restore();
  if (!p.hold) { g.strokeStyle = '#7a4f27'; g.lineWidth = 3; g.beginPath(); g.moveTo(-f * 11, -34); g.lineTo(-f * 15, -18); g.stroke(); g.fillStyle = '#b8c0cc'; g.fillRect(-f * 15 - 4, -38, 8, 3); }
  g.restore();
  // marker + aim reticle
  g.fillStyle = c.col; g.beginPath(); g.moveTo(p.x, p.y - PH - 22); g.lineTo(p.x - 6, p.y - PH - 31); g.lineTo(p.x + 6, p.y - PH - 31); g.fill();
  const rx = p.x + p.ax * 58, ry = p.y - 28 + p.ay * 58;
  g.strokeStyle = p.bfail > 0 ? '#ff3030' : c.col; g.globalAlpha = .75; g.lineWidth = 2;
  g.beginPath(); g.arc(rx, ry, 5, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(rx - 9, ry); g.lineTo(rx - 3, ry); g.moveTo(rx + 3, ry); g.lineTo(rx + 9, ry); g.moveTo(rx, ry - 9); g.lineTo(rx, ry - 3); g.moveTo(rx, ry + 3); g.lineTo(rx, ry + 9); g.stroke();
  g.globalAlpha = 1;
}

function slot(x, y, label, name, frac, extra, col) {
  g.fillStyle = 'rgba(8,10,20,.75)'; g.beginPath(); g.roundRect(x, y, 92, 44, 7); g.fill();
  g.strokeStyle = col; g.lineWidth = 2; g.stroke();
  if (frac > 0) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 2, y + 2 + 40 * (1 - frac), 88, 40 * frac); }
  g.fillStyle = col; g.font = 'bold 15px sans-serif'; g.textAlign = 'left'; g.fillText(label, x + 8, y + 19);
  g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.fillText(name, x + 8, y + 36);
  if (extra) { g.textAlign = 'right'; g.fillStyle = '#ffe27a'; g.font = 'bold 14px sans-serif'; g.fillText(extra, x + 85, y + 19); }
}
function drawHud() {
  for (const p of P) {
    const c = p.ctl, left = p.i === 0, x0 = left ? 24 : W - 24 - 320;
    g.fillStyle = 'rgba(8,10,20,.7)'; g.beginPath(); g.roundRect(x0, 16, 320, 46, 8); g.fill();
    g.fillStyle = c.col; g.font = 'bold 14px sans-serif'; g.textAlign = left ? 'left' : 'right'; g.fillText(c.name, left ? x0 + 12 : x0 + 308, 33);
    const f = Math.max(0, p.hp / 100);
    g.fillStyle = '#222'; g.fillRect(x0 + 12, 40, 296, 14);
    g.fillStyle = f > .5 ? '#52d65a' : f > .25 ? '#f0c030' : '#e84a3a';
    if (left) g.fillRect(x0 + 12, 40, 296 * f, 14); else g.fillRect(x0 + 308 - 296 * f, 40, 296 * f, 14);
    for (let i = 0; i < WIN; i++) {
      g.fillStyle = i < S.score[p.i] ? c.col : 'rgba(255,255,255,.25)';
      g.beginPath(); g.arc(left ? x0 + 330 + i * 18 : x0 - 10 - i * 18, 38, 6, 0, 7); g.fill();
    }
    const bx = left ? 24 : W - 24 - 4 * 100 - 130 + 100, by = 662;
    const sx = left ? 24 : W - 24 - 3 * 100 + 8;
    slot(sx, by, c.lab.smg, c.gun, p.burst > 0 ? 0 : Math.max(0, p.smg / 3), p.burst > 0 ? '' + p.burst : (p.smg > 0 ? p.smg.toFixed(1) + 's' : '10'), c.col);
    slot(sx + 100, by, c.lab.sg, 'SHOTGUN', Math.max(0, p.sg / 3), p.sg > 0 ? p.sg.toFixed(1) : '', c.col);
    slot(sx + 200 - (left ? 0 : 0), by, c.lab.pick, 'PICKAXE', Math.max(0, p.pk / .4), '', c.col);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 12px sans-serif'; g.textAlign = left ? 'left' : 'right';
    const L = c.lab; const txt = L.wall + ' WALL   ' + L.floor + ' FLOOR   ' + L.stair + ' STAIRS   ' + L.edit + ' EDIT';
    g.fillText(txt, left ? 24 : W - 24, 654);
  }
  g.textAlign = 'center'; g.fillStyle = 'rgba(8,10,20,.7)'; g.beginPath(); g.roundRect(W / 2 - 70, 16, 140, 34, 8); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.fillText('ROUND ' + S.round + '  -  FIRST TO ' + WIN, W / 2, 38);
}
function banner(t, s, col) {
  g.fillStyle = 'rgba(5,8,20,.55)'; g.fillRect(0, 250, W, 170);
  g.textAlign = 'center'; g.fillStyle = col; g.font = 'bold 64px sans-serif'; g.fillText(t, W / 2, 330);
  g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText(s, W / 2, 380);
}
function drawTitle() {
  g.fillStyle = 'rgba(5,8,22,.82)'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.fillStyle = '#b57bff'; g.font = 'bold 84px sans-serif'; g.fillText('FORTINITE', W / 2, 110);
  g.fillStyle = '#fff'; g.font = '18px sans-serif'; g.fillText('Build walls, floors and stairs. Shoot. Edit. Last one standing wins. First to ' + WIN + '.', W / 2, 146);
  const col = (i, x) => {
    const c = CTL[i], L = c.lab, ln = i === 0
      ? [['A / D', 'move'], ['S', 'look down'], ['W', 'jump + look up'], ['Z', 'build wall'], ['X', 'build floor'], ['C', 'build stairs'], ['1', 'SMG (10 shots, 3s)'], ['2', 'shotgun (3s)'], ['F', 'pickaxe'], ['E', 'edit']]
      : [['← / →', 'move'], ['↓', 'look down'], ['↑', 'jump + look up'], [',', 'build wall'], ['.', 'build floor'], ['/', 'build stairs'], [';', 'SCAR (10 shots, 3s)'], ["'", 'shotgun (3s)'], ['P', 'pickaxe'], ['L', 'edit']];
    g.fillStyle = c.col; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText(c.name, x, 210);
    ln.forEach((r, k) => {
      const y = 250 + k * 34;
      g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.roundRect(x - 150, y - 20, 70, 28, 6); g.fill();
      g.fillStyle = c.col; g.font = 'bold 16px sans-serif'; g.fillText(r[0], x - 115, y);
      g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.textAlign = 'left'; g.fillText(r[1], x - 66, y); g.textAlign = 'center';
    });
  };
  col(0, 340); col(1, 940);
  g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.textAlign = 'center';
  g.fillText('You build and shoot in the direction you look. Shotgun breaks a piece instantly and hurts most up close. Edited pieces turn grey and can be walked through.', W / 2, 628);
  g.fillStyle = '#ffe27a'; g.font = 'bold 26px sans-serif'; g.globalAlpha = .6 + .4 * Math.sin(time * 4); g.fillText('PRESS ENTER TO START', W / 2, 680); g.globalAlpha = 1;
}

function render() {
  g.save();
  if (S.shake > 0) g.translate((Math.random() - .5) * S.shake, (Math.random() - .5) * S.shake);
  g.drawImage(bg, 0, 0);
  drawClouds(); g.drawImage(bg, 0, 640, W, 80, 0, 640, W, 80);
  drawPit();
  for (const pc of pieces) drawPiece(pc);
  for (const p of P) drawPlayer(p);
  for (const t of tracers) {
    g.strokeStyle = t.k === 'p' ? 'rgba(255,200,120,.8)' : 'rgba(255,240,150,.9)'; g.lineWidth = t.k === 'p' ? 2 : 2.5;
    g.beginPath(); g.moveTo(t.x1, t.y1); g.lineTo(t.x2, t.y2); g.stroke();
  }
  for (const q of parts) { g.globalAlpha = Math.max(0, q.life / q.max); g.fillStyle = q.c; g.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); }
  g.globalAlpha = 1;
  g.font = 'bold 16px sans-serif'; g.textAlign = 'center';
  for (const t of texts) { g.globalAlpha = Math.min(1, t.t * 2); g.fillStyle = '#000'; g.fillText(t.s, t.x + 1, t.y + 1); g.fillStyle = t.c; g.fillText(t.s, t.x, t.y); }
  g.globalAlpha = 1;
  g.restore();
  if (S.mode !== 'title') drawHud();
  if (S.mode === 'play' && S.lock > 0) {
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = 'bold 110px sans-serif'; g.globalAlpha = .9;
    g.fillText('' + Math.ceil(S.lock), W / 2, 300);
    g.font = 'bold 22px sans-serif'; g.fillText('Build up - weapons unlock in ' + Math.ceil(S.lock) + 's', W / 2, 345); g.globalAlpha = 1;
  }
  if (S.mode === 'round') banner(S.msg, 'Next round starting...', S.win >= 0 ? CTL[S.win].col : '#fff');
  if (S.mode === 'match') banner(S.msg, S.sub, CTL[S.win].col);
  if (S.mode === 'title') drawTitle();
}

newRound();
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateGame(dt); edges.clear(); render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// test hooks
window.__ft = {
  S, keys, edges, get P() { return P; }, get pieces() { return pieces; }, T, JV,
  step(n, dt) { for (let i = 0; i < n; i++) { updateGame(dt || 1 / 60); edges.clear(); } },
  press(code) { edges.add(code); keys.add(code); }, release(code) { keys.delete(code); },
  build: tryBuild, breakPiece, startMatch, newRound,
};
if (/[?&]go=1/.test(location.search)) startMatch();
