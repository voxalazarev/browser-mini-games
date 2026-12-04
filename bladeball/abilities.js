// ============================================================
// 100 abilities: 12 passives (always on, no button, no cooldown) and
// 88 actives (Q / .) whose cooldown grows with how strong they are.
// ============================================================
const ABILITIES = [];
let CAT = 'passive';
const CAT_STYLE = {
  passive: { icon: '\u2605', color: '#ffd400', label: 'PASSIVE' }, move: { icon: '\u00BB', color: '#4ad0ff', label: 'MOVEMENT' },
  defense: { icon: '\u25C8', color: '#3ddc84', label: 'DEFENSE' }, curve: { icon: '\u21BB', color: '#c77dff', label: 'CURVE' },
  ball: { icon: '\u25CF', color: '#ff9f43', label: 'BALL' }, enemy: { icon: '\u2716', color: '#ff6a8a', label: 'CONTROL' },
  arena: { icon: '\u2726', color: '#7fd8ff', label: 'ARENA' },
};
function act(name, power, desc, fn) {
  ABILITIES.push({ id: ABILITIES.length, name, kind: 'active', cat: CAT, power, cd: Math.round((5 + power * 2.1) * 10) / 10, desc, use: fn, mods: null });
}
function pas(name, desc, mods) {
  ABILITIES.push({ id: ABILITIES.length, name, kind: 'passive', cat: 'passive', power: 0, cd: 0, desc, use: null, mods });
}

// ---- helpers the abilities share (engine globals are resolved at call time) ----
function norm(v) { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; }
function opp(p) { return players[1 - p.i]; }
function walkDir(p) {
  const m = p.moveVec;
  if (m && (m.x || m.y)) return { x: m.x, y: m.y };
  const o = opp(p); return norm({ x: o.x - p.x, y: o.y - p.y });
}
function teleport(p, x, y) { p.x = clamp(x, ARENA.l + R, ARENA.r - R); p.y = clamp(y, ARENA.t + R, ARENA.b - R); }
function dash(p, dist, dir) { dir = dir || walkDir(p); p.push = { vx: dir.x * dist / 8, vy: dir.y * dist / 8, t: 8 }; }
function blink(p, dist) { const d = walkDir(p); teleport(p, p.x + d.x * dist, p.y + d.y * dist); burst(p.x, p.y, '#fff', 14, 3); }
function shove(p, fx, fy, dist) { const d = norm({ x: p.x - fx, y: p.y - fy }); p.push = { vx: d.x * dist / 8, vy: d.y * dist / 8, t: 8 }; }
function st(p, name, secs, v) { p.st[name] = { t: Math.round(secs * SEC), v: v === undefined ? 1 : v }; }
function shield(p, n, secs) { p.st.shield = { t: Math.round(secs * SEC), v: n }; }
function armNext(p, props, count, secs) { p.next = Object.assign({ count: count || 1, t: Math.round((secs || 10) * SEC) }, props); }
function spawnDecoys() {
  for (let k = 0; k < 6; k++) {
    const a = Math.random() * 6.28, s = 2 + Math.random() * 3;
    decoys.push({ x: ball.x, y: ball.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 420 });
  }
}

// ---------------- passives (12) ----------------
pas('Iron Will', 'Parry window +25%.', { parryWin: 1.25 });
pas('Long Reach', 'Parry range +30%.', { parryRange: 1.3 });
pas('Quick Hands', 'Parry cooldown -40%.', { parryCd: 0.6 });
pas('Fleet Foot', 'Move 15% faster.', { speed: 1.15 });
pas('Curve Master', 'Your curves are 1.6x stronger.', { curve: 1.6 });
pas('Calm Aura', 'Balls aimed at you are 8% slower.', { ballSlow: 0.92 });
pas('Heavy Hitter', 'Your parries send the ball 10% faster.', { hitPower: 1.1 });
pas('Lucky Guard', '15% chance any hit on you is deflected.', { lucky: 0.15 });
pas('Last Stand', 'Survive the first hit each round.', { lastStand: true });
pas('Steady Stance', 'Curves aimed at you are halved.', { curveResist: 0.5 });
pas('Combo Flow', 'Each parry widens your window 10% (up to 5 times).', { combo: true });
pas('Perfect Timing', 'Parrying a very close ball adds speed and curve.', { perfect: true });

