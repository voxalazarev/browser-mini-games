'use strict';
// ============================================================
// Blade Ball - top-down 2-player parry duel
// ============================================================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 960, H = 600;
const ARENA0 = { l: 30, t: 76, r: 930, b: 538 };
let ARENA = { l: ARENA0.l, t: ARENA0.t, r: ARENA0.r, b: ARENA0.b };
const CX = (ARENA0.l + ARENA0.r) / 2, CY = (ARENA0.t + ARENA0.b) / 2;

const SEC = 60, R = 20, PLAYER_SPEED = 3.3;
const PARRY_WIN = 26, PARRY_CD = 40, PARRY_RANGE = 95;
const BALL_BASE = 4.5, BALL_MAX = 15, BALL_HARDCAP = 24, BALL_R = 10, CURVE_REF = 450, CURVE_BASE = 0.7, CURVE_CAP = 1.25;
const SKIN_EVERY = 25, SPECIAL_EVERY = 10, ROLL_EVERY = 3;
const P_COL = ['#4ad0ff', '#ff6a8a'];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

const CONTROLS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', parry: 'Space', ability: 'KeyE' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', parry: 'Quote', ability: 'Semicolon' },
];
const KEY_NAMES = [{ parry: 'Space', ability: 'E' }, { parry: "'", ability: ';' }];

// ---------------- persistent progress ----------------
const SAVE_KEY = 'bladeball.v1';
let save = loadSave();
function defaultSave() { return { rounds: 0, pickedAt: -1, specialAt: -1, skins: [{ c: 0, b: -1 }, { c: 1, b: -1 }], swords: [-1, -1], skinsV: 2 }; }
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && typeof s.rounds === 'number' && Array.isArray(s.skins) && s.skins.length === 2) {
      if (!Array.isArray(s.swords) || s.swords.length !== 2) s.swords = [-1, -1];
      if (typeof s.specialAt !== 'number') s.specialAt = -1;
      if (s.skinsV !== 2) { s.skinsV = 2; s.skins.forEach((k) => { k.b = -1; }); } // blade follows the sword's themed skin by default
      return s;
    }
  } catch (e) { /* no storage */ }
  return defaultSave();
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
function skinsUnlocked() { return save.rounds % SKIN_EVERY === 0; }
function needSkinPick() { return skinsUnlocked() && save.pickedAt !== save.rounds; }
// every 10 rounds (and at the very start) you pick a sword; on the 10s you also pick an ability
function needSpecial() { return (save.rounds % SPECIAL_EVERY === 0 && save.specialAt !== save.rounds) || save.swords.some((s) => s < 0); }

// ---------------- game state ----------------
let state = 'menu'; // menu | skins | draft | countdown | play | roundEnd
let players = [], ball = null, zones = [], decoys = [], particles = [], popups = [], motes = [];
let arenaFx = {};
let countdown = 0, endTimer = 0, shake = 0, frame = 0, banner = '';
let keys = {};
let draft = null, special = null;
let skinsReturn = 'menu';
let rollLeft = 0, abilityRound = 0;

function makePlayer(i) {
  return {
    i, x: 0, y: 0, homeX: i ? CX + 300 : CX - 300, homeY: CY, moveVec: { x: 0, y: 0 }, push: null,
    st: {}, next: null, ability: null, abCd: 0, parryT: 0, parryCd: 0, swing: 0, face: i ? Math.PI : 0,
    score: 0, parryHeld: false, abHeld: false, combo: 0, usedLast: false, abFlash: 0, driftA: 0, slimeT: 0,
    anim: { walk: 0, amt: 0, blink: 0, blinkT: 90 + i * 40, mood: 'calm' },
  };
}
players = [makePlayer(0), makePlayer(1)];
for (let k = 0; k < 34; k++) motes.push({ x: ARENA0.l + Math.random() * (ARENA0.r - ARENA0.l), y: ARENA0.t + Math.random() * (ARENA0.b - ARENA0.t), vx: (Math.random() - 0.5) * 0.25, vy: -0.1 - Math.random() * 0.25, a: Math.random() });

// ---------------- modifiers ----------------
function opp(p) { return players[1 - p.i]; }
function mod(p, k, d) { const m = p.ability && p.ability.mods; return m && m[k] !== undefined ? m[k] : d; }
function sm(p, k, d) { const id = save.swords[p.i], m = id >= 0 && SWORDS[id] ? SWORDS[id].mods : null; return m && m[k] !== undefined ? m[k] : d; }
function stv(p, k, d) { const s = p.st[k]; return s ? s.v : d; }
function parryWindow(p) { return Math.max(3, Math.round(PARRY_WIN * mod(p, 'parryWin', 1) * sm(p, 'parryWin', 1) * stv(p, 'parryWin', 1) * (1 + p.combo * 0.1))); }
function parryRange(p) { return PARRY_RANGE * mod(p, 'parryRange', 1) * sm(p, 'parryRange', 1) * stv(p, 'parryRange', 1); }
function parryCdFrames(p) { return Math.max(0, Math.round(PARRY_CD * mod(p, 'parryCd', 1) * sm(p, 'parryCd', 1) * stv(p, 'parryCd', 1)) - sm(p, 'cdMinus', 0)); }
function ballRadius() { return BALL_R * (ball.size ? ball.size.v : 1); }
function swordOf(p) { return save.swords[p.i] >= 0 ? SWORDS[save.swords[p.i]] : null; }

// ---------------- effects ----------------
function burst(x, y, color, n, sp) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.28, s = (0.4 + Math.random()) * (sp || 3);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 24 + Math.random() * 18, c: color, s: 2 + Math.random() * 2.5 });
  }
}
function addPopup(x, y, text, color) { popups.push({ x, y, text, c: color || '#fff', t: 55 }); }
let audioCtx = null;
function beep(freq, dur, type, vol) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'square'; o.frequency.value = freq; g.gain.value = vol || 0.05;
    o.connect(g); g.connect(audioCtx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio unavailable */ }
}

// ---------------- rounds ----------------
function resetBall() {
  ball = {
    x: CX, y: CY, speed: BALL_BASE, curve: 0, target: players[Math.random() < 0.5 ? 0 : 1], trail: [], hist: [],
    freeze: 0, slow: null, size: null, wobble: 0, invis: 0, jitter: 0, windCurve: 0, pull: null, hold: null, orbit: null,
  };
}

function startRound() {
  hideAll();
  ARENA = { l: ARENA0.l, t: ARENA0.t, r: ARENA0.r, b: ARENA0.b };
  zones = []; decoys = []; particles = []; popups = []; arenaFx = {};
  for (const p of players) {
    p.x = p.homeX; p.y = p.homeY; p.st = {}; p.next = null; p.push = null; p.parryT = 0; p.parryCd = 0; p.swing = 0;
    p.abCd = sm(p, 'ready', false) ? 0 : 120; p.combo = 0; p.parryCount = 0; p.usedLast = false; p.moveVec = { x: 0, y: 0 }; p.face = p.i ? Math.PI : 0;
    p.anim.mood = 'calm'; p.anim.amt = 0;
    p.ability = ABILITIES[draft.picks[p.i]];
  }
  resetBall();
  countdown = abilityRound === 1 ? 5 * SEC : 150; state = 'countdown'; banner = ''; // 5s to read freshly dealt abilities
}

