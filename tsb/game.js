'use strict';
// ---------------------------------------------------------------------------
// THE STRONGEST BATTLEGROUNDS - game logic
// ---------------------------------------------------------------------------
const cv = document.getElementById('c'), g = cv.getContext('2d');
cv.width = W; cv.height = H;
function resize() { const s = Math.min(innerWidth / W, innerHeight / H); cv.style.width = Math.floor(W * s) + 'px'; cv.style.height = Math.floor(H * s) + 'px'; }
addEventListener('resize', resize); resize();

// ---- input ----
const down = new Set(), pressed = new Set();
const CTRL = [
  { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', ab: ['KeyZ', 'KeyX', 'KeyC', 'KeyV'], dash: 'KeyQ', sw: 'Digit6' },
  { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', ab: ['KeyM', 'Comma', 'Period', 'Slash'], dash: 'Space', sw: 'Enter' },
];
const NOSCROLL = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Enter', 'Comma', 'Period'];
addEventListener('keydown', e => { if (AC && AC.state === 'suspended') AC.resume(); if (NOSCROLL.includes(e.code)) e.preventDefault(); if (!e.repeat) pressed.add(e.code); down.add(e.code); });
addEventListener('keyup', e => down.delete(e.code));
addEventListener('blur', () => down.clear());

// ---- sound ----
let AC = null;
function snd(f, d, type, vol, sl) {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), gn = AC.createGain(), t0 = AC.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t0);
    if (sl) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * sl), t0 + d);
    gn.gain.setValueAtTime(vol || .05, t0); gn.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    o.connect(gn); gn.connect(AC.destination); o.start(); o.stop(t0 + d);
  } catch (e) { /* audio unavailable */ }
}

// ---- state ----
let state = 'lobby', stateT = 0, mapIdx = 0, sel = [0, 5], cdMode = 0, cdMul = 1, clock = 0;
let blocks = [], plats = [], lavas = [], waters = [], spk = [], pads = [], padSq = [], M = MAPS[0];
let P = [], projs = [], zones = [], fx = [], ghosts = [];
let round = 1, wins = [0, 0], roundT = 99, winner = -1, matchWinner = -1;
let shake = 0, hitstop = 0, flashA = 0, flashCol = '#fff', timeScale = 1, script = [];
const TIMERS = ['boost', 'inv', 'dashCd', 'combat', 'tough', 'padCd', 'spkCd', 'dropT', 'flashT', 'muzzle', 'coy', 'glow'];
const rnd = (a, b) => a + Math.random() * (b - a);
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);

// ---- fx helpers ----
function sparks(x, y, col, n, spd, life, size) {
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(.3, 1) * spd; fx.push({ k: 'p', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 500, drag: 1.5, life: (life || .4) * rnd(.6, 1.2), max: life || .4, s: (size || 3) * rnd(.6, 1.4), col, add: 1, shrink: 1 }); }
}
function streaks(x, y, col, n, spd, dirx) {
  for (let i = 0; i < n; i++) { const a = (dirx >= 0 ? 0 : Math.PI) + rnd(-.7, .7), s = rnd(.5, 1) * spd; fx.push({ k: 'p', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0, drag: 3, life: .25, max: .25, s: 2.5, col, add: 1, line: 1 }); }
}
function dust(x, y, n) { for (let i = 0; i < n; i++) fx.push({ k: 'p', x: x + rnd(-14, 14), y, vx: rnd(-90, 90), vy: rnd(-90, -10), g: 60, drag: 2, life: .5, max: .5, s: rnd(3, 7), col: 'rgba(200,200,210,.5)', shrink: 1 }); }
function ring(x, y, col, r0, r1, life, w) { fx.push({ k: 'ring', x, y, col, r0, r1, life: life || .35, max: life || .35, w: w || 6 }); }
function arcFx(x, y, face, r, col, a0, a1, w, rot, life) { fx.push({ k: 'arc', x, y, face, r, col, a0, a1, w: w || 14, rot: rot || 0, life: life || .22, max: life || .22 }); }
function txt(x, y, s, col, size, life) { fx.push({ k: 'txt', x, y, s, col, size: size || 18, life: life || .9, max: life || .9 }); }
function beam(x, y, x2, y2, col, w, life) { fx.push({ k: 'beam', x, y, x2, y2, col, w, life: life || .15, max: life || .15 }); }
function ghost(p) { ghosts.push(Object.assign({}, p, { act: p.act ? Object.assign({}, p.act) : null, gl: .28, gmax: .28 })); }
function cx(p) { return p.x; }
function cy(p) { return p.y - p.h / 2; }

// ---- map / players ----
function loadMap() {
  M = MAPS[mapIdx];
  blocks = M.blocks.map(b => ({ x: b[0], y: b[1], w: b[2], h: b[3] }));
  plats = (M.plats || []).map(p => ({ x: p[0], y: p[1], w: p[2], h: 14 }));
  lavas = (M.lava || []).map(r => ({ x: r[0], y: r[1], w: r[2], h: r[3] }));
  waters = (M.water || []).map(r => ({ x: r[0], y: r[1], w: r[2], h: r[3] }));
  spk = (M.spikes || []).map(s => ({ x: s[0], y: s[1], w: s[2], h: s[3], dir: s[4] }));
  pads = (M.pads || []).map(p => ({ x: p[0], y: p[1] - 12, w: p[2], h: 12, vx: p[3], vy: p[4] }));
  padSq = pads.map(() => 0);
}
function setChar(p, idx) { p.ch = idx; p.w = CH[idx].sz[0]; p.h = CH[idx].sz[1]; }
function mkPlayer(i, ch) {
  const p = { i, ch: 0, x: 0, y: 0, w: 38, h: 86, vx: 0, vy: 0, face: i ? -1 : 1, hp: 100, maxhp: 100, hpLag: 100, onGround: false, aj: 1, wallDir: 0,
    stun: 0, inv: 0, dashT: 0, dashCd: 0, dashDir: 1, combat: 0, tough: 0, padCd: 0, spkCd: 0, dropT: 0, coy: 0, rag: false, spin: 0, act: null, held: null,
    coffin: 0, coffinGrow: 1, dead: false, vis: true, t: 0, runT: 0, glow: 0, flashT: 0, muzzle: 0, vanish: 0, inW: false, drown: 0, ng: false, why: '', ghT: 0, boost: 0, chg: {},
    cds: CH.map(c => c.moves.map(() => 0)) };
  setChar(p, ch); return p;
}
function setupRound() {
  loadMap();
  const old = P; P = [mkPlayer(0, old[0] ? old[0].ch : sel[0]), mkPlayer(1, old[1] ? old[1].ch : sel[1])];
  P.forEach((p, i) => { p.x = M.spawn[i][0]; p.y = M.spawn[i][1]; });
  projs = []; zones = []; fx = []; ghosts = []; roundT = 99; state = 'count'; stateT = 0; timeScale = 1; winner = -1; hitstop = 0; shake = 0; flashA = 0;
  pressed.clear();
}
function startMatch() { cdMul = cdMode ? 1 / 3 : 1; wins = [0, 0]; round = 1; P = []; setupRound(); }