CAT = 'move';
// ---------------- actives: movement (12) ----------------
act('Dash', 2, 'Burst forward in your walking direction.', (m) => dash(m, 170));
act('Blink', 3, 'Teleport a short way in your walking direction.', (m) => blink(m, 240));
act('Sprint', 2, '+60% speed for 3s.', (m) => st(m, 'speed', 3, 1.6));
act('Slipstream', 2, '+30% speed for 6s.', (m) => st(m, 'speed', 6, 1.3));
act('Phase Dash', 4, 'Dash while untouchable for 0.7s.', (m) => { dash(m, 200); st(m, 'ghost', 0.7); });
act('Retreat', 1, 'Hop away from the ball.', (m) => dash(m, 150, norm({ x: m.x - ball.x, y: m.y - ball.y })));
act('Mirror Step', 4, 'Teleport to the mirrored spot across the arena.', (m) => teleport(m, 2 * CX - m.x, 2 * CY - m.y));
act('Anchor', 2, 'Root yourself for 2s, parry window x1.7.', (m) => { st(m, 'root', 2); st(m, 'parryWin', 2, 1.7); });
act('Rocket Boots', 3, 'x2.1 speed for 2s.', (m) => st(m, 'speed', 2, 2.1));
act('Home Base', 2, 'Return to your start spot, briefly untouchable.', (m) => { teleport(m, m.homeX, m.homeY); st(m, 'ghost', 0.4); });
act('Whirlwind', 3, 'Blast the enemy away and gain speed.', (m, o) => { shove(o, m.x, m.y, 220); st(m, 'speed', 3, 1.3); });
act('Ghost Walk', 5, 'Untouchable and quick for 1.5s.', (m) => { st(m, 'ghost', 1.5); st(m, 'speed', 1.5, 1.25); });

CAT = 'defense';
// ---------------- actives: parry & defense (15) ----------------
act('Focus', 2, 'Parry window x1.8 for 4s.', (m) => st(m, 'parryWin', 4, 1.8));
act('Wide Guard', 2, 'Parry range x1.7 for 4s.', (m) => st(m, 'parryRange', 4, 1.7));
act('Hair Trigger', 3, 'No parry cooldown for 4s.', (m) => st(m, 'parryCd', 4, 0));
act('Auto Parry', 6, 'Parries automatically for 3s.', (m) => st(m, 'autoParry', 3));
act('Perfect Edge', 4, 'Huge parry window and range for 2s.', (m) => { st(m, 'parryWin', 2, 2.5); st(m, 'parryRange', 2, 1.3); });
act('Metronome', 3, 'Parry cooldown x0.3 for 6s.', (m) => st(m, 'parryCd', 6, 0.3));
act('Quick Recovery', 1, 'Reset your parry cooldown.', (m) => { m.parryCd = 0; });
act('Barrier', 3, 'Shield blocks 1 hit (6s).', (m) => shield(m, 1, 6));
act('Guardian Angel', 7, 'Shield blocks 1 hit (12s).', (m) => shield(m, 1, 12));
act('Aegis Pair', 9, 'Shield blocks 2 hits (12s).', (m) => shield(m, 2, 12));
act('Second Life', 9, 'Shield blocks 1 hit for the whole round.', (m) => shield(m, 1, 99));
act('Ghost Form', 5, 'Untouchable for 2s.', (m) => st(m, 'ghost', 2));
act('Spirit Cloak', 6, 'Untouchable for 3.5s.', (m) => st(m, 'ghost', 3.5));
act('Last Breath', 8, 'Untouchable for 5s and faster.', (m) => { st(m, 'ghost', 5); st(m, 'speed', 5, 1.2); });
act('Mirror Shield', 6, 'Shield that hurls the ball back 20% faster.', (m) => { shield(m, 1, 12); st(m, 'mirror', 12); });

CAT = 'curve';
// ---------------- actives: curve (9) ----------------
act('Hook Shot', 3, 'Next parry curves hard counter-clockwise.', (m) => armNext(m, { force: -1.0 }));
act('Banana Shot', 3, 'Next parry curves hard clockwise.', (m) => armNext(m, { force: 1.0 }));
act('Sidewinder', 3, 'Next parry: your walking curve x2.4.', (m) => armNext(m, { curveMult: 2.4 }));
act('Straight Arrow', 3, 'Next parry: dead straight and 15% faster.', (m) => armNext(m, { straight: true, power: 1.15 }));
act('Uncurl', 2, 'Straighten the ball right now.', () => { ball.curve = 0; });
act('Reverse Spin', 3, "Flip the ball's curve.", () => { ball.curve = Math.abs(ball.curve) > 0.05 ? -ball.curve * 1.2 : (Math.random() < 0.5 ? -0.7 : 0.7); });
act('Wild Spin', 4, 'Next parry: random heavy curve, 10% faster.', (m) => armNext(m, { force: 'rand', power: 1.1 }));
act('Boomerang', 5, 'Next parry: big looping curve, slightly slower.', (m) => armNext(m, { force: (Math.random() < 0.5 ? -1 : 1) * 1.35, power: 0.9 }));
act('Corkscrew', 5, 'Next 2 parries curve x1.9.', (m) => armNext(m, { curveMult: 1.9 }, 2, 12));