function endRound(winner, loser) {
  state = 'roundEnd'; endTimer = 140;
  winner.score++; save.rounds++; writeSave();
  winner.anim.mood = 'happy'; loser.anim.mood = 'dead';
  burst(loser.x, loser.y, '#ff4444', 40, 5); shake = 16; beep(110, 0.4, 'sawtooth', 0.08);
  banner = (winner.i ? 'Player 2' : 'Player 1') + ' wins the round!';
}

function afterRound() {
  if (needSkinPick()) openSkins('draft'); else openDraft();
}

// Abilities are dealt at random (no picking) and re-rolled every ROLL_EVERY matches.
function openDraft() {
  if (needSpecial()) { openSpecial(); return; }
  if (rollLeft <= 0 || !draft) {
    draft = { picks: [Math.floor(Math.random() * ABILITIES.length), Math.floor(Math.random() * ABILITIES.length)] };
    rollLeft = ROLL_EVERY;
  }
  abilityRound = ROLL_EVERY - rollLeft + 1; rollLeft--;
  startRound();
}

// ---------------- parry / hit ----------------
function doParry(p, opts) {
  opts = opts || {};
  const o = opp(p), d = dist(ball, p);
  const nx = p.next && p.next.t > 0 && p.next.count > 0 && !opts.free ? p.next : null;
  let power = mod(p, 'hitPower', 1) * sm(p, 'hitPower', 1) * (nx && nx.power ? nx.power : 1);
  let perfect = false;
  if (!opts.free && (mod(p, 'perfect', false) || sm(p, 'perfect', false)) && d < 48) { power *= 1.1; perfect = true; }
  if (opts.mirror) power *= 1.2;

  // curve comes from the way you were walking (none if you stood still)
  let curve = 0;
  if (nx && nx.straight) curve = 0;
  else if (nx && nx.force !== undefined) curve = nx.force === 'rand' ? (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6) : nx.force;
  else if (!opts.free) {
    const dir = norm({ x: o.x - ball.x, y: o.y - ball.y }), m = p.moveVec;
    curve = (dir.x * m.y - dir.y * m.x) * CURVE_BASE;
    const mc = sm(p, 'minCurve', 0);
    if (mc && !m.x && !m.y) curve = (Math.random() < 0.5 ? -1 : 1) * mc; // standing still still curves
  }
  curve *= mod(p, 'curve', 1) * sm(p, 'curve', 1) * (nx && nx.curveMult ? nx.curveMult : 1) * (perfect ? 1.4 : 1) * mod(o, 'curveResist', 1) * sm(o, 'curveResist', 1);
  ball.curve = clamp(curve, -CURVE_CAP, CURVE_CAP);

  ball.speed = clamp(ball.speed * 1.045 * power * sm(p, 'soft', 1) + 0.1, BALL_BASE, BALL_HARDCAP);
  ball.target = o; ball.hold = null; ball.orbit = null; ball.freeze = 0; ball.pull = null;
  p.parryT = 0;
  p.parryCd = 0; // a successful parry refunds the cooldown
  if (nx) { nx.count--; if (nx.count <= 0) p.next = null; }
  if ((mod(p, 'combo', false) || sm(p, 'combo', false)) && !opts.free) p.combo = Math.min(5, p.combo + 1);
  p.swing = 14; shake = Math.max(shake, 5);
  burst(ball.x, ball.y, P_COL[p.i], perfect ? 26 : 16, perfect ? 5 : 3.5);
  addPopup(p.x, p.y - 34, perfect ? 'PERFECT!' : (opts.free ? 'DEFLECT' : 'PARRY!'), perfect ? '#ffd400' : '#fff');
  beep(perfect ? 900 : 620, 0.09, 'square', 0.05);
  if (!opts.free) {
    // sword powers that trigger on a hit
    const zone = sm(p, 'zone', null);
    if (zone) {
      if (zone.type === 'mine') zones.push({ type: 'mine', x: p.x, y: p.y, r: 26, t: 600, owner: p });
      else zones.push({ type: 'field', x: p.x, y: p.y, r: zone.r, t: zone.t, slow: zone.slow, rgb: zone.rgb, owner: p });
      burst(p.x, p.y, zone.rgb ? 'rgb(' + zone.rgb.join(',') + ')' : '#ff9800', 18, 2.5);
    }
    const kn = sm(p, 'knock', 0); if (kn) shove(o, p.x, p.y, kn);
    if (Math.random() < sm(p, 'stun', 0)) { st(o, 'stun', 0.5); addPopup(o.x, o.y - 40, 'STUNNED!', '#ffeb3b'); }
    const ps = sm(p, 'pslow', null); if (ps && (!o.st.slow || o.st.slow.v > ps[0])) st(o, 'slow', ps[1], ps[0]);
    const bu = sm(p, 'burst', null); if (bu) st(p, 'speed', bu[1], bu[0]);
    const gp = sm(p, 'ghostPar', 0); if (gp) st(p, 'ghost', gp);
    const se = sm(p, 'shieldEvery', 0);
    p.parryCount = (p.parryCount || 0) + 1;
    if (se && p.parryCount % se === 0) { shield(p, 1, 5); addPopup(p.x, p.y - 52, 'SHIELD UP', '#7fe'); }
    const ao = sm(p, 'abOnParry', 0); if (ao) p.abCd = Math.max(0, p.abCd - ao * SEC);
    const dd = sm(p, 'dash', 0); if (dd) dash(p, dd);
  }
}

function onHit(p) {
  if (p.st.ghost) { doParry(p, { free: true }); return; }
  const sh = p.st.shield;
  if (sh && sh.v > 0) {
    sh.v--; if (sh.v <= 0) delete p.st.shield;
    doParry(p, { free: true, mirror: !!p.st.mirror }); addPopup(p.x, p.y - 50, 'BLOCKED', '#7fe'); return;
  }
  if (Math.random() < mod(p, 'lucky', 0) + sm(p, 'lucky', 0)) { doParry(p, { free: true }); addPopup(p.x, p.y - 50, 'LUCKY!', '#ffd400'); return; }
  if (mod(p, 'lastStand', false) && !p.usedLast) { p.usedLast = true; doParry(p, { free: true }); addPopup(p.x, p.y - 50, 'LAST STAND', '#ffd400'); return; }
  endRound(opp(p), p);
}

// ---------------- update ----------------
function tickStates(p) {
  for (const k of Object.keys(p.st)) { if (--p.st[k].t <= 0) delete p.st[k]; }
  if (p.next && --p.next.t <= 0) p.next = null;
  if (p.abCd > 0) p.abCd--;
  if (p.parryCd > 0) p.parryCd--;
  if (p.parryT > 0) p.parryT--;
  if (p.swing > 0) p.swing--;
  if (p.abFlash > 0) p.abFlash--;
}

function updateAnim(p, moved) {
  const a = p.anim;
  a.amt += (clamp(moved / PLAYER_SPEED, 0, 1.6) - a.amt) * 0.22;
  a.walk += moved * 0.2;
  if (--a.blinkT <= 0) { a.blink = 1; a.blinkT = 80 + Math.random() * 200; }
  a.blink = Math.max(0, a.blink - 0.14);
  if (state === 'play' && ball && p.anim.mood !== 'happy' && p.anim.mood !== 'dead') a.mood = ball.target === p && dist(ball, p) < 280 ? 'scared' : 'calm';
}

