'use strict';
// ---------------------------------------------------------------------------
// Rendering: skeletal shaded fighters, maps, effects, HUD, lobby
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;
const rad = d => d * Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const lerpA = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const PCOL = ['#4aa8ff', '#ff5a5a'];

// ---- colour helpers (shade() lightens k>0 / darkens k<0; TINT flashes to white) ----
const _cc = new Map();
let TINT = 0;
function rgb(h) {
  let v = _cc.get(h);
  if (!v) { const n = parseInt(h.slice(1), 16); v = [n >> 16 & 255, n >> 8 & 255, n & 255]; _cc.set(h, v); }
  return v;
}
function shade(h, k) {
  const [r, g, b] = rgb(h), t = k > 0 ? 255 : 0, a = Math.abs(k);
  let R = r + (t - r) * a, G = g + (t - g) * a, B = b + (t - b) * a;
  if (TINT > 0) { R += (255 - R) * TINT; G += (255 - G) * TINT; B += (255 - B) * TINT; }
  return `rgb(${R | 0},${G | 0},${B | 0})`;
}
const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };

// ---- pose keyframes: [frontArm1, frontArm2, backArm1, backArm2, frontLeg1, frontLeg2, backLeg1, backLeg2, lean, crouch, weaponOffset]
const KF = { idle: [48, 72, 28, 98, 14, -8, -14, -6, 4, 0, 100] };
const ANI = {
  punch: [[-55, 115, 45, 70, 24, -22, -24, -10, -14, 8, 0], [95, 4, 40, 100, 42, -10, -36, -8, 24, 12, 0]],
  rapid: [[60, 100, 40, 110, 26, -14, -26, -8, 6, 10, 0], [96, 4, 60, 100, 30, -10, -30, -8, 16, 10, 0]],
  krapid: [[60, 80, 40, 90, 20, -70, -30, -10, -6, 6, 0], [60, 80, 40, 90, 100, -5, 100, -5, -12, 6, 0]],
  kick: [[40, 70, 20, 90, -35, -70, 20, -4, -8, 0, 0], [35, 70, 0, 70, 100, -4, -22, -6, -20, 0, 0]],
  upper: [[-25, 55, 40, 90, 26, -18, -26, -10, 0, 24, 0], [172, 4, 40, 90, 12, -8, -22, -5, -10, 0, 0]],
  swing: [[-150, 40, -135, 55, 22, -10, -26, -10, -24, 6, -60], [80, 6, 76, 10, 40, -10, -38, -8, 30, 12, -12]],
  cast: [[70, 50, 60, 60, 10, -6, -10, -6, 0, 0, 60], [92, 0, 88, 0, 12, -5, -12, -5, 8, 0, 0]],
  psy: [[120, 10, 125, 10, 6, -4, -6, -4, -4, 0, 0], [150, 0, 155, 0, 6, -4, -6, -4, -6, 0, 0]],
  shoot: [[75, 45, 30, 90, 16, -8, -18, -6, 4, 6, 0], [92, 0, 86, 6, 18, -10, -24, -6, 10, 8, 0]],
  grab: [[60, 50, 52, 60, 20, -12, -20, -8, 6, 8, 0], [96, 0, 92, 4, 32, -10, -32, -8, 18, 10, 0]],
  guard: [[100, 130, 95, 125, 28, -30, -28, -20, -6, 20, 60], [100, 130, 95, 125, 28, -30, -28, -20, -6, 20, 60]],
};

function actPose(p) {
  const a = p.act, m = a.m, t = a.t, an = ANI[m.an] || ANI.punch;
  if (m.kind === 'counter') return a.trig ? lerpA(an[0], ANI.punch[1], ease(a.rt / .08)) : an[0];
  let w0, w1;
  if (m.win) { w0 = m.win[0]; w1 = m.win[1]; }
  else if (m.shots) { w0 = m.shots[0].t; w1 = m.shots[m.shots.length - 1].t + .2; }
  else { w0 = m.st || .3; w1 = w0 + .3; }
  if (m.kind === 'grab' && a.got) return lerpA(an[1], an[0], .5 + .5 * Math.sin(a.gt * 22) * .5);
  if (t < w0) return lerpA(KF.idle, an[0], ease(t / Math.max(.05, w0)));
  if (t < w1) {
    if (m.rehit && (m.an === 'rapid' || m.an === 'krapid')) {
      const s = (Math.sin(t * Math.PI / m.rehit) + 1) / 2, o = an[1].slice(), k = m.an === 'krapid' ? 4 : 0;
      for (let i = 0; i < 2; i++) { o[k + i] = an[0][k + i] + (an[1][k + i] - an[0][k + i]) * s; o[k + i + 2] = an[0][k + i + 2] + (an[1][k + i + 2] - an[0][k + i + 2]) * (1 - s); }
      return o;
    }
    return lerpA(an[0], an[1], ease((t - w0) / .07));
  }
  return lerpA(an[1], KF.idle, ease((t - w1) / .35));
}

function getPose(p) {
  const T = p.t || 0, ch = CH[p.ch];
  let a, rot = 0, dy = 0;
  if (p.held) {
    const s = Math.sin(T * 14);
    a = [150 + s * 12, 10, 160 - s * 12, 10, 8 + s * 6, 10, -8 - s * 6, 10, -8, 0, 0];
    if (p.held.act && p.held.act.m.drag && p.held.act.m.spin === undefined) { rot = -Math.PI / 2; dy = p.h * .42; a = [160, 10, 150, 10, 4, 4, -4, 4, 0, 0, 0]; }
  } else if (p.stun > 0 || p.rag) {
    const s = Math.sin(T * 18);
    a = [130 + s * 30, -20, 100 - s * 30, -20, 50 + s * 20, -30, -30 - s * 20, -10, -20, 0, 0];
    rot = p.spin || 0;
  } else if (p.act) {
    a = actPose(p);
    const m = p.act.m, t = p.act.t;
    if (m.spin) {
      const w0 = m.win ? m.win[0] : 0, w1 = m.win ? m.win[1] : (m.thr ? m.thr.t : 1);
      const k = m.kind === 'grab' ? clamp(p.act.gt / (m.thr.t), 0, 1) : clamp((t - w0) / (w1 - w0), 0, 1);
      rot = TAU * m.spin * k;
    }
    if (m.dive && p.act.dir && p.act.diving) { rot = Math.atan2(p.act.dir[0], -p.act.dir[1]); a = [172, 0, 168, 0, -6, -8, -10, -8, 0, 0, 0]; }
  } else if (p.dashT > 0) a = [-60, 40, -40, 30, 50, -30, -50, -20, 34, 10, 0];
  else if (!p.onGround) {
    if (p.wallDir) a = [170, 10, 60, 40, 30, -40, 10, -20, 0, 0, 0];
    else if (p.vy < 0) a = [100, 30, 70, 40, 50, -70, -10, -50, 6, 0, 0];
    else a = [130, 20, 110, 30, 30, -20, -20, -10, 0, 0, 0];
  } else if (Math.abs(p.vx) > 40) {
    const ph = p.runT, s = Math.sin(ph), c = Math.cos(ph);
    a = [55 * s + 10, 60, -55 * s + 10, 60, -55 * s, -(20 + 45 * (.5 + .5 * c)), 55 * s, -(20 + 45 * (.5 - .5 * c)), 12, 4 * Math.abs(c), 60];
  } else {
    const s = Math.sin(T * 3);
    a = KF.idle.slice(); a[0] += s * 3; a[2] += s * 3; a[9] = s * 1.5;
  }
  if (ch.hover && p.onGround && !p.stun && !p.act) { dy = -12 + Math.sin(T * 3) * 3; a = a.slice(); a[4] = 6; a[5] = -6; a[6] = -6; a[7] = -4; }
  return { a, rot, dy };
}