CAT = 'ball';
// ---------------- actives: ball control (22) ----------------
act('Time Slow', 5, 'Ball at 55% speed for 2.5s.', () => { ball.slow = { t: 150, v: 0.55 }; });
act('Stasis', 7, 'Freeze the ball for 1.2s.', () => { ball.freeze = 72; });
act('Chill', 4, 'Ball at 75% speed for 4s.', () => { ball.slow = { t: 240, v: 0.75 }; });
act('Calm Down', 4, "Cut the ball's speed by 30%.", () => { ball.speed = Math.max(BALL_BASE, ball.speed * 0.7); });
act('Brake Check', 3, 'Ball crawls (x0.4) for 0.8s.', () => { ball.slow = { t: 48, v: 0.4 }; });
act('Overclock', 6, 'Next parry +70% speed.', (m) => armNext(m, { power: 1.7 }));
act('Turbo Pitch', 4, 'Next parry +35% speed.', (m) => armNext(m, { power: 1.35 }));
act('Overcharge', 8, 'Next 3 parries +25% speed.', (m) => armNext(m, { power: 1.25 }, 3, 15));
act('Reflect', 7, 'Instantly bat away a close ball.', (m) => {
  if (ball.target === m && Math.hypot(ball.x - m.x, ball.y - m.y) < 190) doParry(m, { free: true });
  else addPopup(m.x, m.y - 34, 'whiff', '#aaa');
});
act('Teleport Ball', 5, 'Ball jumps next to the enemy.', (m, o) => {
  const a = Math.random() * 6.28;
  ball.x = clamp(o.x + Math.cos(a) * 300, ARENA.l, ARENA.r); ball.y = clamp(o.y + Math.sin(a) * 300, ARENA.t, ARENA.b);
});
act('Pocket Ball', 6, 'Catch a close ball, then throw it.', (m) => { if (ball.target === m && Math.hypot(ball.x - m.x, ball.y - m.y) < 240) ball.hold = { t: 55, by: m }; });
act('Orbit', 5, 'Ball circles you for 1.5s before striking.', (m) => { if (ball.target === m) ball.orbit = { t: 90, a: Math.atan2(ball.y - m.y, ball.x - m.x) }; });
act('Gravity Well', 6, 'Drag the ball to the center and stall it.', () => { ball.x = CX; ball.y = CY; ball.freeze = 60; });
act('Wobble', 3, 'Ball wobbles unpredictably for 3s.', () => { ball.wobble = 180; });
act('Ghost Ball', 3, 'Ball is invisible for 2.5s.', () => { ball.invis = 150; });
act('Mini Ball', 3, 'Ball shrinks for 5s.', () => { ball.size = { t: 300, v: 0.55 }; });
act('Beach Ball', 1, 'Ball grows huge for 4s.', () => { ball.size = { t: 240, v: 2 }; });
act('Decoys', 4, 'Spawn 6 fake balls.', () => spawnDecoys());
act('Jitter', 3, 'Ball speed pulses wildly for 3s.', () => { ball.jitter = 180; });
act('Predator', 6, 'Ball flying at the enemy is 30% faster for 4s.', (m) => st(m, 'predator', 4, 1.3));
act('Tractor Beam', 5, 'Pull the ball toward you for 2s.', (m) => { ball.pull = { who: m, t: 120 }; });
act('Rewind', 6, 'Send the ball back 1 second in time.', () => {
  const h = ball.hist;
  if (h.length > 20) { const q = h[Math.max(0, h.length - 60)]; ball.x = q.x; ball.y = q.y; }
});