function updatePlayer(p) {
  tickStates(p);
  const c = CONTROLS[p.i];
  let ix = (keys[c.right] ? 1 : 0) - (keys[c.left] ? 1 : 0), iy = (keys[c.down] ? 1 : 0) - (keys[c.up] ? 1 : 0);
  if (p.st.confuse) { ix = -ix; iy = -iy; }
  if (p.st.stun || p.st.root) { ix = 0; iy = 0; }
  const len = Math.hypot(ix, iy);
  p.moveVec = len ? { x: ix / len, y: iy / len } : { x: 0, y: 0 };
  const sp = PLAYER_SPEED * mod(p, 'speed', 1) * sm(p, 'speed', 1) * stv(p, 'speed', 1) * stv(p, 'slow', 1);
  const ox = p.x, oy = p.y;
  p.x += p.moveVec.x * sp; p.y += p.moveVec.y * sp;
  if (p.st.drift) { p.driftA += (Math.random() - 0.5) * 0.9; p.x += Math.cos(p.driftA) * 2.2; p.y += Math.sin(p.driftA) * 2.2; }
  if (p.push && p.push.t > 0) { p.x += p.push.vx; p.y += p.push.vy; p.push.t--; }
  if (arenaFx.hole > 0) { const d = norm({ x: CX - p.x, y: CY - p.y }); p.x += d.x * 1.6; p.y += d.y * 1.6; }
  if (arenaFx.quake > 0) { p.x += (Math.random() - 0.5) * 5; p.y += (Math.random() - 0.5) * 5; }
  if (p.st.trail && ++p.slimeT % 8 === 0) zones.push({ type: 'slime', x: p.x, y: p.y, r: 30, t: 300, owner: p });
  p.x = clamp(p.x, ARENA.l + R, ARENA.r - R); p.y = clamp(p.y, ARENA.t + R, ARENA.b - R);
  updateAnim(p, Math.min(PLAYER_SPEED * 1.6, Math.hypot(p.x - ox, p.y - oy)));
  p.anim.lx = p.moveVec.x;

  // face the ball (smoothly)
  const fa = Math.atan2(ball.y - p.y, ball.x - p.x);
  let df = fa - p.face; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283;
  p.face += df * 0.25;

  // parry press
  const pp = !!keys[c.parry];
  if (pp && !p.parryHeld && p.parryCd <= 0 && !p.st.stun && !p.st.noParry) { p.parryT = parryWindow(p); p.parryCd = parryCdFrames(p); p.swing = 14; }
  p.parryHeld = pp;

  // ability press
  const ap = !!keys[c.ability];
  if (state === 'play' && ap && !p.abHeld && p.ability && p.ability.kind === 'active' && p.abCd <= 0 && !p.st.silence && !p.st.stun) {
    p.ability.use(p, opp(p));
    p.abCd = Math.round(p.ability.cd * SEC * sm(p, 'abCd', 1)); p.abFlash = 50;
    addPopup(p.x, p.y - 52, p.ability.name, CAT_STYLE[p.ability.cat].color);
  }
  p.abHeld = ap;
}

function updateZones() {
  for (const z of zones) {
    z.t--;
    const o = opp(z.owner);
    if (z.type === 'mine' && dist(z, o) < z.r + R) { st(o, 'stun', 0.8); z.t = 0; burst(z.x, z.y, '#ff9800', 24, 4); addPopup(o.x, o.y - 40, 'MINE!', '#ff9800'); }
    else if (z.type === 'slime' && dist(z, o) < z.r + R * 0.6) { if (!o.st.slow || o.st.slow.t < 12) st(o, 'slow', 0.25, 0.5); }
    else if (z.type === 'field' && dist(z, o) < z.r + R * 0.3) { if (!o.st.slow || o.st.slow.v > z.slow || o.st.slow.t < 12) st(o, 'slow', 0.25, z.slow); if (frame % 12 === 0) particles.push({ x: o.x + (Math.random() - 0.5) * 20, y: o.y + 10, vx: 0, vy: -0.6, t: 22, c: 'rgb(' + z.rgb.join(',') + ')', s: 3 }); }
    else if (z.type === 'bolt' && z.t <= 0) {
      burst(z.x, z.y, '#ffff66', 40, 6); shake = 14; beep(200, 0.25, 'sawtooth', 0.07);
      if (dist(z, o) < z.r + R * 0.5) { st(o, 'stun', 1.0); addPopup(o.x, o.y - 40, 'ZAPPED!', '#ffff66'); }
    }
  }
  zones = zones.filter((z) => z.t > 0);
}

function updateFx() {
  for (const k of ['hole', 'quake', 'shrink', 'fog']) if (arenaFx[k] > 0) arenaFx[k]--;
  const inset = arenaFx.shrink > 0 ? Math.min(90, (480 - arenaFx.shrink) * 3, arenaFx.shrink * 3) : 0;
  ARENA = { l: ARENA0.l + inset * 1.4, t: ARENA0.t + inset * 0.6, r: ARENA0.r - inset * 1.4, b: ARENA0.b - inset * 0.6 };
  for (const d of decoys) {
    d.x += d.vx; d.y += d.vy; d.t--;
    if (d.x < ARENA.l || d.x > ARENA.r) d.vx *= -1;
    if (d.y < ARENA.t || d.y > ARENA.b) d.vy *= -1;
  }
  decoys = decoys.filter((d) => d.t > 0);
  for (const p of particles) { p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy *= 0.95; p.t--; }
  particles = particles.filter((p) => p.t > 0);
  for (const p of popups) { p.y -= 0.6; p.t--; }
  popups = popups.filter((p) => p.t > 0);
  for (const m of motes) {
    m.x += m.vx; m.y += m.vy;
    if (m.y < ARENA0.t) { m.y = ARENA0.b; m.x = ARENA0.l + Math.random() * (ARENA0.r - ARENA0.l); }
    if (m.x < ARENA0.l) m.x = ARENA0.r; if (m.x > ARENA0.r) m.x = ARENA0.l;
  }
  // legendary swords shed sparkles
  if (state === 'play' || state === 'countdown') {
    for (const p of players) {
      const sw = swordOf(p);
      if (sw && sw.legendary && frame % 3 === 0) {
        const a = p.face + 0.95 + (Math.random() - 0.5) * 0.4, d = R + 20 + Math.random() * 38;
        particles.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, vx: (Math.random() - 0.5) * 0.4, vy: -0.4, t: 26, c: sw.color, s: 2.5 });
      }
    }
  }
  if (shake > 0) shake *= 0.85;
}