// ---- character drawing ----
function limb(c, x, y, a1, a2, l1, l2) {
  const ex = x + Math.sin(rad(a1)) * l1, ey = y + Math.cos(rad(a1)) * l1;
  return [ex, ey, ex + Math.sin(rad(a1 + a2)) * l2, ey + Math.cos(rad(a1 + a2)) * l2];
}
function drawLimb(c, x, y, pt, w, col, tip, tipFrac) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(pt[0], pt[1]); c.lineTo(pt[2], pt[3]);
  c.strokeStyle = shade(col, -.5); c.lineWidth = w + 2.5; c.stroke();
  c.strokeStyle = shade(col, 0); c.lineWidth = w; c.stroke();
  c.save(); c.translate(-w * .16, -w * .16);
  c.strokeStyle = shade(col, .4); c.globalAlpha *= .45; c.lineWidth = w * .3; c.stroke(); c.restore();
  if (tip) {
    const sx = pt[0] + (pt[2] - pt[0]) * (1 - tipFrac), sy = pt[1] + (pt[3] - pt[1]) * (1 - tipFrac);
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(pt[2], pt[3]);
    c.strokeStyle = shade(tip, -.5); c.lineWidth = w + 4; c.stroke();
    c.strokeStyle = shade(tip, 0); c.lineWidth = w + 1.5; c.stroke();
  }
}
function spikes(c, hr, col, n, len, a0, a1, back) {
  c.fillStyle = shade(col, 0); c.strokeStyle = shade(col, -.5); c.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const th = a0 + (a1 - a0) * i / (n - 1), tl = th - (back || .25);
    const L = hr + len * (.75 + .25 * Math.sin(i * 2.3));
    c.beginPath();
    c.moveTo(Math.cos(th - .3) * hr * .95, Math.sin(th - .3) * hr * .95);
    c.lineTo(Math.cos(tl) * L, Math.sin(tl) * L);
    c.lineTo(Math.cos(th + .3) * hr * .95, Math.sin(th + .3) * hr * .95);
    c.closePath(); c.fill(); c.stroke();
  }
}
function drawWeapon(c, ch, hx, hy, ang, S, p) {
  const dx = Math.sin(rad(ang)), dy = Math.cos(rad(ang)), nx = dy, ny = -dx;
  c.save(); c.translate(hx, hy);
  if (ch.prop === 'bat') {
    const L = S * .5, w0 = S * .018, w1 = S * .05;
    c.beginPath(); c.moveTo(-nx * w0 - dx * S * .08, -ny * w0 - dy * S * .08);
    c.lineTo(-nx * w0 + dx * L * .3, -ny * w0 + dy * L * .3); c.lineTo(-nx * w1 + dx * L, -ny * w1 + dy * L);
    c.lineTo(nx * w1 + dx * L, ny * w1 + dy * L); c.lineTo(nx * w0 + dx * L * .3, ny * w0 + dy * L * .3); c.lineTo(nx * w0 - dx * S * .08, ny * w0 - dy * S * .08);
    c.closePath();
    const g = c.createLinearGradient(-nx * w1, -ny * w1, nx * w1, ny * w1);
    g.addColorStop(0, shade('#8a5a2a', -.2)); g.addColorStop(.5, shade('#c48a4a', 0)); g.addColorStop(1, shade('#6b4220', -.2));
    c.fillStyle = g; c.fill(); c.strokeStyle = shade('#2a1608', 0); c.lineWidth = 1.5; c.stroke();
    c.fillStyle = shade('#d8d8e0', 0);
    for (let i = 0; i < 4; i++) { const k = .55 + i * .1; c.beginPath(); c.arc(dx * L * k, dy * L * k, 2.2, 0, TAU); c.fill(); }
  } else if (ch.prop === 'sword') {
    const L = S * .78;
    c.lineCap = 'round';
    c.strokeStyle = shade('#222230', 0); c.lineWidth = 5; c.beginPath(); c.moveTo(-dx * S * .1, -dy * S * .1); c.lineTo(dx * S * .06, dy * S * .06); c.stroke();
    c.strokeStyle = shade('#d6b34a', 0); c.lineWidth = 3; c.beginPath(); c.moveTo(dx * S * .07 - nx * 7, dy * S * .07 - ny * 7); c.lineTo(dx * S * .07 + nx * 7, dy * S * .07 + ny * 7); c.stroke();
    if (p && p.act) { c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba('#7fe3ff', .5); c.lineWidth = 9; c.beginPath(); c.moveTo(dx * S * .08, dy * S * .08); c.lineTo(dx * L, dy * L); c.stroke(); c.globalCompositeOperation = 'source-over'; }
    c.strokeStyle = shade('#e8eef8', 0); c.lineWidth = 4; c.beginPath(); c.moveTo(dx * S * .08, dy * S * .08); c.lineTo(dx * L, dy * L); c.stroke();
    c.strokeStyle = shade('#ffffff', 0); c.lineWidth = 1.5; c.beginPath(); c.moveTo(dx * S * .1 - nx, dy * S * .1 - ny); c.lineTo(dx * L * .96 - nx, dy * L * .96 - ny); c.stroke();
  } else if (ch.prop === 'guns') {
    const L = S * .17;
    c.strokeStyle = shade('#15151b', 0); c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(dx * L, dy * L); c.stroke();
    c.strokeStyle = shade('#6b6b78', 0); c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(dx * L, dy * L); c.stroke();
    if (p && p.muzzle > 0) {
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(dx * L, dy * L, 0, dx * L, dy * L, 24);
      g.addColorStop(0, 'rgba(255,240,160,1)'); g.addColorStop(1, 'rgba(255,120,20,0)');
      c.fillStyle = g; c.beginPath(); c.arc(dx * L, dy * L, 24, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over';
    }
  }
  c.restore();
}

function drawHead(c, ch, hr, p, T) {
  c.save();
  // hair behind head
  const hs = ch.hs, hc = ch.hair;
  if (hs === 'pony') {
    const w = Math.sin(T * 5 + (p.vx || 0) * .01) * hr * .3;
    c.strokeStyle = shade(hc, -.4); c.lineWidth = hr * .5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-hr * .7, -hr * .5); c.quadraticCurveTo(-hr * 2, -hr * .3 + w, -hr * 2.2, hr * .9 + w); c.stroke();
    c.strokeStyle = shade(hc, 0); c.lineWidth = hr * .36; c.stroke();
  }
  if (hs === 'wild') spikes(c, hr, hc, 9, hr * 1.2, -TAU * .56, -TAU * .02, .35);
  if (hs === 'spiky') spikes(c, hr, hc, 7, hr * .95, -TAU * .55, -TAU * .06, .3);
  if (hs === 'messy') spikes(c, hr, hc, 6, hr * .55, -TAU * .55, -TAU * .08, .3);
  // face
  const g = c.createRadialGradient(-hr * .3, -hr * .35, hr * .1, 0, 0, hr * 1.15);
  g.addColorStop(0, shade(ch.skin, .25)); g.addColorStop(.6, shade(ch.skin, 0)); g.addColorStop(1, shade(ch.skin, -.35));
  c.fillStyle = g; c.strokeStyle = shade(ch.skin, -.55); c.lineWidth = 1.6;
  c.beginPath(); c.arc(0, 0, hr, 0, TAU); c.fill(); c.stroke();
  // hair cap
  if (hc && hs !== 'bald' && hs !== 'helmet') {
    c.fillStyle = shade(hc, 0); c.beginPath(); c.arc(0, 0, hr * 1.04, -TAU * .52, -TAU * .08); c.quadraticCurveTo(hr * .5, -hr * .5, -hr * .1, -hr * .45); c.quadraticCurveTo(-hr * .8, -hr * .3, -hr * 1.04 * .98, -hr * .02); c.fill();
    c.fillStyle = shade(hc, .3); c.globalAlpha *= .4; c.beginPath(); c.ellipse(-hr * .1, -hr * .75, hr * .5, hr * .15, -.3, 0, TAU); c.fill(); c.globalAlpha = Math.min(1, c.globalAlpha / .4);
  }
  if (hs === 'bald') { c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-hr * .25, -hr * .55, hr * .28, hr * .13, -.5, 0, TAU); c.fill(); }
  if (hs === 'topknot') { c.fillStyle = shade(hc, 0); c.beginPath(); c.arc(-hr * .55, -hr * 1.25, hr * .38, 0, TAU); c.fill(); c.fillRect(-hr * .6, -hr * 1.1, hr * .12, hr * .3); }
  if (hs === 'curly') { c.fillStyle = shade(hc, 0); c.strokeStyle = shade(hc, -.5); c.lineWidth = 1; for (let i = 0; i < 8; i++) { const th = -TAU * .56 + i * (TAU * .5 / 7); c.beginPath(); c.arc(Math.cos(th) * hr * .98, Math.sin(th) * hr * .98, hr * .36, 0, TAU); c.fill(); c.stroke(); } c.beginPath(); c.arc(-hr * .9, hr * .2, hr * .3, 0, TAU); c.fill(); }
  if (hs === 'helmet') {
    c.fillStyle = shade('#3d56b8', 0); c.strokeStyle = shade('#1a2a70', 0); c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, hr * 1.1, Math.PI, 0); c.lineTo(hr * 1.1, -hr * .15); c.lineTo(-hr * 1.1, -hr * .15); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = shade('#ffd166', 0); c.fillRect(-hr * 1.1, -hr * .35, hr * 2.2, hr * .2);
    c.strokeStyle = shade('#ffd166', 0); c.lineWidth = 2; c.beginPath(); c.moveTo(-hr * .5, -hr * 1.1); c.lineTo(-hr * .7, -hr * 1.7); c.stroke(); c.fillStyle = shade('#ff5a5a', 0); c.beginPath(); c.arc(-hr * .7, -hr * 1.7, 3, 0, TAU); c.fill();
  }
  if (ch.horns) { c.fillStyle = shade('#d9d2e8', 0); c.strokeStyle = shade('#4a3570', 0); c.lineWidth = 1.2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * hr * .35 - hr * .2, -hr * .85); c.quadraticCurveTo(s * hr * .8 - hr * .3, -hr * 1.6, s * hr * 1.1 - hr * .3, -hr * 1.4); c.quadraticCurveTo(s * hr * .6 - hr * .2, -hr * 1.2, s * hr * .1 - hr * .2, -hr * .75); c.fill(); c.stroke(); } }
  // eyes
  const hurt = p.stun > 0 || p.held;
  const eyeCol = ch.id === 'monster' ? '#ff2a4a' : ch.id === 'genos' ? '#ffcc33' : '#15151c';
  c.fillStyle = '#fff';
  for (const ex of [hr * .22, hr * .66]) {
    if (hurt) { c.strokeStyle = '#15151c'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(ex - 3, -hr * .2 - 3); c.lineTo(ex + 3, -hr * .2 + 3); c.moveTo(ex + 3, -hr * .2 - 3); c.lineTo(ex - 3, -hr * .2 + 3); c.stroke(); continue; }
    if (ch.id === 'saitama') { c.fillStyle = '#15151c'; c.beginPath(); c.arc(ex, -hr * .12, hr * .09, 0, TAU); c.fill(); continue; }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, -hr * .12, hr * .15, hr * .17, 0, 0, TAU); c.fill();
    c.fillStyle = eyeCol; if (ch.id === 'monster') { c.shadowColor = '#f24'; c.shadowBlur = 8; }
    c.beginPath(); c.arc(ex + hr * .05, -hr * .12, hr * .09, 0, TAU); c.fill(); c.shadowBlur = 0;
  }
  c.strokeStyle = '#15151c'; c.lineWidth = 1.6; c.beginPath();
  const angry = ch.id !== 'saitama' && !hurt;
  c.moveTo(hr * .05, -hr * (angry ? .5 : .38)); c.lineTo(hr * .4, -hr * .36); c.moveTo(hr * .5, -hr * .36); c.lineTo(hr * .85, -hr * (angry ? .28 : .4)); c.stroke();
  c.beginPath();
  if (hurt || (p.act && p.act.t < .5)) { c.ellipse(hr * .5, hr * .5, hr * .18, hr * .12, 0, 0, TAU); c.fillStyle = '#4a1a1a'; c.fill(); } else { c.moveTo(hr * .25, hr * .5); c.lineTo(hr * .75, hr * (ch.id === 'saitama' ? .5 : .45)); c.stroke(); }
  if (ch.id === 'monster') { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(hr * .35, hr * .46); c.lineTo(hr * .42, hr * .75); c.lineTo(hr * .5, hr * .47); c.fill(); }
  if (ch.scar) { c.strokeStyle = '#d83a3a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(hr * .1, -hr * .5); c.lineTo(hr * .5, hr * .3); c.stroke(); c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(hr * (.15 + i * .13) - 3, -hr * (.35 - i * .25) ); c.lineTo(hr * (.15 + i * .13) + 3, -hr * (.35 - i * .25) + 3); c.stroke(); } }
  c.restore();
}