CAT = 'enemy';
// ---------------- actives: enemy control (22) ----------------
act('Stun', 8, "Enemy can't move or parry for 1.1s.", (m, o) => st(o, 'stun', 1.1));
act('Root', 6, "Enemy can't move for 2.5s.", (m, o) => st(o, 'root', 2.5));
act('Slow Field', 4, 'Enemy at 55% speed for 3s.', (m, o) => st(o, 'slow', 3, 0.55));
act('Mud', 3, 'Enemy at 70% speed for 5s.', (m, o) => st(o, 'slow', 5, 0.7));
act('Confusion', 5, 'Enemy controls reversed for 3s.', (m, o) => st(o, 'confuse', 3));
act('Disorient', 6, 'Enemy controls reversed for 5s.', (m, o) => st(o, 'confuse', 5));
act('Silence', 4, 'Enemy abilities disabled for 6s.', (m, o) => st(o, 'silence', 6));
act('Jam', 5, 'Enemy parry cooldown x2.5 for 6s.', (m, o) => st(o, 'parryCd', 6, 2.5));
act('Narrow Window', 5, 'Enemy parry window x0.55 for 5s.', (m, o) => st(o, 'parryWin', 5, 0.55));
act('Short Reach', 5, 'Enemy parry range x0.6 for 5s.', (m, o) => st(o, 'parryRange', 5, 0.6));
act('Shove', 2, 'Knock the enemy back.', (m, o) => shove(o, m.x, m.y, 260));
act('Yank', 2, 'Pull the enemy toward you.', (m, o) => shove(o, m.x, m.y, -260));
act('Swap', 4, 'Swap places with the enemy.', (m, o) => { const x = m.x, y = m.y; teleport(m, o.x, o.y); teleport(o, x, y); });
act('Scatter', 3, 'Teleport the enemy somewhere random.', (m, o) => teleport(o, ARENA.l + Math.random() * (ARENA.r - ARENA.l), ARENA.t + Math.random() * (ARENA.b - ARENA.t)));
act('Drunk', 4, 'Enemy staggers randomly for 4s.', (m, o) => st(o, 'drift', 4));
act('Nullify', 9, 'Enemy cannot parry for 1.5s.', (m, o) => st(o, 'noParry', 1.5));
act('Heavy Chains', 6, 'Enemy at 40% speed for 4s.', (m, o) => st(o, 'slow', 4, 0.4));
act('Cripple Parry', 6, 'Enemy parry is weak and slow for 4s.', (m, o) => { st(o, 'parryWin', 4, 0.4); st(o, 'parryCd', 4, 1.6); });
act('Static Shock', 4, 'Enemy nearly frozen for 1.5s.', (m, o) => { st(o, 'slow', 1.5, 0.2); shove(o, m.x, m.y, 60); });
act('Tangle', 5, 'Root the enemy 1.2s and shrink their reach.', (m, o) => { st(o, 'root', 1.2); st(o, 'parryRange', 3, 0.7); });
act('Dizzy Spell', 5, 'Reverse controls and stagger the enemy for 2s.', (m, o) => { st(o, 'confuse', 2); st(o, 'drift', 2); });
act('Tunnel Vision', 4, 'Enemy reach and speed shrink for 4s.', (m, o) => { st(o, 'parryRange', 4, 0.8); st(o, 'slow', 4, 0.85); });

CAT = 'arena';
// ---------------- actives: arena (8) ----------------
act('Black Hole', 6, 'Pull ball and players to the center for 2.5s.', () => { arenaFx.hole = 150; });
act('Earthquake', 3, 'Everyone is jostled for 3s.', () => { arenaFx.quake = 180; });
act('Tornado', 5, 'Wind bends the ball for 3s.', () => { ball.windCurve = 180; });
act('Shrink Arena', 4, 'Walls close in for 8s.', () => { arenaFx.shrink = 480; });
act('Fog', 3, 'Darkness covers the arena for 4s.', () => { arenaFx.fog = 240; });
act('Lightning', 5, "Call a bolt on the enemy's position.", (m, o) => zones.push({ type: 'bolt', x: o.x, y: o.y, r: 95, t: 60, owner: m }));
act('Mines', 4, 'Drop 3 mines around the enemy.', (m, o) => {
  for (let k = 0; k < 3; k++) {
    const a = Math.random() * 6.28, d = 70 + Math.random() * 90;
    zones.push({ type: 'mine', x: clamp(o.x + Math.cos(a) * d, ARENA.l + 20, ARENA.r - 20), y: clamp(o.y + Math.sin(a) * d, ARENA.t + 20, ARENA.b - 20), r: 26, t: 900, owner: m });
  }
});
act('Slime Trail', 4, 'Leave slowing slime behind you for 5s.', (m) => st(m, 'trail', 5));