// ---- collision ----
const ovl = (p, b) => p.x - p.w / 2 < b.x + b.w && p.x + p.w / 2 > b.x && p.y - p.h < b.y + b.h && p.y > b.y;
function rectHit(p, r, s) { s = s || 0; return p.x - p.w / 2 + s < r.x + r.w && p.x + p.w / 2 - s > r.x && p.y - p.h + s < r.y + r.h && p.y - s > r.y; }
function fixOverlap(p) {
  for (const b of blocks) if (ovl(p, b)) {
    const l = p.x + p.w / 2 - b.x, r = b.x + b.w - (p.x - p.w / 2), u = p.y - b.y, d = b.y + b.h - (p.y - p.h), m = Math.min(l, r, u, d);
    if (m === u) p.y = b.y; else if (m === d) p.y = b.y + b.h + p.h; else if (m === l) p.x = b.x - p.w / 2; else p.x = b.x + b.w + p.w / 2;
  }
}
function landY(p) {
  if (p.vy > 650 && (p.rag || p.stun > 0)) { p.vy = -p.vy * .42; shake = Math.max(shake, 8); dust(p.x, p.y, 8); ring(p.x, p.y, 'rgba(255,255,255,.6)', 6, 60, .3, 4); }
  else { if (p.vy > 500) dust(p.x, p.y, 6); p.vy = 0; p.onGround = true; p.aj = 1; p.coy = .08; }
}
function bumpX(p) { if (p.rag && Math.abs(p.vx) > 500) { p.vx = -p.vx * .45; shake = Math.max(shake, 7); sparks(p.x, p.y - p.h / 2, '#ffd9a0', 8, 240, .3); } else p.vx = 0; }
function physics(p, dt) {
  p.onGround = false;
  const n = 2, h = dt / n;
  for (let s = 0; s < n; s++) {
    p.x += p.vx * h;
    for (const b of blocks) if (ovl(p, b)) { if (p.vx > 0) { p.x = b.x - p.w / 2; bumpX(p); } else if (p.vx < 0) { p.x = b.x + b.w + p.w / 2; bumpX(p); } }
    const py = p.y; p.y += p.vy * h;
    for (const b of blocks) if (ovl(p, b)) { if (p.vy > 0) { p.y = b.y; landY(p); } else if (p.vy < 0) { p.y = b.y + b.h + p.h; p.vy = p.rag ? -p.vy * .3 : 0; } }
    if (p.vy >= 0 && p.dropT <= 0) for (const pl of plats) if (py <= pl.y + 2 && p.y >= pl.y && p.x + p.w / 2 > pl.x && p.x - p.w / 2 < pl.x + pl.w) { p.y = pl.y; landY(p); }
  }
  fixOverlap(p);
  p.wallDir = 0;
  if (!p.onGround) for (const b of blocks) {
    if (p.y - 12 > b.y && p.y - p.h < b.y + b.h) {
      if (p.x + p.w / 2 + 3 > b.x && p.x + p.w / 2 <= b.x + 3) p.wallDir = 1;
      else if (p.x - p.w / 2 - 3 < b.x + b.w && p.x - p.w / 2 >= b.x + b.w - 3) p.wallDir = -1;
    }
  }
}

// ---- damage ----
function kill(p, why) {
  if (p.dead || state !== 'fight') return;
  p.dead = true; p.why = why; if (why !== 'hp') p.hp = 0;
  cancelAct(p); if (p.held) { p.held = null; p.coffin = 0; }
  if (why === 'lava') {
    p.vis = false; sparks(p.x, p.y - 20, '#ff8a1c', 40, 600, .8, 5); sparks(p.x, p.y - 20, '#ffd35a', 20, 400, .6, 4); ring(p.x, p.y, '#ff6a1a', 10, 160, .5, 10); snd(120, .5, 'sawtooth', .1, .3);
    for (let i = 0; i < 10; i++) fx.push({ k: 'p', x: p.x + rnd(-20, 20), y: p.y - 10, vx: rnd(-40, 40), vy: rnd(-200, -80), g: -40, drag: 1, life: 1.2, max: 1.2, s: rnd(8, 16), col: 'rgba(40,30,30,.5)', shrink: 1 });
  } else if (why === 'hp') { flashA = .9; flashCol = '#fff'; shake = 30; hitstop = .22; snd(70, .7, 'sawtooth', .12, .3); }
  else { snd(300, .7, 'triangle', .08, .2); }
}
function hurt(a, v, d) {
  v.hp -= d; v.flashT = .15; a.combat = v.combat = 5;
  txt(v.x + rnd(-14, 14), v.y - v.h - 4, '' + Math.round(d), '#ffe27a', 16, .6);
  if (v.hp <= 0) kill(v, 'hp');
}
function cancelAct(p) {
  const a = p.act; if (!a) return;
  if (a.victim && a.got) { const v = a.victim; v.held = null; v.coffin = 0; v.stun = Math.max(v.stun, .15); }
  p.act = null; p.vanish = 0;
}
function triggerCounter(v, att) {
  const a = v.act, rh = a.m.ret.hits; a.trig = true; a.rt = 0; a.src = att; a.rdone = rh.map(() => false);
  a.end = a.t + rh[rh.length - 1].t + .45; v.inv = Math.max(v.inv, a.end - a.t);
  cancelAct(att); att.stun = Math.max(att.stun, 1.4); att.vx = att.vy = 0; att.held = null;
  hitstop = .15; flashA = .5; flashCol = CH[v.ch].aura; shake = 14;
  ring(v.x, cy(v), CH[v.ch].aura, 10, 140, .4, 8); txt(v.x, v.y - v.h - 26, 'COUNTER!', '#fff', 24, .9); snd(900, .15, 'square', .06, .4);
}
function hit(a, v, s) {
  if (v.dead || state !== 'fight') return false;
  const pierce = !!s.pierce;
  if (!pierce && v.inv > 0) return false;
  const counterStance = v.act && v.act.m.kind === 'counter' && !v.act.trig && v.act.t < v.act.m.win;
  const guarding = counterStance || v.dashT > 0 || v.inv > 0;
  if (counterStance) {
    if (!pierce) { triggerCounter(v, a); return 'counter'; }
    cancelAct(v); v.stun = Math.max(v.stun, .6); txt(v.x, v.y - v.h - 20, 'GUARD BREAK', '#ffd24a', 20, .9);
  }
  let d = s.d; if (pierce && s.bonus && guarding) d *= s.bonus;
  const frac = clamp(v.hp / v.maxhp, 0, 1), mult = 1 + (1 - frac) * .6;
  let kx = (s.kx || 0) * mult, ky = (s.ky || 0) * mult, st = s.st || 0, vx, vy;
  if (v.tough > 0) { kx *= .6; ky *= .6; st = 0; }
  if (s.rad) {
    const o = s.from || { x: a.x, y: cy(a) }, dx = v.x - o.x, dy = cy(v) - o.y, len = Math.hypot(dx, dy) || 1;
    vx = dx / len * kx; vy = dy / len * kx * .8 + ky;
  } else {
    const dirx = s.dirx !== undefined ? s.dirx : s.fwd ? a.face : (v.x >= a.x ? 1 : -1);
    vx = kx * dirx; vy = ky;
  }
  hurt(a, v, d);
  if (v.act) cancelAct(v);
  v.dashT = 0;
  if (st > 0) v.stun = Math.max(v.stun, st);
  v.vx = vx; v.vy = vy;
  if (Math.abs(vx) + Math.abs(vy) > 600) v.rag = true;
  if (vy < 0) v.onGround = false;
  const ix = v.x, iy = cy(v);
  if (s.soft) { sparks(ix, iy, '#fff4c0', 3, 220, .25, 2.5); if (!s.nosnd) snd(260, .05, 'square', .03, .6); }
  else {
    const big = d >= 18;
    sparks(ix, iy, '#fff4c0', 10 + (big ? 12 : 0), 520, .4, 3.5); sparks(ix, iy, CH[a.ch].aura, 8, 420, .45, 3);
    ring(ix, iy, '#fff', 8, big ? 120 : 80, .3, 8); streaks(ix, iy, '#fff', 8, 900, vx);
    arcFx(ix, iy, vx >= 0 ? 1 : -1, 50, '#fff', -1.3, 1.3, 10, 0, .2);
    shake = Math.max(shake, Math.min(24, d * .7 + Math.hypot(kx, ky) / 180));
    hitstop = Math.max(hitstop, Math.min(.13, .025 + d * .0035));
    if (big) { flashA = Math.max(flashA, .25); flashCol = '#fff'; }
    snd(big ? 90 : 150, .16, 'sawtooth', .09, .35);
  }
  return true;
}
function boxHit(p, o, box, sc) {
  sc = sc || 1;
  const bx = p.x + p.face * box[0], by = p.y - p.h / 2 + box[1], bw = box[2] * sc, bh = box[3] * sc;
  return o.x - o.w / 2 < bx + bw / 2 && o.x + o.w / 2 > bx - bw / 2 && o.y - o.h < by + bh / 2 && o.y > by - bh / 2;
}