function updateBall() {
  ball.hist.push({ x: ball.x, y: ball.y }); if (ball.hist.length > 120) ball.hist.shift();
  ball.trail.push({ x: ball.x, y: ball.y }); if (ball.trail.length > 22) ball.trail.shift();
  for (const k of ['slow', 'size']) if (ball[k] && --ball[k].t <= 0) ball[k] = null;
  for (const k of ['wobble', 'invis', 'jitter', 'windCurve']) if (ball[k] > 0) ball[k]--;
  if (ball.pull && --ball.pull.t <= 0) ball.pull = null;
  if (ball.freeze > 0) { ball.freeze--; return; }

  // the ball slowly speeds up on its own; boosted speeds bleed back toward the soft cap
  ball.speed = ball.speed > BALL_MAX ? Math.max(BALL_MAX, ball.speed - 0.04) : Math.min(BALL_MAX, ball.speed + 0.0016);

  let tgt = ball.target;
  if (ball.hold) {
    const by = ball.hold.by, a = by.face;
    ball.x = by.x + Math.cos(a) * 34; ball.y = by.y + Math.sin(a) * 34;
    if (--ball.hold.t <= 0) { ball.target = opp(by); ball.curve = 0; ball.speed = clamp(ball.speed * 1.15, BALL_BASE, BALL_HARDCAP); ball.hold = null; }
    return;
  }

  let spd = ball.speed * (ball.slow ? ball.slow.v : 1) * mod(tgt, 'ballSlow', 1) * sm(tgt, 'ballSlow', 1);
  for (const p of players) if (p.st.predator && ball.target === opp(p)) spd *= p.st.predator.v;
  if (ball.jitter > 0) spd *= 1 + 0.45 * Math.sin(frame * 0.35);

  if (ball.orbit) {
    ball.orbit.a += 0.14; ball.x = tgt.x + Math.cos(ball.orbit.a) * 75; ball.y = tgt.y + Math.sin(ball.orbit.a) * 75;
    if (--ball.orbit.t <= 0) ball.orbit = null;
  } else {
    const dx = tgt.x - ball.x, dy = tgt.y - ball.y, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / CURVE_REF);
    let ang = Math.atan2(dy, dx) + ball.curve * k;
    if (ball.wobble > 0) ang += 0.5 * Math.sin(frame * 0.4);
    if (ball.windCurve > 0) ang += 0.7 * Math.sin(frame * 0.1) * k;
    ball.x += Math.cos(ang) * spd; ball.y += Math.sin(ang) * spd;
    if (ball.pull) { const q = norm({ x: ball.pull.who.x - ball.x, y: ball.pull.who.y - ball.y }); ball.x += q.x * 2.2; ball.y += q.y * 2.2; }
    if (arenaFx.hole > 0) { const q = norm({ x: CX - ball.x, y: CY - ball.y }); ball.x += q.x * 2; ball.y += q.y * 2; }
  }
  ball.x = clamp(ball.x, ARENA0.l - 40, ARENA0.r + 40); ball.y = clamp(ball.y, ARENA0.t - 40, ARENA0.b + 40);

  tgt = ball.target;
  const d = dist(ball, tgt), range = parryRange(tgt), br = ballRadius();
  if (tgt.st.autoParry && d < range && !(tgt.parryT > 0)) { tgt.parryT = parryWindow(tgt); tgt.swing = 14; }
  if (tgt.parryT > 0 && d <= range + br && !tgt.st.stun && !tgt.st.noParry) { doParry(tgt); return; }
  if (d <= R + br) onHit(tgt);
}

function update() {
  frame++;
  updateFx();
  if (state === 'countdown') {
    for (const p of players) updatePlayer(p);
    ball.x = CX; ball.y = CY + Math.sin(frame * 0.1) * 6;
    if (--countdown <= 0) { state = 'play'; beep(520, 0.15, 'triangle', 0.06); }
  } else if (state === 'play') {
    for (const p of players) updatePlayer(p);
    updateZones();
    if (state === 'play') updateBall();
  } else if (state === 'roundEnd') {
    for (const p of players) updateAnim(p, 0);
    if (--endTimer <= 0) afterRound();
  }
}

// ---------------- rendering ----------------
// blade look: your chosen blade skin, or (default) the themed skin of the sword you picked
function bladeFor(i) {
  const b = save.skins[i].b;
  if (b >= 0) return BLADE_SKINS[b];
  return save.swords[i] >= 0 ? SWORDS[save.swords[i]].skin : BLADE_SKINS[0];
}
function skinOf(p) { return { c: CHAR_SKINS[save.skins[p.i].c], b: bladeFor(p.i) }; }

function drawPlayer(p) {
  const sk = skinOf(p), sw = swordOf(p), ghost = !!p.st.ghost;
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.45 + 0.2 * Math.sin(frame * 0.3);
  // parry range ring
  const range = parryRange(p), active = p.parryT > 0;
  ctx.beginPath(); ctx.arc(p.x, p.y, range, 0, 7);
  ctx.strokeStyle = active ? 'rgba(255,255,255,.85)' : (ball.target === p && state === 'play' ? 'rgba(255,80,80,.3)' : 'rgba(255,255,255,.08)');
  ctx.lineWidth = active ? 3 : 1.5; ctx.stroke();
  if (active) { ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill(); }
  // speed lines
  const spdBuff = stv(p, 'speed', 1) > 1.15;
  if (spdBuff && (p.moveVec.x || p.moveVec.y)) {
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); const bx = p.x - p.moveVec.x * 26 - p.moveVec.y * k * 9, by = p.y - p.moveVec.y * 26 + p.moveVec.x * k * 9; ctx.moveTo(bx, by); ctx.lineTo(bx - p.moveVec.x * 14, by - p.moveVec.y * 14); ctx.stroke(); }
  }
  // blade: rests off to one side, sweeps across the front when you parry
  let ba;
  if (p.swing > 0) { const pr = 1 - p.swing / 14; ba = p.face - 1.3 + pr * 2.6; } else ba = p.face + 0.95 + Math.sin(p.anim.walk) * 0.08 * p.anim.amt;
  const lunge = p.swing > 0 ? Math.sin((1 - p.swing / 14) * Math.PI) * 5 : 0;
  const bx = p.x + Math.cos(p.face) * lunge, by = p.y + Math.sin(p.face) * lunge;
  const gx = bx + Math.cos(ba) * R * 0.85, gy = by + Math.sin(ba) * R * 0.85;
  if (sw) { // coloured aura marks the equipped sword
    const ag = ctx.createRadialGradient(gx + Math.cos(ba) * 26, gy + Math.sin(ba) * 26, 4, gx + Math.cos(ba) * 26, gy + Math.sin(ba) * 26, sw.legendary ? 46 : 34);
    ag.addColorStop(0, sw.color + (sw.legendary ? '66' : '3a')); ag.addColorStop(1, sw.color + '00');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(gx + Math.cos(ba) * 26, gy + Math.sin(ba) * 26, sw.legendary ? 46 : 34, 0, 7); ctx.fill();
  }
  if (p.swing > 0 && sk.b.trail) {
    ctx.save(); ctx.globalAlpha = 0.4; ctx.strokeStyle = sk.b.rainbow ? `hsl(${frame * 4 % 360},90%,60%)` : sk.b.glow; ctx.lineWidth = sk.b.trail === 2 ? 9 : 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(bx, by, R + 40, ba - 1.1, ba); ctx.stroke(); ctx.restore();
  }
  drawBlade(ctx, gx, gy, ba, sk.b, 1, frame);
  drawCharacter(ctx, bx, by, R, sk.c, p.face, frame, { walk: p.anim.walk, amt: p.anim.amt, blink: p.anim.blink, mood: p.st.stun ? 'dead' : p.anim.mood, lx: p.anim.lx });
  drawHand(ctx, gx, gy, R, sk.c, frame);
  // status visuals
  if (p.st.shield) {
    ctx.strokeStyle = 'rgba(127,238,255,.8)'; ctx.fillStyle = 'rgba(127,238,255,.12)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, R + 12 + Math.sin(frame * 0.2) * 1.5, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (p.st.stun) { ctx.fillStyle = '#ffd400'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; for (let k = 0; k < 3; k++) { const a = frame * 0.12 + k * 2.09; ctx.fillText('★', p.x + Math.cos(a) * 18, p.y - R - 8 + Math.sin(a) * 5); } }
  if (p.st.root) { ctx.strokeStyle = '#4caf50'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p.x, p.y + R * 0.9, R * 1.2, R * 0.45, 0, 0, 7); ctx.stroke(); }
  if (p.st.confuse) { ctx.strokeStyle = '#ff9fe0'; ctx.lineWidth = 2; ctx.beginPath(); for (let a = 0; a < 12; a += 0.4) { const rr = 2 + a * 1.2; const xx = p.x + Math.cos(a + frame * 0.2) * rr, yy = p.y - R - 14 + Math.sin(a + frame * 0.2) * rr * 0.6; if (a) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); } ctx.stroke(); }
  if (p.st.autoParry) { ctx.strokeStyle = 'rgba(255,212,0,.7)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, R + 20, frame * 0.1, frame * 0.1 + 6.28); ctx.stroke(); ctx.setLineDash([]); }
  if (p.st.silence) { ctx.fillStyle = '#ff6a8a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✖', p.x + R, p.y - R); }
  const tags = [];
  if (p.st.slow && p.st.slow.v < 1) tags.push('SLOW'); if (p.st.noParry) tags.push('NO PARRY'); if (p.st.ghost) tags.push('GHOST'); if (p.st.shield) tags.push('x' + p.st.shield.v);
  if (tags.length) { ctx.globalAlpha = 1; ctx.fillStyle = '#ffd400'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(tags.join(' '), p.x, p.y + R + 18); }
  ctx.restore();
}