function drawChar(c, p, alpha) {
  const ch = CH[p.ch], S = p.h, f = p.face, pz = getPose(p), A = pz.a, T = p.t || 0;
  TINT = p.flashT > 0 ? clamp(p.flashT * 5, 0, .8) : 0;
  c.save(); c.translate(p.x, p.y + pz.dy); c.scale(f, 1);
  if (alpha !== undefined) c.globalAlpha *= alpha;
  if (p.vanish > 0) c.globalAlpha *= .18 + .5 * (1 - clamp(p.vanish, 0, 1));
  // aura
  const glow = (p.glow || 0) + (ch.id === 'monster' ? .25 : 0) + (ch.id === 'tatsumaki' ? .15 : 0);
  if (glow > 0 || p.act) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const R = S * (.85 + .1 * Math.sin(T * 12)), g = c.createRadialGradient(0, -S * .5, S * .1, 0, -S * .5, R);
    const k = clamp(glow + (p.act ? .22 : 0), 0, .8);
    g.addColorStop(0, rgba(ch.aura, k)); g.addColorStop(1, rgba(ch.aura, 0));
    c.fillStyle = g; c.beginPath(); c.arc(0, -S * .5, R, 0, TAU); c.fill(); c.restore();
  }
  if (pz.rot) { c.translate(0, -S * .5); c.rotate(pz.rot); c.translate(0, S * .5); }
  const lean = rad(A[8]), crouch = A[9], hipY = -S * .46 + crouch;
  const hip = [0, hipY], shd = S * .32, sh = [Math.sin(lean) * shd, hipY - Math.cos(lean) * shd];
  const hr = S * (ch.id === 'emperor' ? .15 : .115);
  const hd = [sh[0] + Math.sin(lean) * hr * 1.1 + hr * .15, sh[1] - Math.cos(lean) * hr * 1.2 - hr * .2];
  const UL = S * .17, FL = S * .17, TH = S * .235, SHN = S * .225, aw = S * .075, lw = S * (ch.id === 'samurai' ? .13 : .095);
  const wide = ch.id === 'monster' ? 1.25 : 1;
  const nrm = [Math.cos(lean), Math.sin(lean)];

  // cape / scarf
  const flow = clamp(-(p.vx || 0) * f * .02, -14, 20) + Math.sin(T * 7) * 3;
  if (ch.cape) {
    const cg = c.createLinearGradient(-S * .4, 0, S * .1, 0); cg.addColorStop(0, shade(ch.cape, -.3)); cg.addColorStop(1, shade(ch.cape, 0));
    c.fillStyle = cg; c.strokeStyle = shade(ch.cape, -.5); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(sh[0] - 3, sh[1] + 2);
    c.quadraticCurveTo(sh[0] - S * .25 - flow, sh[1] + S * .2, sh[0] - S * .38 - flow * 1.6, hipY + S * .38 + Math.sin(T * 6) * 4);
    c.lineTo(sh[0] - S * .2 - flow, hipY + S * .42 + Math.sin(T * 6 + 1) * 4);
    c.quadraticCurveTo(sh[0] - S * .06, hipY, sh[0] + 3, sh[1] + S * .15); c.closePath(); c.fill(); c.stroke();
  }
  if (ch.scarf) {
    c.strokeStyle = shade(ch.scarf, -.3); c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(sh[0], sh[1] - 2); c.quadraticCurveTo(sh[0] - S * .25 - flow, sh[1] + S * .02 + Math.sin(T * 8) * 4, sh[0] - S * .5 - flow * 1.8, sh[1] + S * .1 + Math.sin(T * 8 + 1) * 8); c.stroke();
    c.strokeStyle = shade(ch.scarf, .1); c.lineWidth = 4; c.stroke();
  }
  if (ch.pack) { c.fillStyle = shade('#4d6bd1', -.2); c.strokeStyle = shade('#1a2a70', 0); c.lineWidth = 1.5; c.fillRect(sh[0] - S * .27, sh[1] + 2, S * .2, S * .3); c.strokeRect(sh[0] - S * .27, sh[1] + 2, S * .2, S * .3); c.fillStyle = '#ffd166'; c.fillRect(sh[0] - S * .22, sh[1] + 8, 4, 4); c.fillStyle = '#ff5a5a'; c.fillRect(sh[0] - S * .22, sh[1] + 16, 4, 4); }

  if (p.act && p.act.m.spider) {
    c.strokeStyle = '#9aa4b8'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let k = 0; k < 4; k++) {
      const a0 = -2.3 + k * .55 + Math.sin(T * 12 + k) * .18, kx2 = sh[0] + Math.cos(a0) * S * .35, ky2 = sh[1] + 6 + Math.sin(a0) * S * .35 - S * .12, hx2 = kx2 + Math.cos(a0 + .8) * S * .3, hy2 = ky2 + Math.sin(a0 + .8) * S * .3 + S * .1;
      c.beginPath(); c.moveTo(sh[0] - 4, sh[1] + 8); c.lineTo(kx2, ky2); c.lineTo(hx2, hy2); c.strokeStyle = '#1b1f2b'; c.lineWidth = 6; c.stroke(); c.strokeStyle = '#aab4c8'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#ff5a5a'; c.beginPath(); c.arc(hx2, hy2, 2.5, 0, TAU); c.fill();
    }
  }
  // back arm + leg
  const bsx = sh[0] - 2 * wide, bsy = sh[1] + S * .03;
  const bArm = limb(c, bsx, bsy, A[2], A[3], UL, FL);
  drawLimb(c, bsx, bsy, bArm, aw * wide, shade(ch.sleeve, -.22), shade(ch.glove, -.2), .5);
  const bhx = hip[0] - S * .03, bLeg = limb(c, bhx, hipY, A[6], A[7], TH, SHN);
  drawLimb(c, bhx, hipY, bLeg, lw * wide, shade(ch.pants, -.22), shade(ch.boot, -.2), .35);
  if (ch.prop === 'guns') drawWeapon(c, ch, bArm[2], bArm[3], A[2] + A[3], S, null);

  // torso
  const sw = S * .14 * wide, hw = S * .1 * wide;
  const shL = [sh[0] - nrm[0] * sw, sh[1] - nrm[1] * sw], shR = [sh[0] + nrm[0] * sw, sh[1] + nrm[1] * sw];
  const hL = [hip[0] - hw, hipY], hR = [hip[0] + hw, hipY];
  const tg = c.createLinearGradient(hip[0] - sw, 0, hip[0] + sw, 0);
  tg.addColorStop(0, shade(ch.suit, -.4)); tg.addColorStop(.45, shade(ch.suit, 0)); tg.addColorStop(.8, shade(ch.suit, .25)); tg.addColorStop(1, shade(ch.suit, -.15));
  c.fillStyle = tg; c.strokeStyle = shade(ch.suit, -.55); c.lineWidth = 2; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(shL[0], shL[1]); c.lineTo(shR[0], shR[1]); c.lineTo(hR[0], hR[1]); c.lineTo(hL[0], hL[1]); c.closePath(); c.fill(); c.stroke();
  // belt / details
  c.fillStyle = shade(ch.acc, 0);
  if (ch.id === 'saitama') { c.fillRect(hL[0] - 1, hipY - 4, hw * 2 + 2, 6); }
  else if (ch.id === 'garou') { c.strokeStyle = shade(ch.acc, 0); c.lineWidth = 5; c.beginPath(); c.moveTo(shL[0] + 3, shL[1] + 4); c.lineTo(hR[0], hipY - 3); c.stroke(); }
  else if (ch.id === 'monster') { c.strokeStyle = shade('#2c1f45', 0); c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(sh[0] - sw * .6, sh[1] + S * (.07 + i * .06)); c.lineTo(sh[0] + sw * .6, sh[1] + S * (.07 + i * .06)); c.stroke(); } c.strokeStyle = '#ff3b5c'; c.shadowColor = '#f26'; c.shadowBlur = 6; c.lineWidth = 2; c.beginPath(); c.moveTo(sh[0] - 2, sh[1] + 4); c.lineTo(sh[0] + 4, sh[1] + S * .18); c.stroke(); c.shadowBlur = 0; }
  else if (ch.id === 'genos') {
    const cx = sh[0] + 1, cy = sh[1] + S * .1, g = c.createRadialGradient(cx, cy, 1, cx, cy, S * .09);
    g.addColorStop(0, '#fff6c8'); g.addColorStop(.5, '#ffb02e'); g.addColorStop(1, 'rgba(255,100,0,0)');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * .1, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over';
    c.strokeStyle = '#e2b23a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(hL[0], hipY - 2); c.lineTo(hR[0], hipY - 2); c.stroke();
  } else if (ch.id === 'samurai') { c.fillStyle = shade('#27437d', 0); c.beginPath(); c.moveTo(sh[0] - 3, sh[1]); c.lineTo(sh[0] + 5, sh[1]); c.lineTo(hip[0] + 1, hipY - 2); c.closePath(); c.fill(); c.fillRect(hL[0], hipY - 4, hw * 2, 6); }
  else if (ch.id === 'sonic') { c.fillRect(hL[0], hipY - 4, hw * 2, 5); }
  else if (ch.id === 'metalbat') { c.fillStyle = shade('#2a2331', 0); c.fillRect(sh[0] - 1, sh[1] + 2, 3, S * .3); }
  else if (ch.id === 'zombieman') { c.fillStyle = shade('#e8e8f0', 0); c.fillRect(hL[0], hipY - 3, hw * 2, 3); c.strokeStyle = shade('#e8e8f0', 0); c.lineWidth = 2; c.beginPath(); c.moveTo(shL[0], shL[1] + 6); c.lineTo(hR[0], hipY - 6); c.stroke(); }
  else if (ch.id === 'suiryu') { c.fillStyle = shade('#f0f0f6', 0); c.fillRect(sh[0] - 3, sh[1] + 2, 6, S * .3); }
  else if (ch.id === 'emperor') { c.fillStyle = shade('#ffd166', 0); c.fillRect(hL[0], hipY - 4, hw * 2, 4); }

  // front leg
  const fhx = hip[0] + S * .03, fLeg = limb(c, fhx, hipY, A[4], A[5], TH, SHN);
  drawLimb(c, fhx, hipY, fLeg, lw * wide, ch.pants, ch.boot, .35);
  if (ch.id === 'tatsumaki') { c.fillStyle = shade(ch.suit, 0); c.beginPath(); c.moveTo(hL[0] - 2, hipY - 3); c.lineTo(hR[0] + 2, hipY - 3); c.lineTo(hR[0] + S * .07, hipY + S * .17); c.lineTo(hL[0] - S * .07, hipY + S * .17); c.closePath(); c.fill(); c.strokeStyle = shade(ch.suit, -.5); c.lineWidth = 1.5; c.stroke(); }
  // head
  c.save(); c.translate(hd[0], hd[1]); c.rotate(lean * .6); drawHead(c, ch, hr, p, T); c.restore();
  // front arm (+ weapon)
  const fsx = sh[0] + 2 * wide, fsy = sh[1] + S * .03, fArm = limb(c, fsx, fsy, A[0], A[1], UL, FL);
  drawLimb(c, fsx, fsy, fArm, aw * wide, ch.sleeve, ch.glove, .5);
  if (ch.prop === 'bat' || ch.prop === 'sword') drawWeapon(c, ch, fArm[2], fArm[3], A[0] + A[1] + A[10], S, p);
  if (ch.prop === 'guns') drawWeapon(c, ch, fArm[2], fArm[3], A[0] + A[1], S, p);
  if (ch.id === 'genos' && p.act) { c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(fArm[2], fArm[3], 0, fArm[2], fArm[3], 22); g.addColorStop(0, 'rgba(255,200,80,.9)'); g.addColorStop(1, 'rgba(255,100,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(fArm[2], fArm[3], 22, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
  if (ch.id === 'tatsumaki' && p.act) { c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(fArm[2], fArm[3], 0, fArm[2], fArm[3], 26); g.addColorStop(0, 'rgba(120,255,170,.9)'); g.addColorStop(1, 'rgba(40,255,120,0)'); c.fillStyle = g; c.beginPath(); c.arc(fArm[2], fArm[3], 26, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
  TINT = 0;
  c.restore();
}

// ---- map drawing ----
function mtnPath(c, base, amp, ph) {
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, base - (Math.sin(x * .006 + ph) * .5 + .5) * amp - (Math.sin(x * .017 + ph * 2) * .5 + .5) * amp * .35);
  c.lineTo(W, H); c.closePath(); c.fill();
}
function drawSky(c, m, t) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, m.sky[0]); g.addColorStop(1, m.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const d = m.deco || {};
  if (d.stars) for (let i = 0; i < 90; i++) { c.globalAlpha = .25 + .6 * (.5 + .5 * Math.sin(t * 2 + i * 1.7)) * (i % 3 ? .6 : 1); c.fillStyle = '#fff'; c.fillRect((i * 977) % W, (i * 331) % 440, i % 5 ? 1.5 : 2.5, i % 5 ? 1.5 : 2.5); }
  c.globalAlpha = 1;
  if (d.moon) { const rg = c.createRadialGradient(980, 120, 20, 980, 120, 150); rg.addColorStop(0, 'rgba(200,220,255,.5)'); rg.addColorStop(1, 'rgba(200,220,255,0)'); c.fillStyle = rg; c.fillRect(800, 0, 400, 300); c.fillStyle = '#e8f0ff'; c.beginPath(); c.arc(980, 120, 44, 0, TAU); c.fill(); c.fillStyle = 'rgba(150,170,210,.5)'; c.beginPath(); c.arc(968, 112, 10, 0, TAU); c.arc(992, 134, 7, 0, TAU); c.fill(); }
  if (d.sun) { const sx = 900, sy = 330, rg = c.createRadialGradient(sx, sy, 10, sx, sy, 260); rg.addColorStop(0, 'rgba(255,240,180,.95)'); rg.addColorStop(.25, 'rgba(255,170,70,.45)'); rg.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = rg; c.fillRect(sx - 260, sy - 260, 520, 520); }
  if (d.mtn) { c.fillStyle = d.mtn[0]; mtnPath(c, 470, 170, 1); c.fillStyle = d.mtn[1]; mtnPath(c, 560, 140, 4); }
  if (d.clouds) for (let i = 0; i < 6; i++) { const x = ((i * 260 + t * (8 + i * 3)) % 1500) - 110, y = 70 + (i * 97) % 280; c.fillStyle = 'rgba(255,255,255,.17)'; for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x + k * 34, y + (k % 2) * -8, 52, 20, 0, 0, TAU); c.fill(); } }
  if (m.void) { const vg = c.createLinearGradient(0, H - 260, 0, H); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,10,.85)'); c.fillStyle = vg; c.fillRect(0, H - 260, W, 260); }
}
function drawBlock(c, b, m) {
  const [x, y, w, h, s] = b, wood = s === 'wood';
  const g = c.createLinearGradient(0, y, 0, y + Math.min(h, 200));
  const cols = wood ? ['#8a6038', '#4a2d17'] : m.bc;
  g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1.5;
  if (wood) { for (let px = x + 46; px < x + w; px += 46) { c.beginPath(); c.moveTo(px, y); c.lineTo(px, y + h); c.stroke(); } c.beginPath(); c.moveTo(x, y + h * .55); c.lineTo(x + w, y + h * .55); c.stroke(); }
  else {
    const rh = 34;
    for (let r = 0, yy = y + rh; yy < y + h; yy += rh, r++) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy); c.stroke(); }
    for (let r = 0, yy = y; yy < y + h; yy += rh, r++) for (let px = x + (r % 2) * 30 + 60; px < x + w; px += 60) { c.beginPath(); c.moveTo(px, yy); c.lineTo(px, Math.min(yy + rh, y + h)); c.stroke(); }
  }
  const sg = c.createLinearGradient(x, 0, x + w, 0); sg.addColorStop(0, 'rgba(0,0,0,.35)'); sg.addColorStop(.06, 'rgba(0,0,0,0)'); sg.addColorStop(.94, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.35)');
  c.fillStyle = sg; c.fillRect(x, y, w, h);
  c.restore();
  c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x, y, w, 3);
  c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2; c.strokeRect(x, y, w, h);
}
function drawPlat(c, p, m) {
  const [x, y, w] = p;
  const g = c.createLinearGradient(0, y, 0, y + 14); g.addColorStop(0, shade(m.bc[0], .25)); g.addColorStop(1, shade(m.bc[1], .1));
  c.fillStyle = g; c.fillRect(x, y, w, 14); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x, y, w, 2);
  c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2; c.strokeRect(x, y, w, 14);
  c.fillStyle = 'rgba(0,0,0,.35)'; for (let px = x + 14; px < x + w - 8; px += 28) c.fillRect(px, y + 5, 12, 3);
}
function drawSpikes(c, s) {
  const [x, y, w, h, dir] = s, n = Math.max(1, Math.round(w / 18)), sw = w / n;
  for (let i = 0; i < n; i++) {
    const bx = x + i * sw, up = dir === 'u';
    const g = c.createLinearGradient(bx, 0, bx + sw, 0); g.addColorStop(0, '#6e7686'); g.addColorStop(.5, '#e4e9f2'); g.addColorStop(1, '#5a6272');
    c.fillStyle = g; c.beginPath();
    if (up) { c.moveTo(bx, y + h); c.lineTo(bx + sw / 2, y); c.lineTo(bx + sw, y + h); } else { c.moveTo(bx, y); c.lineTo(bx + sw / 2, y + h); c.lineTo(bx + sw, y); }
    c.closePath(); c.fill(); c.strokeStyle = '#20242e'; c.lineWidth = 1.5; c.stroke();
  }
  c.fillStyle = 'rgba(220,40,40,.5)';
  for (let i = 0; i < n; i += 2) { const bx = x + i * sw; c.beginPath(); if (dir === 'u') { c.moveTo(bx + sw * .35, y + h * .5); c.lineTo(bx + sw / 2, y); c.lineTo(bx + sw * .65, y + h * .5); } else { c.moveTo(bx + sw * .35, y + h * .5); c.lineTo(bx + sw / 2, y + h); c.lineTo(bx + sw * .65, y + h * .5); } c.fill(); }
}
function staticLayer(m) {
  if (m._st) return m._st;
  const cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H;
  const c = cv2.getContext('2d');
  for (const b of m.blocks) drawBlock(c, b, m);
  for (const p of m.plats || []) drawPlat(c, p, m);
  for (const s of m.spikes || []) drawSpikes(c, s);
  m._st = cv2; return cv2;
}
function drawLava(c, l, t) {
  const [x, y, w, h] = l;
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#ffd35a'); g.addColorStop(.12, '#ff8a1c'); g.addColorStop(.5, '#d92a0a'); g.addColorStop(1, '#5e0804');
  c.fillStyle = g; c.beginPath(); c.moveTo(x, y + h);
  for (let px = x; px <= x + w; px += 8) c.lineTo(px, y + Math.sin(px * .03 + t * 2.4) * 4 + Math.sin(px * .071 - t * 3.1) * 2);
  c.lineTo(x + w, y + h); c.closePath(); c.fill();
  c.save(); c.globalCompositeOperation = 'lighter';
  const gg = c.createLinearGradient(0, y - 90, 0, y + 10); gg.addColorStop(0, 'rgba(255,100,20,0)'); gg.addColorStop(1, 'rgba(255,120,30,.4)'); c.fillStyle = gg; c.fillRect(x, y - 90, w, 100);
  c.fillStyle = 'rgba(255,230,120,.5)';
  for (let i = 0; i < w / 40; i++) { const px = x + ((i * 53 + t * 20) % w), py = y + 12 + ((i * 37) % Math.max(10, h - 20)) * .6; c.beginPath(); c.arc(px, py, 3 + 2 * Math.sin(t * 3 + i), 0, TAU); c.fill(); }
  c.restore();
}
function drawPad(c, p, t, sq) {
  const [x, y, w, vx, vy] = p;
  const k = sq > 0 ? sq * 8 : 0;
  c.fillStyle = '#2a2f3c'; c.fillRect(x, y - 7 + k, w, 7 - k); c.fillStyle = '#4b5366'; c.fillRect(x, y - 7 + k, w, 2);
  c.fillStyle = '#12151c'; c.fillRect(x - 3, y - 3, 3, 3); c.fillRect(x + w, y - 3, 3, 3);
  const dir = Math.atan2(vy, vx), col = '#4dffb0';
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < Math.max(1, Math.floor(w / 36)); i++) {
    const cx = x + w * (i + .5) / Math.max(1, Math.floor(w / 36)), phase = (t * 1.6 + i * .3) % 1;
    for (let j = 0; j < 3; j++) {
      const q = (phase + j / 3) % 1, a = (1 - q) * .8;
      c.save(); c.translate(cx, y - 12 - q * 22 + k); c.rotate(dir + Math.PI / 2);
      c.strokeStyle = rgba(col, a); c.lineWidth = 3; c.beginPath(); c.moveTo(-9, 4); c.lineTo(0, -4); c.lineTo(9, 4); c.stroke(); c.restore();
    }
  }
  const rg = c.createLinearGradient(0, y - 40, 0, y); rg.addColorStop(0, 'rgba(77,255,176,0)'); rg.addColorStop(1, 'rgba(77,255,176,.3)'); c.fillStyle = rg; c.fillRect(x, y - 40, w, 40);
  c.restore();
}
function drawWater(c, wr, t) {
  const [x, y, w, h] = Array.isArray(wr) ? wr : [wr.x, wr.y, wr.w, wr.h];
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(70,170,255,.45)'); g.addColorStop(1, 'rgba(10,50,140,.65)');
  c.fillStyle = g; c.beginPath(); c.moveTo(x, y + h);
  for (let px = x; px <= x + w; px += 8) c.lineTo(px, y + Math.sin(px * .04 + t * 2) * 3);
  c.lineTo(x + w, y + h); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(200,240,255,.7)'; c.lineWidth = 2; c.beginPath();
  for (let px = x; px <= x + w; px += 8) { const yy = y + Math.sin(px * .04 + t * 2) * 3; px === x ? c.moveTo(px, yy) : c.lineTo(px, yy); } c.stroke();
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 14;
  for (let i = 0; i < w / 90 + 1; i++) { const px = x + i * 90 + Math.sin(t + i) * 12; c.beginPath(); c.moveTo(px, y); c.lineTo(px - 70, y + h); c.stroke(); } c.restore();
}
function drawMapFull(c, m, t, pads) {
  drawSky(c, m, t);
  for (const l of m.lava || []) drawLava(c, l, t);
  c.drawImage(staticLayer(m), 0, 0);
  (m.pads || []).forEach((p, i) => drawPad(c, p, t, pads ? pads[i] : 0));
}