// ---- abilities ----
function newAct(m) {
  return { m, t: 0, hitT: 0, conn: false, hits: 0, chain: m.chain || 0, fins: [], shots: m.shots ? m.shots.map(() => false) : null, got: false, gt: 0, done: false, trig: false, rt: 0, lunI: -1, dir: null, diving: false, arcDone: false, victim: null };
}
function cast(p, o, j) {
  let m = CH[p.ch].moves[j];
  if (!p.onGround && m.air) m = Object.assign({}, m, m.air);
  if (Math.abs(o.x - p.x) > 8) p.face = o.x > p.x ? 1 : -1;
  if (m.charges) {
    const k = p.ch + '_' + j, left = (p.chg[k] === undefined ? m.charges : p.chg[k]) - 1;
    if (left > 0) { p.chg[k] = left; p.cds[p.ch][j] = .8; } else { delete p.chg[k]; p.cds[p.ch][j] = m.cd * cdMul; }
  } else p.cds[p.ch][j] = m.cd * cdMul;
  p.combat = 5; p.glow = .5;
  p.act = newAct(m);
  txt(p.x, p.y - p.h - 34, m.name, CH[p.ch].aura, 17, 1.1); snd(520, .12, 'sine', .05, 2);
  ring(p.x, cy(p), CH[p.ch].aura, 10, 70, .3, 5);
}
// follow-up move that replaces the current one (on hit / on miss)
function startSub(p, sub) {
  const m = Object.assign({ kind: 'melee', an: 'punch', end: .8, name: '', cd: 0 }, sub);
  p.act = newAct(m); p.glow = .6; p.vanish = 0;
}
function meleeFx(p, m) {
  const ch = CH[p.ch], x = p.x + p.face * 30, y = cy(p) - 6;
  if (m.big) { arcFx(p.x + p.face * 40, y, p.face, 200, ch.aura, -1.5, 1.2, 30, 0, .35); arcFx(p.x + p.face * 40, y, p.face, 150, '#fff', -1.5, 1.2, 18, 0, .3); streaks(p.x + p.face * 150, y, ch.aura, 14, 1100, p.face); }
  else if (m.radius) {
    const R = m.radius, col = ch.prop === 'sword' ? '#aef0ff' : ch.aura, rot0 = rnd(0, TAU);
    arcFx(p.x, y, 1, R * .55, col, rot0, rot0 + TAU * .85, 16, 0, .28); arcFx(p.x, y, 1, R * .85, '#fff', rot0 + 1, rot0 + 1 + TAU * .8, 10, 0, .26);
    for (let k = 0; k < 3; k++) { const an = rnd(0, TAU), r1 = R * rnd(.5, 1); beam(p.x - Math.cos(an) * r1, y - Math.sin(an) * r1, p.x + Math.cos(an) * r1, y + Math.sin(an) * r1, col, 4, .14); }
    sparks(p.x + rnd(-R, R) * .6, y + rnd(-R, R) * .4, '#fff', 5, 300, .25, 2.5);
  }
  else if (m.spin) { arcFx(p.x, y, 1, 70, ch.aura, 0, TAU * .9, 14, 0, .3); arcFx(p.x, y, 1, 95, ch.prop === 'sword' ? '#aef0ff' : '#fff', 1, TAU * .8, 8, 0, .25); }
  else if (m.an === 'swing') arcFx(x, y, p.face, 100, ch.prop === 'sword' ? '#aef0ff' : ch.aura, -1.5, .9, 16, 0, .22);
  else if (m.an === 'upper') arcFx(x, y + 20, p.face, 80, ch.aura, 1.2, -1.6, 14, 0, .22);
  else if (m.an === 'kick' || m.an === 'krapid') arcFx(x, y + 10, p.face, 85, ch.aura, -.9, .7, 14, 0, .22);
  else streaks(x + p.face * 40, y, ch.aura, 5, 700, p.face);
  if (m.ground) { ring(p.x + p.face * 60, p.y, '#fff', 6, 130, .35, 8); dust(p.x + p.face * 60, p.y, 12); shake = Math.max(shake, 10); }
  if (m.muzzle) { p.muzzle = .1; sparks(p.x + p.face * 60, y, '#ffd27a', 12, 600, .25, 3); snd(200, .1, 'sawtooth', .1, .3); }
  snd(380, .08, 'triangle', .04, .5);
}
function updAct(p, o, dt) {
  const a = p.act, m = a.m; a.t += dt; const t = a.t;
  // lunge / movement phases
  if (m.lun && !a.got) {
    let on = false;
    for (let i = 0; i < m.lun.length; i++) {
      const L = m.lun[i];
      if (t >= L.a && t < L.b) {
        on = true;
        if (a.lunI !== i) { a.lunI = i; if (L.aim || L.aimx) p.face = o.x >= p.x ? 1 : -1; if (m.jet) { sparks(p.x, p.y - 10, '#ffb02e', 14, 500, .4, 4); snd(300, .3, 'sawtooth', .05, 2); } }
        let vx, vy;
        if (L.aim) {
          const dx = o.x - p.x, dy = cy(o) - cy(p), d = Math.hypot(dx, dy) || 1, sp = Math.min(L.aim, d / dt);
          vx = dx / d * sp; vy = dy / d * sp;
        } else if (L.aimx) {
          const dx = o.x - p.x, gap = (p.w + o.w) / 2 + 14, sp = clamp(Math.abs(dx) - gap, 0, L.aimx * dt) / dt;
          vx = Math.sign(dx || p.face) * sp; vy = L.vy;
        } else { vx = (L.vx || 0) * p.face; vy = L.vy; }
        p.vx = vx; if (vy !== undefined) p.vy = vy;
        if (L.ng) p.ng = true;
        const len = Math.hypot(p.vx, p.vy) || 1; a.dir = [p.vx * p.face / len, p.vy / len]; a.diving = !!m.dive && (len > 700);
        if (m.vanish) p.vanish = 1;
        p.ghT -= dt; if (p.ghT <= 0 && Math.hypot(p.vx, p.vy) > 800) { ghost(p); p.ghT = .035; }
      }
    }
    if (!on) { a.diving = false; if (m.vanish) p.vanish = Math.max(0, p.vanish - dt * 8); if (m.stop && a.lunI >= 0 && !a.stopped) { a.stopped = true; p.vx = 0; } }
  }
  if (m.kind === 'melee') {
    if (m.tp !== undefined && !a.tpDone && t >= m.tp) {
      a.tpDone = true; ghost(p); p.face = o.x >= p.x ? 1 : -1; sparks(p.x, cy(p), CH[p.ch].aura, 14, 500, .4, 4);
      p.x = o.x - p.face * 45; p.y = Math.max(p.h + 10, Math.min(p.y, o.y - o.h - 30)); p.vx = p.vy = 0; fixOverlap(p); p.vanish = 0; ghost(p);
    }
    if (m.win && t >= m.win[0] && t <= m.win[1]) {
      if (!a.arcDone) { a.arcDone = true; meleeFx(p, m); }
      if (m.ctrl) {
        const c = CTRL[p.i]; let ax = (down.has(c.r) ? 1 : 0) - (down.has(c.l) ? 1 : 0), ay = (down.has(c.d) ? 1 : 0) - (down.has(c.u) ? 1 : 0);
        if (!ax && !ay) ax = p.face; const l = Math.hypot(ax, ay);
        p.vx = ax / l * m.ctrl; p.vy = ay / l * m.ctrl; p.ng = true; if (ax) p.face = ax > 0 ? 1 : -1; p.glow = .5;
        p.ghT -= dt; if (p.ghT <= 0) { ghost(p); p.ghT = .04; }
      }
      if (m.follow) {
        const dx = o.x - p.x, gap = (p.w + o.w) / 2 + 12; p.face = dx >= 0 ? 1 : -1;
        p.vx = clamp((Math.abs(dx) - gap) * Math.sign(dx) * 9, -900, 900); p.ng = true;
        p.vy = m.fy ? clamp((cy(o) - cy(p)) * 9, -1000, 1000) : 0;
        if (Math.floor(t / m.rehit) % 2 === 0) { p.glow = .35; }
      }
      a.hitT -= dt;
      if (a.hitT <= 0 && !(a.conn && !m.rehit) && boxHit(p, o, m.box)) {
        const r = hit(p, o, m.hit);
        if (r === 'counter') { a.hitT = 99; a.conn = false; return; }
        if (r) {
          const first = !a.conn;
          a.conn = true; a.hits++; a.hitT = m.rehit || 99;
          if (m.arcEach && !first) meleeFx(p, m);
          if (first && m.onHit) { startSub(p, m.onHit); return; }
          if (m.chain && a.chain > 0) { a.chain--; a.t = m.chainT; a.conn = false; a.hitT = 0; a.lunI = -1; a.arcDone = false; }
        }
      }
    }
    if (m.slam && !a.slamDone && m.win && t >= m.win[0] + .04 && p.onGround) {
      a.slamDone = true; ring(p.x, p.y, CH[p.ch].aura, 10, 180, .4, 10); dust(p.x, p.y, 14); shake = Math.max(shake, 14); snd(90, .25, 'sawtooth', .1, .4);
      if (!a.conn && boxHit(p, o, m.box)) { const r = hit(p, o, m.hit); if (r && r !== 'counter') a.conn = true; }
      a.t = Math.max(a.t, m.win[1] + .01);
    }
    if (m.onMiss && !a.conn && !a.missDone && m.win && t > m.win[1] + .02) { a.missDone = true; startSub(p, m.onMiss); return; }
    if (m.fin && a.conn) {
      const fl = Array.isArray(m.fin) ? m.fin : [m.fin];
      fl.forEach((f, i) => {
        if (!a.fins[i] && t >= f.t) {
          a.fins[i] = true; if (f.jump) { p.vy = -800; p.vx = p.face * 100; p.onGround = false; }
          if (boxHit(p, o, m.box, f.jump ? 2.4 : 1.5)) { hit(p, o, f); meleeFx(p, { an: f.jump ? 'kick' : 'upper' }); }
        }
      });
    }
  } else if (m.kind === 'grab') {
    if (!a.done && t >= m.st) { a.done = true; tryGrab(p, o, a); if (p.act !== a) return; }
    if (a.got) holdUpdate(p, a, dt);
  } else if (m.kind === 'burst') {
    if (!a.done && t < m.st && t > .05) { p.glow = .3 + t; if (Math.random() < .5) fx.push({ k: 'p', x: p.x + rnd(-60, 60), y: cy(p) + rnd(-60, 60), vx: 0, vy: 0, g: 0, drag: 0, life: .3, max: .3, s: 3, col: CH[p.ch].aura, add: 1, shrink: 1 }); }
    if (!a.done && t >= m.st) { a.done = true; doBurst(p, o, m, a); }
    if (m.then && a.conn && !a.thenDone && t >= m.then.t) { a.thenDone = true; spawnShot(p, o, Object.assign({ t: 0 }, m.then.shot)); }
  } else if (m.kind === 'proj') {
    if (m.charge && t < m.charge) { p.glow = .4; sparks(p.x + p.face * 40, cy(p), CH[p.ch].aura, 1, 120, .3, 4); }
    m.shots.forEach((s, i) => { if (!a.shots[i] && t >= s.t) { a.shots[i] = true; spawnShot(p, o, s); } });
  } else if (m.kind === 'zone') {
    if (!a.done && t >= m.st) {
      a.done = true; const z = m.z;
      zones.push({ x: p.x + p.face * 110, y: p.y, w: z.w, h: z.h, life: z.life, vx: z.vx * p.face, tickMax: z.tick, tick: 0, d: z.d, kx: z.kx, ky: z.ky, st: z.st, pull: z.pull, carry: z.carry, fin: z.fin, own: p });
      ring(p.x + p.face * 110, p.y, '#7dffb4', 10, 140, .4, 8); snd(200, .5, 'sawtooth', .05, 2);
    }
  } else if (m.kind === 'counter') {
    if (!a.trig) { p.glow = .35; if (t > m.win) { p.glow = 0; } }
    else {
      a.rt += dt; p.glow = .6;
      m.ret.hits.forEach((h, i) => { if (!a.rdone[i] && a.rt >= h.t) { a.rdone[i] = true; retalHit(p, a.src, h, i); } });
    }
  }
  if (!p.act) return;
  const endT = a.end !== undefined ? a.end : m.end;
  if (t >= endT) { p.act = null; p.vanish = 0; if (m.boost) { p.boost = m.boost; p.glow = .8; } }
}
function retalHit(p, o, h, i) {
  const a = p.act, rh = a.m.ret.hits;
  if (o.dead) return;
  if (a.side === undefined) a.side = p.x < o.x ? -1 : 1;
  const tp = h.tp || (i === 0 ? 'front' : null);
  if (tp) {
    const side = tp === 'front' ? a.side : -a.side, ox = p.x, oy = cy(p);
    ghost(p); p.x = o.x + side * ((o.w + p.w) / 2 + 22); p.y = o.y; p.vx = p.vy = 0; p.face = -side; fixOverlap(p);
    beam(ox, oy, p.x, cy(p), CH[p.ch].aura, 5, .15); ghost(p); sparks(p.x, cy(p), CH[p.ch].aura, 12, 500, .35, 4);
  }
  p.ng = true;
  if (h.d === 0) return;
  const last = i === rh.length - 1;
  const sp = Object.assign({ pierce: 1, fwd: 1, kx: 80, ky: -30, st: .35, soft: !last }, h);
  hit(p, o, sp);
  if (h.shot) {
    p.muzzle = .12; const gx = p.x + p.face * 40, gy = cy(p) - 6;
    beam(gx, gy, o.x, cy(o), '#ffe9a0', h.gun ? 9 : 4, .1); sparks(gx, gy, '#ffd27a', h.gun ? 22 : 8, 600, .25, 3); snd(h.gun ? 110 : 240, .1, 'sawtooth', .08, .3);
  } else arcFx(p.x + p.face * 30, cy(p), p.face, 90, CH[p.ch].aura, -1.4 + i * .3, 1.2, 14, 0, .2);
}
function tryGrab(p, o, a) {
  const m = a.m; let ok;
  if (m.mode === 'pull' || (m.mode === 'coffin' && !m.stone)) ok = Math.abs(o.x - p.x) <= m.range && Math.abs(cy(o) - cy(p)) <= m.rangeY;
  else ok = boxHit(p, o, m.reach);
  if (m.mode === 'pull') { beam(p.x, cy(p), o.x, cy(o), m.cloth ? '#b04bff' : '#7dffb4', m.cloth ? 5 : 8, .3); }
  if (m.stomp) { ring(p.x + p.face * 40, p.y, '#fff', 6, 130, .3, 8); dust(p.x + p.face * 40, p.y, 10); shake = Math.max(shake, 9); snd(90, .2, 'sawtooth', .09, .4); }
  if (ok && o.dead) ok = false;
  if (ok && o.inv > 0) { ok = false; txt(o.x, o.y - o.h - 10, 'DODGED', '#9dffb4', 16, .7); }
  if (ok && o.act && o.act.m.kind === 'counter' && !o.act.trig && o.act.t < o.act.m.win) { triggerCounter(o, p); return; }
  if (ok && o.held) ok = false;
  if (ok) {
    a.got = true; a.gt = 0; a.victim = o; o.held = p; cancelAct(o); o.vx = o.vy = 0; o.dashT = 0; a.ox = o.x; a.oy = o.y;
    a.hdone = m.hold.map(() => false); a.thrown = false; a.end = a.t + m.thr.t + .35; p.combat = o.combat = 5;
    if (m.mode === 'coffin') { o.coffin = m.thr.t; o.coffinGrow = 0; shake = 10; for (let i = 0; i < 12; i++) fx.push({ k: 'rock', x: o.x + rnd(-40, 40), y: o.y - rnd(0, 20), vx: rnd(-120, 120), vy: rnd(-420, -150), g: 900, drag: 0, rot: rnd(0, 6), s: rnd(4, 9), life: .8, max: .8 }); }
    txt(o.x, o.y - o.h - 12, 'GRABBED', '#fff', 18, .8); snd(180, .2, 'square', .06, .5); hitstop = Math.max(hitstop, .06);
  } else {
    a.end = a.t + .35; if (!o.inv) txt(p.x, p.y - p.h - 8, 'MISS', '#aaa', 14, .6);
    if (m.onMiss) { startSub(p, m.onMiss); return; }
    if (m.stone) {
      const gy = groundBelow(p);
      if (gy < H) {
        const sx = p.x + p.face * 150;
        blocks.push({ x: sx - 45, y: gy - 130, w: 90, h: 130, temp: 3, stone: 1 });
        for (let i = 0; i < 14; i++) fx.push({ k: 'rock', x: sx + rnd(-40, 40), y: gy - rnd(0, 20), vx: rnd(-150, 150), vy: rnd(-450, -150), g: 900, drag: 0, rot: rnd(0, 6), s: rnd(4, 9), life: .8, max: .8 });
        shake = Math.max(shake, 8); snd(80, .3, 'sawtooth', .1, .4);
      }
    }
  }
}
function doThrow(p, a, m) {
  const o = a.victim; a.thrown = true; o.held = null; o.coffin = 0; a.got = false;
  hit(p, o, Object.assign({ pierce: 1 }, m.thr));
  if (m.recoil) { p.vx = p.face * m.recoil[0]; p.vy = m.recoil[1]; p.onGround = false; }
  a.end = a.t + .4;
  if (m.mode === 'coffin') { for (let k = 0; k < 14; k++) fx.push({ k: 'rock', x: o.x + rnd(-30, 30), y: cy(o) + rnd(-30, 30), vx: rnd(-500, 500), vy: rnd(-600, -100), g: 1200, drag: 0, rot: rnd(0, 6), s: rnd(4, 10), life: .9, max: .9 }); }
}
function holdUpdate(p, a, dt) {
  const m = a.m, o = a.victim; a.gt += dt;
  o.stun = Math.max(o.stun, .25); o.vx = o.vy = 0;
  const frontX = p.x + p.face * ((p.w + o.w) / 2 + 6);
  if (m.mode === 'pull') {
    const k = ease(a.gt / m.pull); o.x = a.ox + (frontX - a.ox) * k; o.y = a.oy + (p.y - a.oy) * k;
    if (a.gt < m.pull + .1 || m.cloth) beam(p.x, cy(p), o.x, cy(o), m.cloth ? '#b04bff' : '#7dffb4', m.cloth ? 5 : 8, .05);
  } else if (m.mode === 'coffin') { o.x = a.ox; o.y = a.oy; o.coffinGrow = Math.min(1, a.gt / .35); if (Math.random() < .3) sparks(o.x, o.y - 10, '#b0aaa0', 2, 200, .4, 3); p.glow = .5; }
  else if (m.mode === 'carry') {
    const c = CTRL[p.i], ax = (down.has(c.r) ? 1 : 0) - (down.has(c.l) ? 1 : 0);
    if (a.cph === undefined) { a.cph = 1; a.cn = 0; a.cT = 0; p.vy = -1050; p.onGround = false; }
    a.cT += dt; p.vx = ax * 320; if (ax) p.face = ax;
    if (a.cph === 1 && (p.vy >= -60 || a.cT > .5)) { a.cph = 2; p.vy = 1900; }
    else if (a.cph === 2 && p.onGround) {
      a.cn++; hurt(p, o, m.carry.d); shake = Math.max(shake, 14); hitstop = Math.max(hitstop, .06); ring(p.x, p.y, CH[p.ch].aura, 8, 150, .35, 8); dust(p.x, p.y, 14); sparks(o.x, o.y - 20, '#fff4c0', 12, 500, .3, 3); snd(90, .2, 'sawtooth', .1, .4);
      if (a.cn >= m.carry.jumps || o.dead) { doThrow(p, a, m); return; }
      a.cph = 1; a.cT = 0; p.vy = -1050; p.onGround = false;
    }
    if (a.gt > 6) { doThrow(p, a, m); return; }
    o.x = p.x + p.face * ((p.w + o.w) / 2 + 4); o.y = p.y; fixOverlap(o);
    return;
  }
  else { o.x = frontX; o.y = p.y - (m.bob ? 90 * Math.sin(Math.PI * ((a.gt % m.bob) / m.bob)) : 0); }
  if (m.mode !== 'coffin') p.vx = m.drag ? p.face * m.drag : 0;
  fixOverlap(o);
  m.hold.forEach((h, i) => {
    if (!a.hdone[i] && a.gt >= h.t) {
      a.hdone[i] = true; hurt(p, o, h.d); shake = Math.max(shake, 8); hitstop = Math.max(hitstop, .04);
      sparks(o.x, cy(o), '#fff4c0', 10, 450, .3, 3); ring(o.x, cy(o), '#fff', 6, 70, .22, 6); snd(130, .1, 'sawtooth', .07, .5);
      if (m.mode === 'coffin') for (let k = 0; k < 5; k++) fx.push({ k: 'rock', x: o.x + rnd(-20, 20), y: cy(o), vx: rnd(-200, 200), vy: rnd(-300, -50), g: 900, drag: 0, rot: rnd(0, 6), s: rnd(3, 6), life: .6, max: .6 });
    }
  });
  if (!a.thrown && a.gt >= m.thr.t) doThrow(p, a, m);
}
function doBurst(p, o, m, a) {
  const x = p.x, y = m.down ? p.y - 12 : cy(p), col = CH[p.ch].aura;
  if (!m.front) { ring(x, y, col, 10, m.r, .45, 14); ring(x, y, '#fff', 6, m.r * .7, .35, 8); sparks(x, y, col, 30, 700, .6, 4); }
  shake = Math.max(shake, 14); snd(110, .4, 'sawtooth', .1, .3);
  if (m.ground) {
    shake = 22;
    if (m.front) { for (let i = 0; i < 6; i++) { const fx0 = p.x + p.face * (40 + i * m.r / 6); dust(fx0, p.y, 4); ring(fx0, p.y - 4, '#fff', 4, 40 + i * 6, .25 + i * .04, 5); } streaks(p.x + p.face * 80, p.y - 8, '#fff', 20, 1500, p.face); sparks(p.x + p.face * 60, p.y - 10, col, 20, 700, .5, 4); }
    else { dust(x, p.y, 22); streaks(x, p.y - 6, '#fff', 14, 1100, 1); streaks(x, p.y - 6, '#fff', 14, 1100, -1); }
  }
  if (m.front) { for (let i = 0; i < 4; i++) arcFx(p.x + p.face * (30 + i * 30), y, p.face, 70 + i * 40, col, -1.1, 1.1, 14 - i * 2, 0, .35); streaks(p.x + p.face * 120, y, col, 20, 1600, p.face); }
  const dx = o.x - x, dy = cy(o) - y, d = Math.hypot(dx, dy);
  if (!o.dead && d <= m.r + Math.max(o.w, o.h) * .3 && (!m.front || dx * p.face > 0)) {
    const sp = Object.assign({ from: { x, y } }, m.hit);
    if (m.falloff) sp.d = Math.max(6, sp.d * Math.max(.25, 1 - .75 * d / m.r));
    const r = hit(p, o, sp);
    if (r && r !== 'counter') { a.conn = true; if (m.liftSelf) { p.vy = m.liftSelf; p.onGround = false; } }
  }
}
const SHOTCOL = { kunai: '#cdd6ff', bullet: '#ffd27a', shuriken: '#ff9a3a', bomb: '#ff5a3a', plasma: '#ff7ad9', flame: '#ff8a2a', spider: '#9fb0c8' };
function spawnShot(p, o, s) {
  const n = s.n || 1, ox = p.x + p.face * (p.w / 2 + 10), oy = s.crawl ? p.y - 10 : p.y - p.h * .62, tx = o.x, ty = cy(o);
  for (let i = 0; i < n; i++) {
    let vx, vy; const gr = s.g || 0;
    if (s.crawl) { vx = p.face * s.spd; vy = 0; }
    else if (s.lobT) { const T = s.lobT; vx = (tx - ox) / T; vy = (ty - oy) / T - .5 * gr * T; }
    else {
      let ang = Math.atan2(ty - oy, tx - ox);
      if ((Math.cos(ang) > 0 ? 1 : -1) !== p.face) ang = p.face > 0 ? 0 : Math.PI;
      if (s.down) { const lim = p.face > 0 ? .9 : Math.PI - .9; ang = p.face > 0 ? Math.max(ang, .6) : Math.min(ang, Math.PI - .6); if (Math.abs(ang) < .5) ang = lim; }
      ang += rad((n > 1 ? (i - (n - 1) / 2) * (s.spread / (n - 1)) : 0) + (s.jit ? rnd(-s.jit, s.jit) : 0));
      vx = Math.cos(ang) * s.spd; vy = Math.sin(ang) * s.spd;
    }
    const col = SHOTCOL[s.sty] || CH[p.ch].aura;
    projs.push({ x: ox, y: oy, vx, vy, g: gr, r: s.r, own: p, d: s.d, kx: s.kx, ky: s.ky, st: s.st, life: s.life, exp: s.exp || 0, sty: s.sty, col, col2: CH[p.ch].aura, trail: [], spin: 0, crawl: !!s.crawl, walk: 0 });
  }
  if (s.sty === 'bullet') { p.muzzle = .08; snd(240, .06, 'sawtooth', .06, .3); } else snd(700, .15, 'triangle', .05, .4);
  sparks(ox, oy, CH[p.ch].aura, 6, 300, .25, 3);
}
function explode(q, o) {
  q.boom = true;
  ring(q.x, q.y, q.col, 6, q.exp * 1.2, .35, 12); ring(q.x, q.y, '#fff', 4, q.exp * .8, .25, 6); sparks(q.x, q.y, q.col, 22, 600, .5, 4); sparks(q.x, q.y, '#fff', 8, 400, .3, 3);
  shake = Math.max(shake, 10 + q.exp / 15); snd(100, .3, 'sawtooth', .09, .3);
  const rx = clamp(q.x, o.x - o.w / 2, o.x + o.w / 2), ry = clamp(q.y, o.y - o.h, o.y);
  if (!o.dead && Math.hypot(q.x - rx, q.y - ry) <= q.exp) hit(q.own, o, { d: q.d, kx: q.kx, ky: q.ky, st: q.st, rad: 1, from: { x: q.x, y: q.y + 10 } });
}
function updProj(dt) {
  for (const q of projs) {
    q.life -= dt; q.spin += dt * 20;
    const o = P[1 - q.own.i]; let dead = false;
    if (q.crawl) {
      const py = q.y; q.vy += 2400 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.walk += dt * 14;
      for (const b of blocks.concat(plats)) if (q.x > b.x && q.x < b.x + b.w && q.y >= b.y && py <= b.y + 14 && q.vy >= 0) { q.y = b.y; q.vy = 0; }
      for (const b of blocks) if (q.x > b.x - 4 && q.x < b.x + b.w + 4 && q.y - 6 > b.y && q.y - q.r < b.y + b.h) dead = true;
      if (!o.dead && Math.abs(o.x - q.x) < 80 && Math.abs(cy(o) - q.y) < 110) { explode(q, o); dead = true; }
    } else {
      q.vy += (q.g || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      for (const b of blocks) if (q.x > b.x - q.r * .3 && q.x < b.x + b.w + q.r * .3 && q.y > b.y - q.r * .3 && q.y < b.y + b.h + q.r * .3) { dead = true; break; }
      if (!dead && !o.dead) {
        const rx = clamp(q.x, o.x - o.w / 2, o.x + o.w / 2), ry = clamp(q.y, o.y - o.h, o.y);
        if (Math.hypot(q.x - rx, q.y - ry) <= q.r + 2) {
          if (q.exp) { explode(q, o); dead = true; }
          else { const r = hit(q.own, o, { d: q.d, kx: q.kx, ky: q.ky, st: q.st, dirx: Math.sign(q.vx) || 1, soft: q.d < 8 }); if (r) dead = true; }
        }
      }
    }
    q.trail.push([q.x, q.y]); if (q.trail.length > 8) q.trail.shift();
    if (!dead && q.life <= 0) dead = true;
    if (q.x < -200 || q.x > W + 200 || q.y > H + 200 || q.y < -400) dead = true;
    if (dead) q.dead = true;
  }
  for (const q of projs) if (q.dead && q.exp && !q.boom) explode(q, P[1 - q.own.i]);
  projs = projs.filter(q => !q.dead);
}
function updZones(dt) {
  for (const z of zones) {
    z.life -= dt; z.x += z.vx * dt; z.tick -= dt;
    for (const b of blocks) if (z.x > b.x && z.x < b.x + b.w && z.y > b.y && z.y - 20 < b.y + b.h) { z.vx = -z.vx; z.x += z.vx * dt * 2; }
    const o = P[1 - z.own.i];
    const inside = !o.dead && Math.abs(o.x - z.x) < z.w / 2 + o.w / 2 && o.y > z.y - z.h && o.y - o.h < z.y;
    if (Math.random() < .5) fx.push({ k: 'p', x: z.x + rnd(-z.w / 3, z.w / 3), y: z.y - rnd(0, z.h), vx: rnd(-200, 200), vy: rnd(-80, 80), g: 0, drag: 1, life: .4, max: .4, s: 3, col: '#7dffb4', add: 1, shrink: 1 });
    if (inside) {
      if (z.carry) o.x += z.vx * dt;
      if (Math.abs(z.x - o.x) > 6) o.x += Math.sign(z.x - o.x) * z.pull * dt;
      if (z.tick <= 0) { z.tick = z.tickMax; hit(z.own, o, { d: z.d, kx: 0, ky: z.ky, st: z.st, dirx: 0, soft: 1, nosnd: 1 }); o.rag = false; }
    }
    if (z.life <= 0) {
      ring(z.x, z.y - 20, '#7dffb4', 10, 180, .4, 10);
      if (inside) { const f = z.fin || { d: 8, kx: 900, ky: -800, st: .7 }; hit(z.own, o, Object.assign({ dirx: Math.sign(z.vx) || z.own.face }, f)); }
      z.dead = true; snd(140, .3, 'sawtooth', .06, .5);
    }
  }
  zones = zones.filter(z => !z.dead);
}

// ---- player update ----
function trySwitch(p, back) {
  if (p.combat > 0 || p.act || p.stun > 0 || p.held) { txt(p.x, p.y - p.h - 14, 'LOCKED', '#ff9a8a', 16, .7); snd(150, .1, 'square', .04); return; }
  setChar(p, (p.ch + (back ? CH.length - 1 : 1)) % CH.length);
  p.glow = .8; p.flashT = .25; ring(p.x, cy(p), CH[p.ch].aura, 10, 90, .4, 8); sparks(p.x, cy(p), CH[p.ch].aura, 18, 400, .5, 4);
  txt(p.x, p.y - p.h - 14, CH[p.ch].name, CH[p.ch].aura, 20, 1.1); snd(660, .15, 'sine', .05, 1.6);
  const o = P[1 - p.i]; if (p.y - p.h < 0) p.y = p.h; fixOverlap(p);
}
function updPlayer(p, o, dt) {
  const c = CTRL[p.i], fight = state === 'fight';
  p.t += dt;
  for (const k of TIMERS) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
  for (const arr of p.cds) for (let j = 0; j < 4; j++) if (arr[j] > 0) arr[j] = Math.max(0, arr[j] - dt);
  p.hpLag = p.hpLag > p.hp ? Math.max(p.hp, p.hpLag - 40 * dt) : p.hp;
  if (p.stun > 0) { p.stun -= dt; if (p.stun <= 0) { p.stun = 0; p.tough = .45; } }
  p.ng = false;
  const alive = !p.dead;
  if (p.held) { p.vx = p.vy = 0; fixOverlap(p); envCheck(p, dt); p.runT += 0; return; }
  const L = down.has(c.l), R = down.has(c.r), D = down.has(c.d), ax = (R ? 1 : 0) - (L ? 1 : 0);
  if (alive && (state === 'count' || fight) && pressed.has(c.sw)) trySwitch(p, D);
  const ctl = fight && alive && p.stun <= 0;
  if (p.onGround) p.coy = .08;
  if (!ctl) p.dashT = 0;
  if (ctl) {
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dashDir * 1100; p.vy *= .8; p.ng = true; p.ghT -= dt; if (p.ghT <= 0) { ghost(p); p.ghT = .03; } }
    else if (!p.act) {
      const spd = (p.inW ? 200 : 340) * (p.boost > 0 ? 1.8 : 1), tgt = ax * spd, acc = p.onGround ? 3800 : 2200;
      if (Math.abs(p.vx) > spd && Math.sign(p.vx) === ax) p.vx = approach(p.vx, tgt, 900 * dt); else p.vx = approach(p.vx, tgt, acc * dt);
      if (ax) p.face = ax;
      if (pressed.has(c.dash) && p.dashCd <= 0) {
        p.dashDir = ax || p.face; p.face = p.dashDir; p.dashT = .16; p.dashCd = 1.2; p.inv = .14; p.vx = p.dashDir * 1100; ghost(p); p.ghT = .03;
        dust(p.x, p.y, 6); streaks(p.x - p.dashDir * 20, cy(p), '#fff', 6, 700, -p.dashDir); snd(800, .1, 'triangle', .04, .3);
      } else {
        if (pressed.has(c.u)) {
          if (p.inW) { p.vy = -560; if (p.vy > -300) p.vy = -560; }
          else if (p.onGround || p.coy > 0) { p.vy = -860; p.onGround = false; p.coy = 0; dust(p.x, p.y, 5); snd(420, .08, 'sine', .03, 1.5); }
          else if (p.wallDir) { p.vy = -840; p.vx = -p.wallDir * 620; p.face = -p.wallDir; p.aj = 1; p.wallDir = 0; sparks(p.x, cy(p), '#fff', 8, 300, .3, 3); snd(500, .08, 'sine', .03, 1.5); }
          else if (p.aj > 0) { p.aj--; p.vy = -780; ring(p.x, p.y - 4, '#fff', 4, 34, .25, 3); snd(520, .08, 'sine', .03, 1.5); }
        }
        if (p.inW && down.has(c.u)) p.vy = Math.max(p.vy - 3200 * dt, -420);
        if (D && p.onGround && pressed.has(c.d)) p.dropT = .22;
        if (D && !p.onGround && !p.inW) p.vy += 2400 * dt;
        if (p.wallDir && !p.onGround && p.vy > 130 && ax === p.wallDir) { p.vy = 130; if (Math.random() < .3) sparks(p.x + p.wallDir * p.w / 2, p.y - p.h * .6, '#fff', 1, 120, .3, 2); }
        for (let j = 0; j < 4; j++) if (pressed.has(c.ab[j]) && p.cds[p.ch][j] <= 0 && !p.act) { cast(p, o, j); break; }
      }
    } else p.vx = approach(p.vx, 0, (p.onGround ? 2400 : 150) * dt);
    if (p.act) updAct(p, o, dt);
  } else if (alive && p.act && fight) {
    // acting while stunned can't happen; safety
    cancelAct(p);
  } else {
    p.vx = approach(p.vx, 0, (p.onGround ? 700 : 50) * dt);
    if (!fight && state === 'count') p.vx = 0;
  }
  // gravity
  let grav = 2400; if (p.inW) grav = 700; if (p.ng) grav = 0;
  p.vy = clamp(p.vy + grav * dt, -2800, 2400); p.vx = clamp(p.vx, -3200, 3200);
  if (p.inW) { p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2.2 * dt); }
  physics(p, dt);
  if (p.rag && p.onGround && p.stun <= 0 && !p.dead) p.rag = false;
  if (p.stun > 0 || p.rag) { if (!p.onGround) p.spin += (p.vx >= 0 ? 1 : -1) * 9 * dt; else p.spin *= Math.pow(.001, dt); } else p.spin = 0;
  p.runT += Math.abs(p.vx) * dt * .022;
  envCheck(p, dt);
}
function envCheck(p, dt) {
  if (p.dead) return;
  if (p.y - p.h > H + 140 || p.x < -300 || p.x > W + 300) { kill(p, 'fall'); return; }
  for (const l of lavas) if (rectHit(p, l, 0) && p.y > l.y + 6) { kill(p, 'lava'); return; }
  for (const s of spk) if (rectHit(p, s, 5) && p.spkCd <= 0) {
    p.spkCd = .9; cancelAct(p); p.dashT = 0; p.stun = Math.max(p.stun, .35); p.vy = s.dir === 'u' ? -760 : 500; p.vx = ((p.x - (s.x + s.w / 2)) >= 0 ? 1 : -1) * 350; p.rag = true; p.onGround = false;
    p.flashT = .2; sparks(p.x, cy(p), '#ff5a5a', 14, 500, .4, 3); txt(p.x, p.y - p.h - 4, '14', '#ff7a7a', 18, .6); snd(200, .15, 'square', .08, .4); shake = Math.max(shake, 8);
    p.hp -= 14; p.combat = Math.max(p.combat, 2); if (p.hp <= 0) { kill(p, 'hp'); return; }
  }
  pads.forEach((pd, i) => {
    if (p.padCd <= 0 && rectHit(p, pd, 0) && p.y <= pd.y + pd.h + 12) {
      p.padCd = .35; p.vy = pd.vy; if (pd.vx) p.vx = pd.vx; p.aj = 1; p.onGround = false; p.dashT = 0; padSq[i] = 1;
      ring(pd.x + pd.w / 2, pd.y + pd.h, '#4dffb0', 6, 70, .35, 6); sparks(p.x, p.y, '#4dffb0', 12, 400, .4, 3); snd(300, .25, 'sine', .07, 3); p.face = pd.vx ? Math.sign(pd.vx) : p.face;
    }
  });
  const was = p.inW; p.inW = false;
  for (const w of waters) if (p.x > w.x && p.x < w.x + w.w && cy(p) > w.y && cy(p) < w.y + w.h) {
    p.inW = true;
    if (p.y - p.h * .9 > w.y) { p.drown += dt; if (Math.random() < .25) fx.push({ k: 'p', x: p.x + rnd(-8, 8), y: p.y - p.h + rnd(0, 10), vx: rnd(-10, 10), vy: -90, g: -50, drag: 1, life: .8, max: .8, s: rnd(2, 4), col: 'rgba(200,240,255,.7)' }); }
    else p.drown = Math.max(0, p.drown - dt * 2);
    if (p.drown > 3.5) { p.hp -= 22 * dt; p.flashT = Math.max(p.flashT, .05); if (p.hp <= 0) kill(p, 'hp'); }
    if (!was) { for (let i = 0; i < 14; i++) fx.push({ k: 'p', x: p.x + rnd(-14, 14), y: w.y, vx: rnd(-120, 120), vy: rnd(-380, -120), g: 900, drag: .5, life: .6, max: .6, s: rnd(2, 5), col: 'rgba(210,240,255,.8)' }); snd(220, .2, 'sine', .05, .5); }
  }
  if (!p.inW) { if (was) for (let i = 0; i < 10; i++) fx.push({ k: 'p', x: p.x + rnd(-14, 14), y: p.y - p.h * .5, vx: rnd(-100, 100), vy: rnd(-300, -80), g: 900, drag: .5, life: .5, max: .5, s: rnd(2, 4), col: 'rgba(210,240,255,.8)' }); p.drown = Math.max(0, p.drown - dt * 3); }
}