function drawBallAt(x, y, r, spd, alpha) {
  const hue = 200 - 200 * clamp(spd / BALL_MAX, 0, 1);
  ctx.save(); ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 1, x, y, r * 2.6);
  g.addColorStop(0, '#fff'); g.addColorStop(0.3, `hsl(${hue},95%,62%)`); g.addColorStop(1, `hsla(${hue},95%,50%,0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 7); ctx.fill();
  ctx.restore();
}

function drawArena() {
  ctx.fillStyle = '#080810'; ctx.fillRect(0, 0, W, H);
  const fw = ARENA0.r - ARENA0.l, fh = ARENA0.b - ARENA0.t;
  const g = ctx.createRadialGradient(CX, CY, 40, CX, CY, 560);
  g.addColorStop(0, '#222240'); g.addColorStop(1, '#0f0f1d');
  ctx.fillStyle = g; ctx.fillRect(ARENA0.l, ARENA0.t, fw, fh);
  // team tints
  ctx.fillStyle = 'rgba(74,208,255,.045)'; ctx.fillRect(ARENA0.l, ARENA0.t, fw / 2, fh);
  ctx.fillStyle = 'rgba(255,106,138,.045)'; ctx.fillRect(CX, ARENA0.t, fw / 2, fh);
  // floor tiles
  ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 1;
  for (let x = ARENA0.l; x <= ARENA0.r; x += 45) { ctx.beginPath(); ctx.moveTo(x, ARENA0.t); ctx.lineTo(x, ARENA0.b); ctx.stroke(); }
  for (let y = ARENA0.t; y <= ARENA0.b; y += 45) { ctx.beginPath(); ctx.moveTo(ARENA0.l, y); ctx.lineTo(ARENA0.r, y); ctx.stroke(); }
  // centre emblem
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(CX, CY, 70, 0, 7); ctx.moveTo(CX, ARENA0.t); ctx.lineTo(CX, ARENA0.b); ctx.stroke();
  ctx.setLineDash([10, 12]); ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.beginPath(); ctx.arc(CX, CY, 100, frame * 0.01, frame * 0.01 + 6.28); ctx.stroke(); ctx.setLineDash([]);
  // dust motes
  for (const m of motes) { ctx.fillStyle = `rgba(255,255,255,${0.05 + 0.1 * Math.abs(Math.sin(frame * 0.02 + m.a * 9))})`; ctx.fillRect(m.x, m.y, 2, 2); }
  // walls (shrink closes them in)
  ctx.fillStyle = 'rgba(200,40,60,.4)';
  ctx.fillRect(ARENA0.l, ARENA0.t, ARENA.l - ARENA0.l, fh); ctx.fillRect(ARENA.r, ARENA0.t, ARENA0.r - ARENA.r, fh);
  ctx.fillRect(ARENA0.l, ARENA0.t, fw, ARENA.t - ARENA0.t); ctx.fillRect(ARENA0.l, ARENA.b, fw, ARENA0.b - ARENA.b);
  // glowing border + corner brackets
  ctx.save(); ctx.shadowColor = '#5a5aff'; ctx.shadowBlur = 14; ctx.strokeStyle = '#4a4aa8'; ctx.lineWidth = 3;
  ctx.strokeRect(ARENA.l, ARENA.t, ARENA.r - ARENA.l, ARENA.b - ARENA.t); ctx.restore();
  ctx.strokeStyle = '#9a9aff'; ctx.lineWidth = 4;
  for (const [cx, cy, sx, sy] of [[ARENA.l, ARENA.t, 1, 1], [ARENA.r, ARENA.t, -1, 1], [ARENA.l, ARENA.b, 1, -1], [ARENA.r, ARENA.b, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(cx + sx * 24, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * 24); ctx.stroke();
  }
  if (arenaFx.hole > 0) {
    const hg = ctx.createRadialGradient(CX, CY, 5, CX, CY, 150);
    hg.addColorStop(0, '#000'); hg.addColorStop(0.6, 'rgba(90,0,140,.6)'); hg.addColorStop(1, 'rgba(80,0,120,0)'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(CX, CY, 150, 0, 7); ctx.fill();
  }
}

function drawZones() {
  for (const z of zones) {
    ctx.save();
    if (z.type === 'mine') { ctx.fillStyle = '#ff9800'; ctx.beginPath(); ctx.arc(z.x, z.y, 9, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff9800'; ctx.globalAlpha = 0.4 + 0.3 * Math.sin(frame * 0.2); ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.stroke(); }
    else if (z.type === 'slime') { ctx.fillStyle = 'rgba(120,255,80,.28)'; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.fill(); }
    else if (z.type === 'field') {
      const fade = Math.min(1, z.t / 60), gg = ctx.createRadialGradient(z.x, z.y, 5, z.x, z.y, z.r), rgb = z.rgb.join(',');
      gg.addColorStop(0, 'rgba(' + rgb + ',' + 0.5 * fade + ')'); gg.addColorStop(1, 'rgba(' + rgb + ',' + 0.18 * fade + ')');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(' + rgb + ',' + 0.8 * fade + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(z.x, z.y, z.r, frame * 0.02, frame * 0.02 + 6.28); ctx.stroke(); ctx.setLineDash([]);
    }
    else if (z.type === 'bolt') { ctx.strokeStyle = '#ffff66'; ctx.fillStyle = '#ffff66'; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(frame * 0.5); ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (1 - z.t / 60), 0, 7); ctx.fill(); }
    ctx.restore();
  }
}

function stars5(n) { return '★'.repeat(Math.ceil(n / 2)) + '☆'.repeat(5 - Math.ceil(n / 2)); }

function drawHud() {
  // top bar
  const tg = ctx.createLinearGradient(0, 0, 0, 70); tg.addColorStop(0, '#1b1b34'); tg.addColorStop(1, '#0c0c18');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 70); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, 69, W, 1);
  for (const p of players) {
    const left = !p.i, ax = left ? 42 : W - 42, sk = skinOf(p);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; rrect(ctx, left ? 8 : W - 220, 8, 212, 54, 12); ctx.fill();
    ctx.strokeStyle = P_COL[p.i]; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5; rrect(ctx, left ? 8 : W - 220, 8, 212, 54, 12); ctx.stroke(); ctx.globalAlpha = 1;
    drawCharacter(ctx, ax, 36, 16, sk.c, left ? 0.3 : Math.PI - 0.3, frame, { walk: frame * 0.1, amt: 0, blink: p.anim.blink, mood: p.anim.mood });
    ctx.textAlign = left ? 'left' : 'right'; ctx.fillStyle = '#9ab'; ctx.font = 'bold 11px sans-serif';
    ctx.fillText('PLAYER ' + (p.i + 1), left ? 70 : W - 70, 26);
    ctx.fillStyle = P_COL[p.i]; ctx.font = 'bold 30px sans-serif'; ctx.fillText(p.score, left ? 70 : W - 70, 54);
  }
  // ball speed meter
  const sp = ball ? ball.speed : BALL_BASE, mw = 300, mx = CX - mw / 2;
  ctx.textAlign = 'center'; ctx.fillStyle = '#9ab'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('BALL SPEED', CX, 20);
  ctx.fillStyle = '#1e1e32'; rrect(ctx, mx, 26, mw, 14, 7); ctx.fill();
  const hue = 200 - 200 * clamp(sp / BALL_MAX, 0, 1), frac = clamp((sp - BALL_BASE) / (BALL_MAX - BALL_BASE), 0.03, 1);
  ctx.save(); ctx.shadowColor = `hsl(${hue},90%,55%)`; ctx.shadowBlur = 10; ctx.fillStyle = `hsl(${hue},90%,55%)`; rrect(ctx, mx, 26, mw * frac, 14, 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.25)'; for (let k = 1; k < 5; k++) ctx.fillRect(mx + (mw * k) / 5, 26, 1, 14);
  const left = SKIN_EVERY - (save.rounds % SKIN_EVERY), toSpecial = SPECIAL_EVERY - (save.rounds % SPECIAL_EVERY);
  ctx.fillStyle = '#9ab'; ctx.font = '11px sans-serif';
  ctx.fillText('Round ' + (save.rounds + 1) + '   |   special round in ' + toSpecial + '   |   skins in ' + left, CX, 58);

  // bottom bar
  const bg = ctx.createLinearGradient(0, 542, 0, H); bg.addColorStop(0, '#12122a'); bg.addColorStop(1, '#0a0a14');
  ctx.fillStyle = bg; ctx.fillRect(0, 542, W, 58);
  for (const p of players) {
    const x0 = p.i ? W - 345 : 15, y0 = 548, ab = p.ability, sw = swordOf(p);
    ctx.fillStyle = '#1a1a32'; rrect(ctx, x0, y0, 330, 46, 10); ctx.fill();
    if (sw) {
      ctx.fillStyle = sw.color + '33'; rrect(ctx, x0 + 6, y0 + 6, 34, 34, 8); ctx.fill();
      ctx.strokeStyle = sw.color; ctx.lineWidth = sw.legendary ? 2.5 : 1.5; rrect(ctx, x0 + 6, y0 + 6, 34, 34, 8); ctx.stroke();
      ctx.fillStyle = sw.color; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(sw.icon, x0 + 23, y0 + 31);
    }
    if (!ab) continue;
    const cs = CAT_STYLE[ab.cat], ready = ab.kind === 'passive' || p.abCd <= 0;
    ctx.fillStyle = cs.color; ctx.fillRect(x0 + 46, y0 + 8, 3, 30);
    ctx.textAlign = 'left'; ctx.fillStyle = ready ? '#fff' : '#889'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText(cs.icon + ' ' + ab.name, x0 + 56, y0 + 20);
    ctx.fillStyle = '#9ab'; ctx.font = '11px sans-serif';
    const key = KEY_NAMES[p.i];
    ctx.fillText(ab.kind === 'passive' ? 'always on' : (ready ? '[' + key.ability + '] READY' : Math.ceil(p.abCd / SEC) + 's'), x0 + 56, y0 + 36);
    ctx.fillText('[' + key.parry + '] parry', x0 + 140, y0 + 36);
    if (ab.kind === 'active') { ctx.fillStyle = '#2a2a48'; rrect(ctx, x0 + 230, y0 + 28, 88, 9, 4); ctx.fill(); ctx.fillStyle = ready ? '#3ddc84' : cs.color; rrect(ctx, x0 + 230, y0 + 28, Math.max(2, 88 * (1 - clamp(p.abCd / (ab.cd * SEC), 0, 1))), 9, 4); ctx.fill(); }
    ctx.fillStyle = '#2a2a48'; ctx.fillRect(x0 + 140, y0 + 40, 70, 3); ctx.fillStyle = '#fff'; ctx.fillRect(x0 + 140, y0 + 40, 70 * (1 - clamp(p.parryCd / PARRY_CD, 0, 1)), 3);
    if (p.abFlash > 0) { ctx.strokeStyle = cs.color; ctx.globalAlpha = p.abFlash / 50; ctx.lineWidth = 3; rrect(ctx, x0, y0, 330, 46, 10); ctx.stroke(); ctx.globalAlpha = 1; }
  }
}

function drawReveal() {
  for (const p of players) {
    const a = p.ability, cs = CAT_STYLE[a.cat], sw = swordOf(p), x = p.i ? CX + 245 : CX - 245, y = CY + 78, w = 410, h = 110;
    ctx.fillStyle = 'rgba(8,8,20,.82)'; rrect(ctx, x - w / 2, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = P_COL[p.i]; ctx.lineWidth = 2; rrect(ctx, x - w / 2, y, w, h, 14); ctx.stroke();
    ctx.fillStyle = cs.color; rrect(ctx, x - w / 2 + 10, y + 12, 5, 54, 3); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = P_COL[p.i]; ctx.font = 'bold 11px sans-serif'; ctx.fillText('PLAYER ' + (p.i + 1) + ' ABILITY', x - w / 2 + 24, y + 22);
    ctx.fillStyle = '#ffd400'; ctx.font = 'bold 22px sans-serif'; ctx.fillText(cs.icon + ' ' + a.name, x - w / 2 + 24, y + 48);
    ctx.fillStyle = '#9ab'; ctx.font = '12px sans-serif';
    ctx.fillText(cs.label + '  |  ' + (a.kind === 'passive' ? 'always on' : 'key [' + KEY_NAMES[p.i].ability + ']  |  power ' + stars5(a.power) + '  |  cooldown ' + a.cd + 's'), x - w / 2 + 24, y + 66);
    ctx.fillStyle = '#e8e8f4'; ctx.font = '13px sans-serif'; ctx.fillText(a.desc, x - w / 2 + 24, y + 88);
    if (sw) { ctx.fillStyle = sw.color; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(sw.icon + ' ' + sw.name + (sw.legendary ? ' (LEGENDARY)' : ''), x + w / 2 - 14, y + 22); }
  }
}

function draw() {
  if (!ball) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawArena();
  ctx.save();
  if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawZones();
  for (const d of decoys) drawBallAt(d.x, d.y, BALL_R, ball.speed, 0.9);
  if (state === 'play' || state === 'countdown') {
    if (ball.invis <= 0) {
      for (let k = 0; k < ball.trail.length; k++) drawBallAt(ball.trail[k].x, ball.trail[k].y, BALL_R * (k / ball.trail.length) * 0.7, ball.speed, 0.25 * (k / ball.trail.length));
      if (state === 'play') { ctx.strokeStyle = 'rgba(255,60,60,.3)'; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(ball.target.x, ball.target.y); ctx.stroke(); ctx.setLineDash([]); }
      drawBallAt(ball.x, ball.y, ballRadius(), ball.speed, 1);
    }
  }
  for (const p of players) drawPlayer(p);
  for (const q of particles) { ctx.globalAlpha = clamp(q.t / 25, 0, 1); ctx.fillStyle = q.c; ctx.fillRect(q.x, q.y, q.s, q.s); }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = 'bold 14px sans-serif';
  for (const q of popups) { ctx.globalAlpha = clamp(q.t / 30, 0, 1); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(q.text, q.x, q.y); ctx.fillStyle = q.c; ctx.fillText(q.text, q.x, q.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (arenaFx.fog > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(ARENA0.l, ARENA0.t, ARENA0.r - ARENA0.l, ARENA0.b - ARENA0.t); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.93)'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';
    for (const p of players) { const g = ctx.createRadialGradient(p.x, p.y, 20, p.x, p.y, 120); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 120, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // vignette
  const vg = ctx.createRadialGradient(CX, CY, 260, CX, CY, 620); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
  ctx.fillStyle = vg; ctx.fillRect(ARENA0.l, ARENA0.t, ARENA0.r - ARENA0.l, ARENA0.b - ARENA0.t);
  drawHud();
  ctx.textAlign = 'center';
  if (state === 'countdown') {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 72px sans-serif'; ctx.save(); ctx.shadowColor = '#5a5aff'; ctx.shadowBlur = 20; ctx.fillText(Math.ceil(countdown / SEC) || '', CX, CY - 90); ctx.restore();
    ctx.font = '15px sans-serif'; ctx.fillStyle = '#9ab';
    ctx.fillText('Get ready - parry the ball!   (match ' + abilityRound + '/' + ROLL_EVERY + ' with these abilities' + (abilityRound === ROLL_EVERY ? ' - new ones next match)' : ')'), CX, CY - 58);
    drawReveal();
  } else if (state === 'roundEnd') {
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(ARENA0.l, CY - 50, ARENA0.r - ARENA0.l, 100);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 40px sans-serif'; ctx.fillText(banner, CX, CY + 14);
  }
}

// ---------------- DOM: special round (sword + ability pick), skins, menu ----------------
const $ = (id) => document.getElementById(id);
function hideAll() { for (const id of ['menu', 'skins', 'draft']) $(id).classList.add('hidden'); }
function show(id) { $(id).classList.remove('hidden'); }

function pickN(n) {
  const ids = [];
  while (ids.length < n) { const id = Math.floor(Math.random() * ABILITIES.length); if (!ids.includes(id)) ids.push(id); }
  return ids;
}
function openSpecial() {
  const combined = save.rounds > 0 && save.rounds % SPECIAL_EVERY === 0;
  state = 'draft';
  special = { combined, sw: [swordOptions(), swordOptions()], ab: [pickN(10), pickN(10)], si: [0, 0], ai: [0, 0], sec: ['sword', 'sword'], done: [false, false] };
  let html = '<h2>' + (combined ? 'SPECIAL ROUND - pick your sword and your ability' : 'Choose your sword') + '</h2><div class="cols">';
  for (let pi = 0; pi < 2; pi++) {
    html += '<div class="col"><h3 class="' + (pi ? 'p2c' : 'p1c') + '">Player ' + (pi + 1) + ' <span class="note">' + (pi ? 'arrows + \'' : 'W/A/S/D + Space') + '</span></h3>';
    html += '<div class="sw3" id="sw' + pi + '">';
    special.sw[pi].forEach((id, k) => {
      const s = SWORDS[id];
      html += '<div class="sword' + (s.legendary ? ' leg' : '') + '" id="sw' + pi + '_' + k + '" style="--c:' + s.color + '" onclick="spChoose(' + pi + ',\'sword\',' + k + ')">' +
        (s.legendary ? '<div class="stag">LEGENDARY</div>' : '') + '<canvas class="swc" id="swc' + pi + '_' + k + '" width="120" height="34"></canvas><div class="si">' + s.icon + '</div><div class="sn">' + s.name + '</div><div class="sd">' + s.desc + '</div></div>';
    });
    html += '</div>';
    if (combined) {
      html += '<div class="agrid two" id="ag' + pi + '">';
      special.ab[pi].forEach((id, k) => {
        const a = ABILITIES[id], cs = CAT_STYLE[a.cat];
        html += '<div class="ac" id="ab' + pi + '_' + k + '" style="--c:' + cs.color + '" onclick="spChoose(' + pi + ',\'ab\',' + k + ')"><span class="ic">' + cs.icon + '</span> ' + a.name +
          '<span class="sub">' + (a.kind === 'passive' ? 'PASSIVE' : stars5(a.power) + ' ' + a.cd + 's') + '</span></div>';
      });
      html += '</div><div class="detail" id="pd' + pi + '"></div>';
    }
    html += '<div class="btns"><button id="pl' + pi + '" onclick="spLock(' + pi + ')">Lock in</button></div></div>';
  }
  $('draft').innerHTML = html + '</div><div class="note">' + (combined ? 'W/S switches between sword and ability. ' : '') + 'Swords are never rolled - you only choose from what you are offered. 20% of offers contain a legendary.</div>';
  hideAll(); show('draft');
  spRefresh(0); spRefresh(1);
}
function drawSwordCards() {
  if (!special) return;
  for (let pi = 0; pi < 2; pi++) {
    for (let k = 0; k < 3; k++) {
      const cv = $('swc' + pi + '_' + k);
      if (!cv) continue;
      const c = cv.getContext('2d'); c.clearRect(0, 0, 120, 34);
      drawBlade(c, 10, 17, 0, SWORDS[special.sw[pi][k]].skin, 1, frame);
    }
  }
}

function spRefresh(pi) {
  const sp = special;
  for (let k = 0; k < 3; k++) { const e = $('sw' + pi + '_' + k); if (e) { e.classList.toggle('sel', sp.si[pi] === k); e.classList.toggle('focus', sp.sec[pi] === 'sword' && sp.si[pi] === k); e.classList.toggle('locked', sp.done[pi] && sp.si[pi] === k); } }
  if (sp.combined) {
    for (let k = 0; k < 10; k++) { const e = $('ab' + pi + '_' + k); if (e) { e.classList.toggle('sel', sp.ai[pi] === k); e.classList.toggle('focus', sp.sec[pi] === 'ab' && sp.ai[pi] === k); e.classList.toggle('locked', sp.done[pi] && sp.ai[pi] === k); } }
    const a = ABILITIES[sp.ab[pi][sp.ai[pi]]], cs = CAT_STYLE[a.cat];
    const meta = a.kind === 'passive' ? '<span class="pass">PASSIVE</span> - always on, no cooldown' : cs.label + ' - power ' + stars5(a.power) + ' - cooldown ' + a.cd + 's (key ' + KEY_NAMES[pi].ability + ')';
    $('pd' + pi).style.borderColor = cs.color;
    $('pd' + pi).innerHTML = '<div class="nm">' + cs.icon + ' ' + a.name + (sp.done[pi] ? ' - LOCKED IN' : '') + '</div><div class="meta">' + meta + '</div><div class="ds">' + a.desc + '</div>';
  }
  $('pl' + pi).disabled = sp.done[pi];
}
function spChoose(pi, sec, k) {
  if (!special || special.done[pi]) return;
  special.sec[pi] = sec; if (sec === 'sword') special.si[pi] = k; else special.ai[pi] = k;
  spRefresh(pi);
}
function spMove(pi, dx, dy) {
  if (!special || special.done[pi]) return;
  const sp = special;
  if (sp.sec[pi] === 'sword') {
    if (dx) sp.si[pi] = clamp(sp.si[pi] + dx, 0, 2);
    if (dy > 0 && sp.combined) sp.sec[pi] = 'ab';
  } else {
    if (dx) sp.ai[pi] = clamp(sp.ai[pi] + dx, 0, 9);
    if (dy < 0) { if (sp.ai[pi] < 2) sp.sec[pi] = 'sword'; else sp.ai[pi] -= 2; }
    if (dy > 0) sp.ai[pi] = clamp(sp.ai[pi] + 2, 0, 9);
  }
  spRefresh(pi);
}
function spLock(pi) {
  if (!special || special.done[pi]) return;
  special.done[pi] = true; spRefresh(pi);
  if (special.done[0] && special.done[1]) {
    for (let i = 0; i < 2; i++) save.swords[i] = special.sw[i][special.si[i]];
    save.specialAt = save.rounds; writeSave();
    if (special.combined) {
      draft = { picks: [special.ab[0][special.ai[0]], special.ab[1][special.ai[1]]] };
      rollLeft = ROLL_EVERY; // the pick counts as your new roll
    }
    setTimeout(openDraft, 450);
  }
}
window.spChoose = spChoose; window.spLock = spLock;

function openSkins(ret) {
  skinsReturn = ret; state = 'skins';
  $('skinInfo').textContent = 'Rounds played: ' + save.rounds + '. Pick your skins - blade "Sword theme" follows whichever sword you pick. You can change again after round ' + (save.rounds + SKIN_EVERY) + '.';
  refreshSkinNames(); hideAll(); show('skins');
}
function refreshSkinNames() {
  for (let i = 0; i < 2; i++) {
    $('cname' + i).textContent = (save.skins[i].c + 1) + '/' + CHAR_SKINS.length + '  ' + CHAR_SKINS[save.skins[i].c].name;
    $('bname' + i).textContent = save.skins[i].b < 0 ? 'Sword theme (auto): ' + bladeFor(i).name : (save.skins[i].b + 1) + '/' + BLADE_SKINS.length + '  ' + BLADE_SKINS[save.skins[i].b].name;
  }
}
function drawPreviews() {
  for (let i = 0; i < 2; i++) {
    const c = $('prev' + i).getContext('2d'), sk = save.skins[i];
    c.clearRect(0, 0, 200, 200);
    const a = -0.2 + Math.sin(frame * 0.03) * 0.25, walk = frame * 0.12, cx = 78, cy = 112, ba = a + 0.95;
    drawBlade(c, cx + Math.cos(ba) * 40, cy + Math.sin(ba) * 40, ba, bladeFor(i), 1.45, frame);
    drawCharacter(c, cx, cy, 40, CHAR_SKINS[sk.c], a, frame, { walk, amt: 0.7 + 0.3 * Math.sin(frame * 0.02), blink: Math.max(0, Math.sin(frame * 0.05) * 3 - 2.2), mood: 'calm', lx: Math.sin(frame * 0.02) });
    drawHand(c, cx + Math.cos(ba) * 34, cy + Math.sin(ba) * 34, 40, CHAR_SKINS[sk.c], frame);
  }
}
for (const btn of document.querySelectorAll('[data-d]')) {
  btn.addEventListener('click', () => {
    const p = +btn.dataset.p, k = btn.dataset.k, d = +btn.dataset.d, n = k === 'c' ? CHAR_SKINS.length : BLADE_SKINS.length;
    if (k === 'b') save.skins[p].b = ((save.skins[p].b + 1 + d + n + 1) % (n + 1)) - 1; // -1 = sword theme
    else save.skins[p][k] = (save.skins[p][k] + d + n) % n;
    refreshSkinNames();
  });
}
for (const btn of document.querySelectorAll('.rnd')) {
  btn.addEventListener('click', () => {
    const p = +btn.dataset.p; save.skins[p].c = Math.floor(Math.random() * CHAR_SKINS.length); save.skins[p].b = Math.floor(Math.random() * (BLADE_SKINS.length + 1)) - 1; refreshSkinNames();
  });
}
$('btnSkinOk').addEventListener('click', () => {
  save.pickedAt = save.rounds; writeSave();
  if (skinsReturn === 'draft') openDraft(); else openMenu();
});

function openMenu() {
  state = 'menu'; hideAll(); show('menu');
  const un = skinsUnlocked();
  $('btnSkins').disabled = !un;
  const left = SKIN_EVERY - (save.rounds % SKIN_EVERY);
  $('skinLock').textContent = 'Rounds played: ' + save.rounds + (un ? '  -  skins unlocked!' : '  -  skins unlock in ' + left + ' round' + (left === 1 ? '' : 's'));
}
$('btnPlay').addEventListener('click', () => { if (needSkinPick()) openSkins('draft'); else openDraft(); });
$('btnSkins').addEventListener('click', () => openSkins('menu'));
$('btnReset').addEventListener('click', () => {
  if (window.confirm && !window.confirm('Reset rounds, swords and skins?')) return;
  save = defaultSave(); writeSave(); players[0].score = 0; players[1].score = 0; draft = null; rollLeft = 0; openMenu();
});

// ---------------- input + loop ----------------
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (state === 'draft' && special) {
    if (e.code === 'KeyA') spMove(0, -1, 0); else if (e.code === 'KeyD') spMove(0, 1, 0);
    else if (e.code === 'KeyW') spMove(0, 0, -1); else if (e.code === 'KeyS') spMove(0, 0, 1);
    else if (e.code === 'Space' || e.code === 'KeyE') spLock(0);
    if (e.code === 'ArrowLeft') spMove(1, -1, 0); else if (e.code === 'ArrowRight') spMove(1, 1, 0);
    else if (e.code === 'ArrowUp') spMove(1, 0, -1); else if (e.code === 'ArrowDown') spMove(1, 0, 1);
    else if (e.code === 'Quote') spLock(1);
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { keys = {}; });

resetBall();
players[0].x = players[0].homeX; players[0].y = players[0].homeY; players[1].x = players[1].homeX; players[1].y = players[1].homeY;
openMenu();
let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(100, now - last); last = now;
  while (acc >= 1000 / 60) { update(); acc -= 1000 / 60; }
  if (state === 'skins') drawPreviews(); else { draw(); if (state === 'draft') drawSwordCards(); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