// ---- fx drawing ----
function drawFx(c) {
  for (const f of fx) {
    const k = f.life / f.max;
    if (f.k === 'p') {
      c.globalAlpha = clamp(k * 1.4, 0, 1);
      if (f.add) c.globalCompositeOperation = 'lighter';
      c.fillStyle = f.col;
      if (f.line) { c.strokeStyle = f.col; c.lineWidth = f.s; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.vx * .03, f.y - f.vy * .03); c.stroke(); }
      else { c.beginPath(); c.arc(f.x, f.y, f.s * (f.shrink ? k : 1), 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    } else if (f.k === 'ring') {
      const r = f.r0 + (f.r1 - f.r0) * (1 - k);
      c.globalAlpha = k; c.strokeStyle = f.col; c.lineWidth = Math.max(1, f.w * k); c.globalCompositeOperation = 'lighter';
      c.beginPath(); c.arc(f.x, f.y, r, 0, TAU); c.stroke(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    } else if (f.k === 'arc') {
      c.save(); c.translate(f.x, f.y); c.scale(f.face, 1); c.rotate(f.rot || 0);
      c.globalAlpha = k; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      const sweep = (f.a1 - f.a0) * ease(1 - k * .7);
      c.strokeStyle = f.col; c.lineWidth = f.w * (.4 + k); c.beginPath(); c.arc(0, 0, f.r, f.a0, f.a0 + sweep, sweep < 0); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = f.w * .35 * k; c.beginPath(); c.arc(0, 0, f.r, f.a0, f.a0 + sweep, sweep < 0); c.stroke();
      c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    } else if (f.k === 'txt') {
      c.globalAlpha = clamp(k * 2, 0, 1); c.font = `900 ${f.size}px "Arial Black", Impact, sans-serif`; c.textAlign = 'center';
      c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.8)'; c.strokeText(f.s, f.x, f.y); c.fillStyle = f.col; c.fillText(f.s, f.x, f.y); c.globalAlpha = 1;
    } else if (f.k === 'beam') {
      c.globalAlpha = clamp(k * 1.5, 0, 1); c.lineCap = 'round'; c.globalCompositeOperation = 'lighter';
      c.strokeStyle = f.col; c.lineWidth = f.w * 2.2; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = f.w * .6; c.stroke(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    } else if (f.k === 'rock') {
      c.save(); c.translate(f.x, f.y); c.rotate(f.rot); c.globalAlpha = clamp(k * 3, 0, 1);
      c.fillStyle = '#7a756e'; c.strokeStyle = '#2d2a28'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-f.s, f.s * .6); c.lineTo(-f.s * .6, -f.s); c.lineTo(f.s * .8, -f.s * .5); c.lineTo(f.s, f.s * .7); c.closePath(); c.fill(); c.stroke(); c.restore(); c.globalAlpha = 1;
    }
  }
}
function drawProj(c, q) {
  c.save(); c.translate(q.x, q.y);
  const ang = Math.atan2(q.vy, q.vx), s = q.sty;
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < q.trail.length; i++) { const tr = q.trail[i]; c.globalAlpha = (i / q.trail.length) * .5; c.fillStyle = q.col; c.beginPath(); c.arc(tr[0] - q.x, tr[1] - q.y, q.r * (.3 + .6 * i / q.trail.length), 0, TAU); c.fill(); }
  c.globalAlpha = 1;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, q.r * 2.4); g.addColorStop(0, '#fff'); g.addColorStop(.35, q.col); g.addColorStop(1, rgba(q.col2 || '#ff8800', 0));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, q.r * 2.4, 0, TAU); c.fill();
  c.globalCompositeOperation = 'source-over';
  if (s === 'kunai' || s === 'bullet') { c.rotate(ang); c.fillStyle = s === 'bullet' ? '#ffe9a0' : '#cfd6e6'; c.beginPath(); c.moveTo(q.r * 2.4, 0); c.lineTo(-q.r, -q.r * .6); c.lineTo(-q.r, q.r * .6); c.closePath(); c.fill(); }
  else if (s === 'shuriken') { c.rotate(q.spin || 0); c.fillStyle = '#dfe5f2'; c.strokeStyle = '#ff8a2a'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? q.r * .5 : q.r * 1.7, a = i * TAU / 8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); }
  else if (s === 'spider') {
    c.scale(Math.sign(q.vx) || 1, 1);
    c.strokeStyle = '#2b3140'; c.lineWidth = 2.5; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const ph = Math.sin(q.walk + i * 1.6) * 5; c.beginPath(); c.moveTo(sd * 3, -q.r * .4); c.lineTo(sd * (q.r * .8 + i * 3) + ph, -q.r * .9); c.lineTo(sd * (q.r * 1.3 + i * 3) + ph, 2); c.stroke(); }
    const sg = c.createLinearGradient(0, -q.r * 1.5, 0, 0); sg.addColorStop(0, '#c4cee0'); sg.addColorStop(1, '#4a5368');
    c.fillStyle = sg; c.strokeStyle = '#1b1f2b'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, -q.r * .7, q.r * 1.1, q.r * .75, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#ff3a3a'; c.beginPath(); c.arc(q.r * .5, -q.r * .9, 2.8, 0, TAU); c.fill();
    c.globalAlpha = .5 + .5 * Math.sin(q.spin * .6); c.fillStyle = '#ffd166'; c.fillRect(-3, -q.r * 1.2, 6, 3);
  }
  else if (s === 'flame') { c.rotate(ang); c.globalCompositeOperation = 'lighter'; const fg = c.createRadialGradient(0, 0, 0, 0, 0, q.r * 1.6); fg.addColorStop(0, '#fff6c8'); fg.addColorStop(.4, '#ffb02e'); fg.addColorStop(1, 'rgba(255,60,0,0)'); c.fillStyle = fg; c.beginPath(); c.ellipse(-q.r * .4, 0, q.r * 2.2, q.r * 1.1, 0, 0, TAU); c.fill(); }
  else if (s === 'bomb') { c.fillStyle = '#2b2b38'; c.beginPath(); c.arc(0, 0, q.r, 0, TAU); c.fill(); c.fillStyle = '#ff4a4a'; c.beginPath(); c.arc(0, 0, q.r * .4, 0, TAU); c.fill(); c.strokeStyle = '#ffd166'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -q.r); c.lineTo(5, -q.r - 7); c.stroke(); }
  c.restore();
}
function drawZone(c, z, t) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const q = i / 14, yy = z.y - z.h * q, wd = z.w * (.25 + .75 * q) * .5, ph = t * 9 + i * .9;
    c.strokeStyle = rgba('#7dffb4', .35 * (1 - Math.abs(q - .5)) + .1); c.lineWidth = 3;
    c.beginPath(); c.ellipse(z.x + Math.sin(ph * .3) * 6, yy, wd, 9, 0, ph % TAU, ph % TAU + 4.2); c.stroke();
  }
  const g = c.createLinearGradient(0, z.y - z.h, 0, z.y); g.addColorStop(0, 'rgba(120,255,180,0)'); g.addColorStop(1, 'rgba(120,255,180,.25)'); c.fillStyle = g;
  c.beginPath(); c.moveTo(z.x - z.w * .15, z.y - z.h); c.lineTo(z.x + z.w * .15, z.y - z.h); c.lineTo(z.x + z.w * .5, z.y); c.lineTo(z.x - z.w * .5, z.y); c.closePath(); c.fill();
  c.restore();
}
function drawStone(c, b, t) {
  const g = c.createLinearGradient(b.x, 0, b.x + b.w, 0); g.addColorStop(0, '#6b665f'); g.addColorStop(.5, '#a39d93'); g.addColorStop(1, '#58534d');
  c.fillStyle = g; c.strokeStyle = '#2d2a28'; c.lineWidth = 3; c.beginPath();
  c.moveTo(b.x, b.y + b.h); c.lineTo(b.x + 4, b.y + 18); c.lineTo(b.x + b.w * .25, b.y); c.lineTo(b.x + b.w * .5, b.y + 12); c.lineTo(b.x + b.w * .75, b.y + 2); c.lineTo(b.x + b.w - 3, b.y + 22); c.lineTo(b.x + b.w, b.y + b.h); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(b.x + b.w * .3, b.y + 14); c.lineTo(b.x + b.w * .45, b.y + 60); c.lineTo(b.x + b.w * .35, b.y + 100); c.moveTo(b.x + b.w * .7, b.y + 20); c.lineTo(b.x + b.w * .6, b.y + 70); c.stroke();
  if (b.temp < .8) { c.fillStyle = `rgba(255,255,255,${.3 + .3 * Math.sin(t * 40)})`; c.fillRect(b.x, b.y, b.w, b.h); }
  c.fillStyle = '#7dffb4'; c.globalAlpha = .6; c.fillRect(b.x + 6, b.y + b.h + 1 - 3, (b.w - 12) * clamp(b.temp / 3, 0, 1), 3); c.globalAlpha = 1;
}
function drawCoffin(c, p, t) {
  const grow = clamp(p.coffinGrow || 1, 0, 1);
  c.save(); c.translate(p.x, p.y);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, ox = Math.cos(a) * p.w * .75, hh = p.h * (.55 + .5 * ((i * 37) % 10) / 10) * grow;
    c.fillStyle = shade('#8a857d', (i % 3 - 1) * .15); c.strokeStyle = '#2d2a28'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(ox - 9, 6); c.lineTo(ox - 3 + Math.cos(a) * 3, -hh); c.lineTo(ox + 11, 6); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}