// ---- round flow ----
function endCheck() {
  if (state !== 'fight') return;
  const d0 = P[0].dead, d1 = P[1].dead;
  let done = d0 || d1;
  if (roundT <= 0 && !done) { winner = P[0].hp === P[1].hp ? -1 : P[0].hp > P[1].hp ? 0 : 1; done = true; }
  else if (done) winner = d0 && d1 ? -1 : d0 ? 1 : 0;
  if (!done) return;
  if (winner >= 0) wins[winner]++;
  state = 'ko'; stateT = 0; timeScale = .35; snd(60, .8, 'sawtooth', .1, .4);
  if (wins[0] >= 3 || wins[1] >= 3) matchWinner = wins[0] >= 3 ? 0 : 1; else matchWinner = -1;
}
function step(dt) {
  clock += dt;
  if (state === 'lobby') { lobbyInput(); return; }
  if (pressed.has('Escape')) { state = 'lobby'; pressed.clear(); return; }
  if (state === 'over') { if (pressed.has('Enter') || pressed.has('Space')) { state = 'lobby'; pressed.clear(); } updFx(dt); return; }
  if (hitstop > 0) { hitstop -= dt; updFx(dt * .1); return; }
  stateT += dt;
  const sdt = dt * timeScale;
  if (state === 'count' && stateT > 2.2) { state = 'fight'; stateT = 0; }
  if (state === 'ko') {
    if (stateT > .9) timeScale = 1;
    if (stateT > 3.2) { if (matchWinner >= 0) { state = 'over'; stateT = 0; } else { round++; setupRound(); } return; }
  }
  if (state === 'fight') {
    roundT -= sdt;
    for (const s of script) if (!s.done && stateT >= s.t) { s.done = true; cast(P[s.i], P[1 - s.i], s.j); }
  }
  for (let i = 0; i < 2; i++) updPlayer(P[i], P[1 - i], sdt);
  const a = P[0], b = P[1];
  if (!a.dead && !b.dead && !a.held && !b.held && !a.act && !b.act && a.stun <= 0 && b.stun <= 0) {
    const ov = (a.w + b.w) / 2 * .8 - Math.abs(b.x - a.x);
    if (ov > 0 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 * .7) { const pu = Math.min(ov, 260 * sdt) / 2 * (b.x >= a.x ? 1 : -1); a.x -= pu; b.x += pu; }
  }
  for (const b of blocks) if (b.temp !== undefined && (b.temp -= sdt) <= 0) { b.dead = true; for (let i = 0; i < 12; i++) fx.push({ k: 'rock', x: b.x + rnd(0, b.w), y: b.y + rnd(0, b.h), vx: rnd(-200, 200), vy: rnd(-400, -50), g: 1000, drag: 0, rot: rnd(0, 6), s: rnd(4, 9), life: .8, max: .8 }); }
  if (blocks.some(b => b.dead)) blocks = blocks.filter(b => !b.dead);
  updProj(sdt); updZones(sdt); updFx(sdt);
  for (let i = 0; i < padSq.length; i++) padSq[i] = Math.max(0, padSq[i] - dt * 4);
  shake = Math.max(0, shake - dt * 60); flashA = Math.max(0, flashA - dt * 2.2);
  endCheck();
}
function updFx(dt) {
  for (const f of fx) {
    f.life -= dt;
    if (f.k === 'p' || f.k === 'rock') { f.vy += (f.g || 0) * dt; const dr = Math.exp(-(f.drag || 0) * dt); f.vx *= dr; f.x += f.vx * dt; f.y += f.vy * dt; if (f.rot !== undefined) f.rot += dt * 8; }
    else if (f.k === 'txt') f.y -= 40 * dt;
  }
  fx = fx.filter(f => f.life > 0); if (fx.length > 900) fx.splice(0, fx.length - 900);
  for (const gh of ghosts) gh.gl -= dt; ghosts = ghosts.filter(gh => gh.gl > 0);
  if (M.deco && M.deco.embers && state !== 'lobby' && Math.random() < .5) fx.push({ k: 'p', x: rnd(0, W), y: H + 5, vx: rnd(-20, 40), vy: rnd(-120, -40), g: 0, drag: 0, life: 4, max: 4, s: rnd(1.5, 3), col: Math.random() < .5 ? '#ff9a3a' : '#ffd35a', add: 1 });
}

// ---- lobby ----
function lobbyInput() {
  const n = CH.length;
  if (pressed.has('KeyA')) sel[0] = (sel[0] + n - 1) % n;
  if (pressed.has('KeyD')) sel[0] = (sel[0] + 1) % n;
  if (pressed.has('ArrowLeft')) sel[1] = (sel[1] + n - 1) % n;
  if (pressed.has('ArrowRight')) sel[1] = (sel[1] + 1) % n;
  if (pressed.has('KeyW') || pressed.has('ArrowUp')) mapIdx = (mapIdx + MAPS.length - 1) % MAPS.length;
  if (pressed.has('KeyS') || pressed.has('ArrowDown')) mapIdx = (mapIdx + 1) % MAPS.length;
  if (pressed.has('KeyC')) cdMode ^= 1;
  if (pressed.has('Enter') || pressed.has('Space')) startMatch();
}
cv.addEventListener('mousedown', e => {
  if (state !== 'lobby') return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  if (y > 100 && y < 360 && x > W / 2 - 200 && x < W / 2 + 200) mapIdx = (mapIdx + (x < W / 2 ? MAPS.length - 1 : 1)) % MAPS.length;
  const cw = 100, rx = W / 2 - cw * CH.length / 2;
  if (y > 596 && y < 690 && x >= rx && x < rx + cw * CH.length) sel[e.shiftKey || e.button === 2 ? 1 : 0] = Math.floor((x - rx) / cw);
});
cv.addEventListener('contextmenu', e => e.preventDefault());