// ---- HUD ----
function fitText(c, s, x, y, maxW, size, font) {
  let sz = size; c.font = `${font || 'bold'} ${sz}px "Trebuchet MS", Arial, sans-serif`;
  while (c.measureText(s).width > maxW && sz > 8) { sz--; c.font = `${font || 'bold'} ${sz}px "Trebuchet MS", Arial, sans-serif`; }
  c.fillText(s, x, y);
}
function drawHud(c) {
  for (let i = 0; i < 2; i++) {
    const p = P[i], ch = CH[p.ch], left = i === 0, bx = left ? 36 : W - 36 - 520, by = 30, bw = 520, bh = 26;
    c.save();
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.roundRect(bx - 4, by - 4, bw + 8, bh + 8, 8); c.fill();
    const hp = clamp(p.hp / p.maxhp, 0, 1), lag = clamp(p.hpLag / p.maxhp, 0, 1);
    const fx0 = left ? bx : bx + bw - bw * lag, w2 = bw * lag;
    c.fillStyle = '#f4f4f4'; c.fillRect(fx0, by, w2, bh);
    const hx = left ? bx : bx + bw - bw * hp;
    const hg = c.createLinearGradient(0, by, 0, by + bh); hg.addColorStop(0, shade(PCOL[i], .35)); hg.addColorStop(1, shade(PCOL[i], -.25));
    c.fillStyle = hg; c.fillRect(hx, by, bw * hp, bh);
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(hx, by, bw * hp, bh * .35);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(bx, by, bw, bh);
    c.fillStyle = PCOL[i]; c.textAlign = left ? 'left' : 'right';
    c.font = '900 20px "Arial Black", Impact, sans-serif'; c.shadowColor = '#000'; c.shadowBlur = 4;
    c.fillText(`P${i + 1}  ${ch.name.toUpperCase()}`, left ? bx : bx + bw, by - 10); c.shadowBlur = 0;
    c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.textAlign = left ? 'left' : 'right';
    c.fillText(Math.max(0, Math.ceil(p.hp)) + ' HP', left ? bx + 8 : bx + bw - 8, by + 19);
    for (let k = 0; k < 3; k++) { const px = left ? bx + 10 + k * 26 : bx + bw - 10 - k * 26; c.beginPath(); c.arc(px, by + bh + 22, 9, 0, TAU); c.fillStyle = k < wins[i] ? '#ffd24a' : 'rgba(255,255,255,.15)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
    // ability bar
    const boxW = 124, gap = 6, tot = boxW * 4 + gap * 3, sx = left ? 30 : W - 30 - tot, sy = H - 66;
    const keys = left ? ['Z', 'X', 'C', 'V'] : ['M', ',', '.', '/'];
    for (let j = 0; j < 4; j++) {
      const m = ch.moves[j], cd = p.cds[p.ch][j], full = m.cd * cdMul, x0 = sx + j * (boxW + gap);
      c.fillStyle = 'rgba(8,10,20,.8)'; c.beginPath(); c.roundRect(x0, sy, boxW, 52, 7); c.fill();
      const rdy = cd > 0 ? 1 - cd / full : 1;
      c.fillStyle = cd > 0 ? 'rgba(120,130,160,.35)' : rgba(PCOL[i], .5); c.beginPath(); c.roundRect(x0, sy + 52 * (1 - rdy), boxW, 52 * rdy, 7); c.fill();
      c.strokeStyle = cd > 0 ? '#555c78' : PCOL[i]; c.lineWidth = 2; c.beginPath(); c.roundRect(x0, sy, boxW, 52, 7); c.stroke();
      c.fillStyle = '#fff'; c.textAlign = 'left'; fitText(c, (p.onGround ? m.name : (m.air && m.air.name ? m.air.name : m.name)) + (m.charges ? ' x' + (p.chg[p.ch + '_' + j] === undefined ? m.charges : p.chg[p.ch + '_' + j]) : ''), x0 + 26, sy + 20, boxW - 32, 12);
      c.fillStyle = PCOL[i]; c.font = '900 16px "Arial Black", sans-serif'; c.fillText(keys[j], x0 + 6, sy + 20);
      c.fillStyle = cd > 0 ? '#ffb4b4' : '#9dffb4'; c.font = 'bold 15px sans-serif'; c.fillText(cd > 0 ? cd.toFixed(1) + 's' : 'READY', x0 + 8, sy + 42);
    }
    c.textAlign = left ? 'left' : 'right';
    const locked = p.combat > 0, swKey = left ? '6' : 'ENTER';
    c.font = 'bold 13px sans-serif'; c.fillStyle = locked ? '#ff9a8a' : '#a8ffb8';
    c.fillText(locked ? `SWITCH [${swKey}] LOCKED ${p.combat.toFixed(1)}s` : `SWITCH [${swKey}] READY (hold down = previous)`, left ? sx : sx + tot, sy - 8);
    c.restore();
  }
  // timer
  c.save(); c.textAlign = 'center';
  c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(W / 2, 44, 34, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  c.fillStyle = roundT < 10 ? '#ff6a6a' : '#fff'; c.font = '900 30px "Arial Black", sans-serif'; c.fillText(Math.max(0, Math.ceil(roundT)), W / 2, 55);
  c.font = 'bold 12px sans-serif'; c.fillStyle = '#ccd'; c.fillText('ROUND ' + round, W / 2, 98);
  c.restore();
}
function bigText(c, s, y, size, col, sc) {
  c.save(); c.textAlign = 'center'; c.translate(W / 2, y); c.scale(sc, sc);
  c.font = `900 ${size}px "Arial Black", Impact, sans-serif`; c.lineWidth = 10; c.strokeStyle = '#000'; c.lineJoin = 'round';
  c.strokeText(s, 0, 0); c.shadowColor = col; c.shadowBlur = 30; c.fillStyle = col; c.fillText(s, 0, 0); c.restore();
}

// ---- lobby ----
function drawLobby(c, t) {
  const m = MAPS[mapIdx];
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0a0c1c'); bg.addColorStop(1, '#1a0f2e'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = .15; c.strokeStyle = '#6a5aff'; c.lineWidth = 1;
  for (let i = 0; i < 40; i++) { c.beginPath(); c.moveTo(W / 2 + Math.cos(i * .157 + t * .1) * 40, 250 + Math.sin(i * .157) * 30); c.lineTo(W / 2 + Math.cos(i * .157 + t * .1) * 900, 250 + Math.sin(i * .157) * 600); c.stroke(); } c.restore();
  c.textAlign = 'center';
  c.font = '900 52px "Arial Black", Impact, sans-serif'; c.lineWidth = 8; c.strokeStyle = '#000'; c.strokeText('THE STRONGEST BATTLEGROUNDS', W / 2, 62);
  const tg = c.createLinearGradient(260, 0, 1020, 0); tg.addColorStop(0, '#ffd24a'); tg.addColorStop(.5, '#ff6a3a'); tg.addColorStop(1, '#ff3a8a');
  c.shadowColor = '#ff6a3a'; c.shadowBlur = 24; c.fillStyle = tg; c.fillText('THE STRONGEST BATTLEGROUNDS', W / 2, 62); c.shadowBlur = 0;
  // map preview
  const pw = 400, ph = 225, px = W / 2 - pw / 2, py = 100;
  c.save(); c.beginPath(); c.rect(px, py, pw, ph); c.clip(); c.translate(px, py); c.scale(pw / W, ph / H); drawMapFull(c, m, t, null); drawWaterAll(c, m, t); c.restore();
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(px, py, pw, ph);
  c.fillStyle = '#fff'; c.font = '900 24px "Arial Black", sans-serif'; c.fillText(`< ${m.name} >`, W / 2, py + ph + 36);
  c.font = '14px sans-serif'; c.fillStyle = '#b8bfe8'; c.fillText(`Map ${mapIdx + 1}/${MAPS.length}  -  ${m.desc}`, W / 2, py + ph + 58);
  c.fillStyle = cdMode ? '#ffd24a' : '#9dffb4'; c.font = 'bold 14px sans-serif';
  c.fillText(`[C] Cooldowns: ${cdMode ? 'QUICK (1/3 time)' : 'AS LISTED (14-23s)'}`, W / 2, py + ph + 80);
  c.fillStyle = '#ffffff'; c.font = '900 22px "Arial Black", sans-serif'; c.globalAlpha = .6 + .4 * Math.sin(t * 4); c.fillText('PRESS ENTER TO FIGHT', W / 2, py + ph + 116); c.globalAlpha = 1;
  // fighter panels
  for (let i = 0; i < 2; i++) {
    const ch = CH[sel[i]], left = i === 0, x0 = left ? 30 : W - 30 - 360, cx = x0 + 180;
    c.fillStyle = 'rgba(10,12,30,.75)'; c.beginPath(); c.roundRect(x0, 100, 360, 470, 14); c.fill();
    c.strokeStyle = PCOL[i]; c.lineWidth = 3; c.stroke();
    c.fillStyle = PCOL[i]; c.font = '900 22px "Arial Black", sans-serif'; c.textAlign = 'center'; c.fillText(`PLAYER ${i + 1}`, cx, 132);
    const dummy = { ch: sel[i], x: 0, y: 0, w: ch.sz[0], h: ch.sz[1], face: left ? 1 : -1, vx: 0, vy: 0, onGround: true, t, runT: 0, act: null, stun: 0, glow: .1 };
    c.save(); c.translate(cx, 330); c.scale(2.0, 2.0); const rg = c.createRadialGradient(0, -40, 5, 0, -40, 90); rg.addColorStop(0, rgba(ch.aura, .35)); rg.addColorStop(1, rgba(ch.aura, 0)); c.fillStyle = rg; c.fillRect(-100, -140, 200, 200);
    c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(0, 2, 34, 7, 0, 0, TAU); c.fill(); drawChar(c, dummy); c.restore();
    c.fillStyle = '#fff'; c.font = '900 24px "Arial Black", sans-serif'; c.textAlign = 'center'; fitText(c, ch.name.toUpperCase(), cx, 366, 330, 24, '900');
    c.fillStyle = ch.aura; c.font = 'italic 14px sans-serif'; c.fillText(ch.title, cx, 386);
    c.textAlign = 'left';
    ch.moves.forEach((mvv, j) => {
      const y = 414 + j * 36; c.fillStyle = PCOL[i]; c.font = '900 15px "Arial Black", sans-serif'; c.fillText(left ? 'ZXCV'[j] : ['M', ',', '.', '/'][j], x0 + 14, y);
      c.fillStyle = '#fff'; fitText(c, mvv.name, x0 + 40, y, 190, 14); c.fillStyle = '#ffb4b4'; c.font = 'bold 13px sans-serif'; c.textAlign = 'right'; c.fillText(Math.round(mvv.cd * (cdMode ? 1 / 3 : 1)) + 's', x0 + 346, y); c.textAlign = 'left';
      c.fillStyle = '#9aa3d0'; c.font = '11px sans-serif'; c.fillText(mvv.desc, x0 + 40, y + 14);
    });
    c.textAlign = 'center'; c.fillStyle = '#b8bfe8'; c.font = '12px sans-serif';
    c.fillText(left ? 'A / D choose fighter' : '< / > choose fighter', cx, 562);
  }
  // roster strip
  c.textAlign = 'center';
  const cw = 100, rx = W / 2 - cw * CH.length / 2;
  CH.forEach((ch, i) => {
    const x0 = rx + i * cw;
    for (let k = 0; k < 2; k++) if (sel[k] === i) { c.strokeStyle = PCOL[k]; c.lineWidth = 3; c.strokeRect(x0 + 3 + k * 3, 596 + k * 3, cw - 6 - k * 6, 86 - k * 6); }
    const dm = { ch: i, x: 0, y: 0, w: ch.sz[0], h: ch.sz[1], face: 1, vx: 0, vy: 0, onGround: true, t, runT: 0, act: null, stun: 0 };
    c.save(); c.translate(x0 + cw / 2, 668); c.scale(.62, .62); drawChar(c, dm); c.restore();
    c.fillStyle = '#cfd4f0'; c.font = '10px sans-serif'; c.fillText(ch.name.length > 15 ? ch.name.split(' ').pop() : ch.name, x0 + cw / 2, 692);
  });
  c.fillStyle = '#7d86b8'; c.font = '12px sans-serif';
  c.fillText('P1: WASD move/jump, Q dash, Z X C V abilities, 6 switch fighter     |     P2: Arrows move/jump, SPACE dash, M , . / abilities, ENTER switch fighter     |     W/S or Up/Down: change map', W / 2, 710);
}
function drawWaterAll(c, m, t) { for (const w of m.water || []) drawWater(c, w, t); }