// ---- render ----
function groundBelow(p) {
  let best = H + 200;
  for (const b of blocks) if (p.x > b.x && p.x < b.x + b.w && b.y >= p.y - 6 && b.y < best) best = b.y;
  for (const b of plats) if (p.x > b.x && p.x < b.x + b.w && b.y >= p.y - 6 && b.y < best) best = b.y;
  return best;
}
function render() {
  const c = g; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
  if (state === 'lobby') { drawLobby(c, clock); return; }
  c.save();
  if (shake > .5) c.translate(rnd(-shake, shake), rnd(-shake, shake));
  drawMapFull(c, M, clock, padSq);
  for (const b of blocks) if (b.stone) drawStone(c, b, clock);
  for (const z of zones) drawZone(c, z, clock);
  for (const gh of ghosts) { c.save(); c.globalAlpha = (gh.gl / gh.gmax) * .4; drawChar(c, gh, 1); c.restore(); }
  for (const p of P) {
    if (!p.vis) continue;
    const gy = groundBelow(p), dist = gy - p.y;
    if (dist < 400) { c.fillStyle = `rgba(0,0,0,${.35 * (1 - dist / 400)})`; c.beginPath(); c.ellipse(p.x, gy + 1, p.w * (.7 - dist / 1200), 5, 0, 0, TAU); c.fill(); }
    if (p.coffin > 0) drawCoffin(c, p, clock);
    drawChar(c, p);
    if (!p.dead && state !== 'over') {
      c.fillStyle = PCOL[p.i]; c.beginPath(); const tx = p.x, ty = p.y - p.h - 14 - (p.hover ? 12 : 0);
      c.moveTo(tx - 7, ty - 10); c.lineTo(tx + 7, ty - 10); c.lineTo(tx, ty); c.closePath(); c.fill();
    }
  }
  for (const q of projs) drawProj(c, q);
  drawFx(c);
  for (const w of waters) drawWater(c, w, clock);
  // offscreen markers
  for (const p of P) if (!p.dead && (p.x < 0 || p.x > W || p.y - p.h > H || p.y < 0)) {
    const mx = clamp(p.x, 24, W - 24), my = clamp(p.y - p.h / 2, 24, H - 24);
    c.fillStyle = PCOL[p.i]; c.beginPath(); c.arc(mx, my, 16, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText('P' + (p.i + 1), mx, my + 5);
  }
  c.restore();
  if (flashA > 0) { c.fillStyle = flashCol; c.globalAlpha = clamp(flashA, 0, .8); c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  const vg = c.createRadialGradient(W / 2, H / 2, H * .45, W / 2, H / 2, H * .95); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  drawHud(c);
  if (state === 'count') {
    if (stateT < 1.4) bigText(c, 'ROUND ' + round, 300, 80, '#ffd24a', 1 + Math.max(0, .3 - stateT) * 2);
    else bigText(c, 'FIGHT!', 300, 110, '#ff5a3a', 1 + Math.max(0, .3 - (stateT - 1.4)) * 2);
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.fillText('Switch fighters now: P1 [6]   P2 [ENTER]     |     ESC = back to lobby', W / 2, 345);
  } else if (state === 'ko') {
    bigText(c, winner < 0 ? 'DRAW' : (P[winner].why === 'fall' || P[1 - winner].why === 'fall' ? 'P' + (winner + 1) + ' WINS THE ROUND' : 'P' + (winner + 1) + ' WINS THE ROUND'), 300, 56, winner < 0 ? '#ccc' : PCOL[winner], 1);
    const why = P[0].dead ? P[0].why : P[1].dead ? P[1].why : 'time';
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif';
    c.fillText({ lava: 'Burned in lava', fall: 'Fell out of the arena', hp: 'Knocked out', time: 'Time over - most health wins' }[why] || '', W / 2, 338);
  } else if (state === 'over') {
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, W, H);
    bigText(c, 'PLAYER ' + (matchWinner + 1) + ' WINS!', 320, 90, PCOL[matchWinner], 1);
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.fillText(`${wins[0]} - ${wins[1]}      Press ENTER for the lobby`, W / 2, 380);
  }
}

// ---- loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  step(dt); render(); pressed.clear();
  requestAnimationFrame(frame);
}
// URL shortcuts (handy for testing): ?go=1&map=3&p1=0&p2=4&cd=1&cast=0.1@1.5,1.2@2
(function () {
  const q = new URLSearchParams(location.search);
  if (q.has('map')) mapIdx = (+q.get('map')) % MAPS.length;
  if (q.has('p1')) sel[0] = (+q.get('p1')) % CH.length;
  if (q.has('p2')) sel[1] = (+q.get('p2')) % CH.length;
  if (q.has('cd')) cdMode = +q.get('cd');
  if (q.has('go')) {
    startMatch(); stateT = 0; state = 'fight';
    if (q.has('near')) { P[1].x = P[0].x + (+q.get('near')); }
    if (q.has('cast')) script = q.get('cast').split(',').map(s => { const [ij, t] = s.split('@'), [i, j] = ij.split('.'); return { i: +i, j: +j, t: +t, done: false }; });
  }
})();
(function () {
  // ?sim=240&hold=KeyD:0-1.5&press=KeyW@0.5  -> fast-forward N steps of 1/60s with scripted keys (for testing)
  const q = new URLSearchParams(location.search);
  if (!q.has('sim')) return;
  const holds = (q.get('hold') || '').split(',').filter(Boolean).map(s => { const [k, r] = s.split(':'), [a, b] = r.split('-'); return { k, a: +a, b: +b }; });
  const presses = (q.get('press') || '').split(',').filter(Boolean).map(s => { const [k, t] = s.split('@'); return { k, t: +t, done: false }; });
  const n = +q.get('sim');
  for (let i = 0; i < n; i++) {
    const t = i / 60; down.clear();
    for (const h of holds) if (t >= h.a && t < h.b) down.add(h.k);
    for (const pr of presses) if (!pr.done && t >= pr.t) { pr.done = true; pressed.add(pr.k); }
    step(1 / 60); pressed.clear();
  }
  down.clear();
})();
window.__tsb = { step, render, startMatch, get P() { return P; }, get state() { return state; }, down, pressed, CH, MAPS, hit, cast, set mapIdx(v) { mapIdx = v; } };
requestAnimationFrame(frame);
