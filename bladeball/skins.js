// ============================================================
// Skins: 60 characters + 60 blades, plus the drawing code for both.
// ============================================================
const CHAR_SHAPES = ['circle', 'square', 'hex', 'diamond', 'octagon', 'star'];
const CHAR_PATTERNS = ['plain', 'stripes', 'dots', 'ring', 'halves', 'chevron', 'cross', 'spiral'];
const CHAR_DATA = [
  ['Crimson Ronin', '#d32f2f', '#ffcdd2'], ['Azure Knight', '#1976d2', '#bbdefb'], ['Emerald Scout', '#2e7d32', '#c8e6c9'],
  ['Golden Guard', '#f9a825', '#fff59d'], ['Violet Mage', '#7b1fa2', '#e1bee7'], ['Shadow Ninja', '#212121', '#9e9e9e'],
  ['Snow Fox', '#eceff1', '#90caf9'], ['Sunset Rider', '#ff6f00', '#ffe0b2'], ['Mint Rogue', '#26a69a', '#b2dfdb'],
  ['Rose Dancer', '#ec407a', '#f8bbd0'], ['Storm Caller', '#546e7a', '#b0bec5'], ['Lava Brute', '#bf360c', '#ffab91'],
  ['Ocean Drifter', '#0277bd', '#81d4fa'], ['Jungle Fang', '#558b2f', '#dcedc8'], ['Candy Pop', '#f06292', '#80deea'],
  ['Midnight Owl', '#1a237e', '#7986cb'], ['Toxic Slime', '#76ff03', '#33691e'], ['Copper Bot', '#a1887f', '#5d4037'],
  ['Silver Sentinel', '#bdbdbd', '#616161'], ['Cherry Blossom', '#f48fb1', '#ffffff'], ['Desert Nomad', '#d7a86e', '#8d6e63'],
  ['Frost Wraith', '#4dd0e1', '#e0f7fa'], ['Ember Imp', '#ff5722', '#ffee58'], ['Royal Purple', '#4a148c', '#ce93d8'],
  ['Lime Lancer', '#c6ff00', '#1b5e20'], ['Peach Fizz', '#ffab91', '#fff3e0'], ['Indigo Monk', '#3f51b5', '#ffeb3b'],
  ['Pumpkin King', '#ef6c00', '#212121'], ['Banana Split', '#ffee58', '#6d4c41'], ['Berry Bandit', '#880e4f', '#f48fb1'],
  ['Teal Titan', '#00695c', '#4db6ac'], ['Steel Samurai', '#455a64', '#cfd8dc'], ['Neon Pink', '#ff1493', '#00ffff'],
  ['Neon Green', '#39ff14', '#ff00ff'], ['Ghost White', '#fafafa', '#b39ddb'], ['Obsidian', '#000000', '#ff1744'],
  ['Cobalt Spark', '#0047ab', '#ffd600'], ['Magma Core', '#ff3d00', '#3e2723'], ['Cloud Hopper', '#b3e5fc', '#ffffff'],
  ['Moss Golem', '#6b8e23', '#3e2723'], ['Bubblegum', '#ff80ab', '#82b1ff'], ['Galaxy Drift', '#311b92', '#ea80fc'],
  ['Sandstorm', '#e6c27a', '#bf8040'], ['Arctic Hare', '#e3f2fd', '#607d8b'], ['Poison Ivy', '#00c853', '#6a1b9a'],
  ['Rust Raider', '#8d3b1a', '#d4a373'], ['Coral Reef', '#ff7043', '#00acc1'], ['Twilight', '#5e35b1', '#ff8a65'],
  ['Lemon Zest', '#fff176', '#7cb342'], ['Ink Splash', '#0d0d0d', '#7e57c2'], ['Bronze Warden', '#cd7f32', '#3e2723'],
  ['Aqua Surge', '#00e5ff', '#01579b'], ['Wine Baron', '#6a1b1a', '#e0b0b0'], ['Spring Sprout', '#aed581', '#fff9c4'],
  ['Thunder Yellow', '#ffeb3b', '#212121'], ['Mauve Mystic', '#9575cd', '#ede7f6'], ['Charcoal Cat', '#37474f', '#ffab00'],
  ['Dragonfruit', '#e91e63', '#aeea00'], ['Pine Ranger', '#1b5e20', '#a5d6a7'], ['Rainbow Prism', '#ff0000', '#ffffff'],
];
const CHAR_SKINS = CHAR_DATA.map((d, i) => ({
  id: i, name: d[0], main: d[1], accent: d[2],
  shape: CHAR_SHAPES[i % CHAR_SHAPES.length],
  pattern: CHAR_PATTERNS[(i * 3 + Math.floor(i / 6)) % CHAR_PATTERNS.length],
  rainbow: d[0] === 'Rainbow Prism',
}));

const BLADE_DATA = [
  ['Steel Edge', '#cfd8dc', '#90caf9'], ['Crimson Fang', '#ff1744', '#ff8a80'], ['Frost Brand', '#b3e5fc', '#00e5ff'],
  ['Emerald Slash', '#00e676', '#69f0ae'], ['Gold Reaper', '#ffd54f', '#ffab00'], ['Void Cutter', '#7c4dff', '#d500f9'],
  ['Solar Flare Saber', '#ffab00', '#ff6d00'], ['Lunar Crescent', '#eceff1', '#b0bec5'], ['Thunder Fang', '#ffee58', '#40c4ff'],
  ['Rose Thorn', '#f06292', '#c2185b'], ['Ocean Wave', '#29b6f6', '#0277bd'], ['Magma Edge', '#ff5722', '#ffeb3b'],
  ['Candy Cane', '#ffffff', '#ff1744'], ['Shadow Fang', '#424242', '#9575cd'], ['Jade Katana', '#4db6ac', '#00bfa5'],
  ['Plasma Beam Saber', '#18ffff', '#e040fb'], ['Toxic Dagger', '#aeea00', '#64dd17'], ['Ice Shard', '#e1f5fe', '#4fc3f7'],
  ['Pumpkin Slicer', '#ff9800', '#4e342e'], ['Cherry Katana', '#ff80ab', '#f50057'], ['Neon Saber', '#76ff03', '#00e5ff'],
  ['Bone Cleaver Axe', '#efebe9', '#a1887f'], ['Ruby Rapier', '#e53935', '#ff5252'], ['Sapphire Sabre', '#1e88e5', '#82b1ff'],
  ['Amethyst Blade', '#ab47bc', '#ea80fc'], ['Citrine Edge', '#fdd835', '#fff176'], ['Obsidian Scythe', '#212121', '#ff1744'],
  ['Pearl Cutter', '#fce4ec', '#f8bbd0'], ['Bamboo Sword', '#9ccc65', '#558b2f'], ['Iron Axe', '#78909c', '#455a64'],
  ['Crystal Spear', '#80deea', '#e0f7fa'], ['Starlight Wand', '#fff59d', '#ffffff'], ['Rainbow Edge', '#ff0000', '#ffffff'],
  ['Mint Blade', '#69f0ae', '#00bfa5'], ['Banana Blade', '#ffeb3b', '#fbc02d'], ['Berry Knife', '#ad1457', '#f48fb1'],
  ['Copper Sword', '#d4895a', '#8d4e24'], ['Silver Saber', '#e0e0e0', '#ffffff'], ['Dragon Fang', '#d84315', '#ffab40'],
  ['Phoenix Feather', '#ff6e40', '#ffd740'], ['Thorn Whip', '#33691e', '#9ccc65'], ['Galaxy Edge', '#3949ab', '#e040fb'],
  ['Aurora Blade', '#64ffda', '#b388ff'], ['Candy Floss', '#f8bbd0', '#80d8ff'], ['Storm Trident', '#455a64', '#ffff00'],
  ['Venom Fang', '#2e7d32', '#d500f9'], ['Blood Moon Scythe', '#b71c1c', '#212121'], ['Sunbeam', '#fff176', '#ff8f00'],
  ['Glacier Edge', '#0288d1', '#e1f5fe'], ['Ember Katana', '#bf360c', '#ff9100'], ['Wasp Sting Dagger', '#ffd600', '#212121'],
  ['Coral Cutter', '#ff7043', '#26c6da'], ['Twilight Sabre', '#5e35b1', '#ff8a65'], ['Dusk Dagger', '#6a1b9a', '#ffab91'],
  ['Lime Slash', '#c6ff00', '#76ff03'], ['Peach Spear', '#ffab91', '#ffe0b2'], ['Ink Blade', '#0d0d0d', '#7e57c2'],
  ['Glitch Edge', '#00e5ff', '#ff1744'], ['Diamond Edge', '#e0f7fa', '#00e5ff'], ['Royal Scepter', '#ffc107', '#7b1fa2'],
  ['Echo Blade', '#b39ddb', '#ede7f6'],
];
function bladeStyleFor(name) {
  const n = name.toLowerCase();
  if (/katana/.test(n)) return 'katana';
  if (/saber|sabre|beam/.test(n)) return 'saber';
  if (/axe|cleaver/.test(n)) return 'axe';
  if (/scythe|crescent|reaper/.test(n)) return 'scythe';
  if (/spear/.test(n)) return 'spear';
  if (/trident/.test(n)) return 'trident';
  if (/wand|scepter/.test(n)) return 'wand';
  if (/dagger|knife|sting/.test(n)) return 'dagger';
  if (/fang|thorn|whip|claw/.test(n)) return 'claw';
  return 'sword';
}
const BLADE_SKINS = BLADE_DATA.map((d, i) => ({
  id: i, name: d[0], edge: d[1], glow: d[2], style: bladeStyleFor(d[0]), trail: i % 4, rainbow: d[0] === 'Rainbow Edge',
}));

// ---------- drawing ----------
// tone(): lighten (amt > 0) or darken (amt < 0) a #hex or hsl() colour
function tone(col, amt) {
  if (col.startsWith('hsl')) {
    const m = col.match(/hsl\((\d+\.?\d*),(\d+)%,(\d+)%\)/);
    if (!m) return col;
    return `hsl(${m[1]},${m[2]}%,${Math.max(5, Math.min(95, +m[3] + amt * 60))}%)`;
  }
  let h = col.replace('#', ''); if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const t = amt >= 0 ? 255 : 0, k = Math.abs(amt);
  return 'rgb(' + rgb.map((v) => Math.round(v + (t - v) * k)).join(',') + ')';
}

function shapePath(c, x, y, r, shape) {
  c.beginPath();
  const poly = (n, rot, rr) => {
    for (let k = 0; k < n; k++) {
      const a = rot + (k * 2 * Math.PI) / n, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (k) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
  };
  if (shape === 'square') {
    const s = r * 0.9, k = r * 0.35;
    c.moveTo(x - s + k, y - s); c.arcTo(x + s, y - s, x + s, y + s, k); c.arcTo(x + s, y + s, x - s, y + s, k);
    c.arcTo(x - s, y + s, x - s, y - s, k); c.arcTo(x - s, y - s, x + s, y - s, k); c.closePath();
  } else if (shape === 'hex') poly(6, 0, r * 1.05);
  else if (shape === 'diamond') poly(4, 0, r * 1.2);
  else if (shape === 'octagon') poly(8, Math.PI / 8, r * 1.05);
  else if (shape === 'star') {
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.66 : r * 1.16;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (k) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
  } else c.arc(x, y, r, 0, Math.PI * 2);
}

function drawPattern(c, x, y, r, pattern) {
  c.lineWidth = r * 0.2; c.lineCap = 'round';
  if (pattern === 'stripes') { for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(x + k * r * 0.5 - r, y - r); c.lineTo(x + k * r * 0.5 + r, y + r); c.stroke(); } }
  else if (pattern === 'dots') { for (const [dx, dy] of [[0, 0], [-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { c.beginPath(); c.arc(x + dx * r, y + dy * r, r * 0.16, 0, 7); c.fill(); } }
  else if (pattern === 'ring') { c.beginPath(); c.arc(x, y, r * 0.6, 0, 7); c.stroke(); }
  else if (pattern === 'halves') { c.fillRect(x - r * 1.3, y - r * 1.3, r * 1.3, r * 2.6); }
  else if (pattern === 'chevron') { c.beginPath(); c.moveTo(x - r, y - r * 0.2); c.lineTo(x, y + r * 0.5); c.lineTo(x + r, y - r * 0.2); c.stroke(); c.beginPath(); c.moveTo(x - r, y - r * 0.8); c.lineTo(x, y - r * 0.1); c.lineTo(x + r, y - r * 0.8); c.stroke(); }
  else if (pattern === 'cross') { c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke(); }
  else if (pattern === 'spiral') { c.beginPath(); for (let a = 0; a < 12; a += 0.3) { const rr = a * r * 0.075; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (a) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke(); }
}

function skinColors(skin, t) {
  return {
    main: skin.rainbow ? `hsl(${(t * 3) % 360},85%,55%)` : skin.main,
    acc: skin.rainbow ? `hsl(${(t * 3 + 180) % 360},85%,75%)` : skin.accent,
  };
}

// A little hand that holds the sword (or swings at the character's side).
function drawHand(c, x, y, r, skin, t) {
  const col = skinColors(skin, t).main;
  c.save();
  c.beginPath(); c.arc(x, y, r * 0.3, 0, 7);
  const g = c.createRadialGradient(x - r * 0.1, y - r * 0.1, 1, x, y, r * 0.34);
  g.addColorStop(0, tone(col, 0.4)); g.addColorStop(1, tone(col, -0.2));
  c.fillStyle = g; c.fill(); c.lineWidth = Math.max(1.5, r * 0.07); c.strokeStyle = 'rgba(0,0,0,.6)'; c.stroke();
  c.restore();
}

// Animated character. anim = { walk (step phase), amt (0..1.5 how much it moves),
// blink (0..1), mood: calm|scared|happy|dead, lx (horizontal lean) }.
function drawCharacter(c, x, y, r, skin, face, t, anim) {
  anim = anim || {};
  const amt = Math.min(1, anim.amt || 0), walk = anim.walk || 0, blink = anim.blink || 0, mood = anim.mood || 'calm';
  const { main, acc } = skinColors(skin, t);
  const idle = Math.sin(t * 0.07) * 0.025;
  const stepBob = Math.abs(Math.sin(walk)) * r * 0.14 * amt;
  const sy = 1 + idle + Math.sin(walk * 2) * 0.05 * amt, sx = 1 / sy;
  const lean = (anim.lx || 0) * 0.2 * amt;
  c.save();
  // ground shadow (shrinks while the body hops)
  c.fillStyle = 'rgba(0,0,0,.38)'; c.beginPath(); c.ellipse(x, y + r * 0.98, r * (0.95 - stepBob / r * 0.5), r * 0.3, 0, 0, 7); c.fill();
  // feet alternate while walking
  for (const s of [-1, 1]) {
    const ph = walk + (s > 0 ? Math.PI : 0), lift = Math.max(0, Math.sin(ph)) * r * 0.3 * amt;
    c.beginPath(); c.ellipse(x + s * r * 0.42, y + r * 0.84 - lift, r * 0.3, r * 0.21, 0, 0, 7);
    c.fillStyle = tone(main, -0.45); c.fill(); c.lineWidth = Math.max(1.5, r * 0.07); c.strokeStyle = 'rgba(0,0,0,.6)'; c.stroke();
  }
  // off hand swings with the stride
  const ba = face - 1.5 + Math.sin(walk) * 0.55 * amt;
  drawHand(c, x + Math.cos(ba) * r * 1.02, y - stepBob + Math.sin(ba) * r * 1.02, r, skin, t);
  // body
  c.translate(x, y - stepBob); c.rotate(lean); c.scale(sx, sy);
  shapePath(c, 0, 0, r, skin.shape);
  const g = c.createRadialGradient(-r * 0.38, -r * 0.45, r * 0.1, 0, 0, r * 1.2);
  g.addColorStop(0, tone(main, 0.4)); g.addColorStop(0.5, main); g.addColorStop(1, tone(main, -0.4));
  c.fillStyle = g; c.fill();
  c.save(); c.clip(); c.fillStyle = acc; c.strokeStyle = acc; c.globalAlpha = 0.5; drawPattern(c, 0, 0, r, skin.pattern); c.restore();
  shapePath(c, 0, 0, r, skin.shape);
  c.lineWidth = Math.max(2, r * 0.12); c.strokeStyle = 'rgba(0,0,0,.65)'; c.stroke();
  c.beginPath(); c.ellipse(-r * 0.35, -r * 0.5, r * 0.3, r * 0.14, -0.6, 0, 7); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill();
  // face: eyes look toward `face`
  const fx = Math.cos(face), fy = Math.sin(face), px = -fy, py = fx;
  for (const s of [-1, 1]) {
    const ex = fx * r * 0.3 + px * r * 0.34 * s, ey = fy * r * 0.3 + py * r * 0.34 * s;
    if (mood === 'dead') {
      c.strokeStyle = '#111'; c.lineWidth = Math.max(1.5, r * 0.08); c.beginPath();
      c.moveTo(ex - r * 0.12, ey - r * 0.12); c.lineTo(ex + r * 0.12, ey + r * 0.12); c.moveTo(ex + r * 0.12, ey - r * 0.12); c.lineTo(ex - r * 0.12, ey + r * 0.12); c.stroke();
    } else if (mood === 'happy') {
      c.strokeStyle = '#111'; c.lineWidth = Math.max(1.5, r * 0.09); c.beginPath(); c.arc(ex, ey + r * 0.05, r * 0.15, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else {
      const open = 1 - blink * 0.92, sc = mood === 'scared' ? 1.2 : 1;
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, r * 0.22 * sc, r * 0.26 * sc * open, 0, 0, 7); c.fill();
      c.lineWidth = Math.max(1, r * 0.05); c.strokeStyle = 'rgba(0,0,0,.6)'; c.stroke();
      if (open > 0.3) {
        c.fillStyle = '#111'; c.beginPath(); c.arc(ex + fx * r * 0.09, ey + fy * r * 0.09, r * (mood === 'scared' ? 0.07 : 0.11), 0, 7); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + fx * r * 0.04 - r * 0.04, ey + fy * r * 0.04 - r * 0.05, r * 0.035, 0, 7); c.fill();
      }
      if (mood === 'scared') { c.strokeStyle = '#111'; c.lineWidth = Math.max(1.2, r * 0.06); c.beginPath(); c.moveTo(ex - px * s * r * 0.2 - fx * r * 0.28, ey - py * s * r * 0.2 - fy * r * 0.28); c.lineTo(ex + px * s * r * 0.2 - fx * r * 0.4, ey + py * s * r * 0.2 - fy * r * 0.4); c.stroke(); }
    }
  }
  // mouth
  const mx = fx * r * 0.68, my = fy * r * 0.68;
  c.strokeStyle = '#111'; c.fillStyle = '#111'; c.lineWidth = Math.max(1.2, r * 0.07); c.lineCap = 'round';
  c.beginPath();
  if (mood === 'scared') { c.arc(mx, my, r * 0.09, 0, 7); c.fill(); }
  else if (mood === 'happy') { c.arc(mx, my - r * 0.04, r * 0.16, 0.15, Math.PI - 0.15); c.stroke(); }
  else if (mood === 'dead') { c.moveTo(mx - px * r * 0.14, my - py * r * 0.14); c.lineTo(mx + px * r * 0.14, my + py * r * 0.14); c.stroke(); }
  else { c.moveTo(mx - px * r * 0.1, my - py * r * 0.1); c.lineTo(mx + px * r * 0.1, my + py * r * 0.1); c.stroke(); }
  c.restore();
}

// Draw a blade whose grip sits at (x, y) pointing along `ang`. `s` scales the size.
function drawBlade(c, x, y, ang, skin, s, t) {
  const edge = skin.rainbow ? `hsl(${(t * 4) % 360},90%,60%)` : skin.edge;
  const glow = skin.rainbow ? `hsl(${(t * 4 + 120) % 360},90%,70%)` : skin.glow;
  const len = 52, st = skin.style;
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const grad = (a, b) => { const g = c.createLinearGradient(a, 0, b, 0); g.addColorStop(0, tone(edge, -0.35)); g.addColorStop(0.45, edge); g.addColorStop(1, tone(edge, 0.55)); return g; };
  const outline = () => { c.lineWidth = 1.6; c.strokeStyle = 'rgba(0,0,0,.65)'; c.stroke(); };
  const grip = () => {
    c.fillStyle = '#4e342e'; c.fillRect(-6, -2.6, 14, 5.2); c.fillStyle = '#3e2723';
    for (const k of [-3, 1, 5]) c.fillRect(k, -2.6, 1.2, 5.2);
    c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(-7, 0, 3.2, 0, 7); c.fill();
    c.fillStyle = '#ffca28'; c.fillRect(8, -8, 4, 16); c.fillStyle = glow; c.beginPath(); c.arc(10, 0, 2.2, 0, 7); c.fill();
  };
  c.shadowColor = glow; c.shadowBlur = 11 + 4 * Math.sin(t * 0.1);
  if (st === 'sword') {
    grip(); c.fillStyle = grad(12, len + 4); c.beginPath(); c.moveTo(12, -5); c.lineTo(len - 8, -4.5); c.lineTo(len + 5, 0); c.lineTo(len - 8, 4.5); c.lineTo(12, 5); c.closePath(); c.fill(); outline();
    c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(14, 0); c.lineTo(len, 0); c.stroke();
  } else if (st === 'katana') {
    grip(); c.fillStyle = grad(12, len + 4); c.beginPath(); c.moveTo(12, -3); c.quadraticCurveTo(len * 0.6, -17, len + 5, -7); c.lineTo(len, -2); c.quadraticCurveTo(len * 0.6, -7, 12, 3); c.closePath(); c.fill(); outline();
    c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 1; c.beginPath(); c.moveTo(14, -1); c.quadraticCurveTo(len * 0.6, -9, len, -4); c.stroke();
  } else if (st === 'saber') {
    c.fillStyle = '#555'; c.fillRect(-6, -3.4, 18, 6.8); c.fillStyle = '#999'; c.fillRect(2, -3.4, 2, 6.8);
    c.strokeStyle = glow; c.lineWidth = 11; c.beginPath(); c.moveTo(12, 0); c.lineTo(len + 6, 0); c.stroke();
    c.shadowBlur = 0; c.strokeStyle = edge; c.lineWidth = 7; c.beginPath(); c.moveTo(12, 0); c.lineTo(len + 6, 0); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 3.2; c.beginPath(); c.moveTo(12, 0); c.lineTo(len + 6, 0); c.stroke();
  } else if (st === 'dagger') {
    grip(); c.fillStyle = grad(12, len * 0.75); c.beginPath(); c.moveTo(12, -6.5); c.lineTo(len * 0.75, 0); c.lineTo(12, 6.5); c.closePath(); c.fill(); outline();
    c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(13, 0); c.lineTo(len * 0.7, 0); c.stroke();
  } else if (st === 'axe') {
    c.fillStyle = '#6d4c41'; c.fillRect(-6, -2.6, len + 2, 5.2); c.fillStyle = grad(len - 28, len + 12);
    c.beginPath(); c.moveTo(len - 10, -3); c.quadraticCurveTo(len + 6, -26, len + 16, -4); c.lineTo(len + 16, 4); c.quadraticCurveTo(len + 6, 26, len - 10, 3); c.closePath(); c.fill(); outline();
  } else if (st === 'scythe') {
    c.fillStyle = '#6d4c41'; c.fillRect(-6, -2.6, len + 2, 5.2); c.fillStyle = grad(len - 8, len + 24);
    c.beginPath(); c.moveTo(len - 4, -2.5); c.quadraticCurveTo(len + 28, -3, len + 18, -34); c.quadraticCurveTo(len + 8, -13, len - 10, -6); c.closePath(); c.fill(); outline();
  } else if (st === 'spear') {
    c.fillStyle = '#6d4c41'; c.fillRect(-8, -2.2, len + 6, 4.4); c.fillStyle = grad(len - 2, len + 26);
    c.beginPath(); c.moveTo(len - 2, -7.5); c.lineTo(len + 26, 0); c.lineTo(len - 2, 7.5); c.lineTo(len + 4, 0); c.closePath(); c.fill(); outline();
  } else if (st === 'trident') {
    c.fillStyle = '#6d4c41'; c.fillRect(-6, -2.2, len, 4.4); c.strokeStyle = edge; c.lineWidth = 4;
    c.beginPath(); c.moveTo(len - 4, -13); c.lineTo(len + 14, -13); c.moveTo(len - 4, 13); c.lineTo(len + 14, 13); c.moveTo(len - 4, 0); c.lineTo(len + 18, 0); c.moveTo(len - 4, -13); c.lineTo(len - 4, 13); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(len - 2, -13); c.lineTo(len + 13, -13); c.moveTo(len - 2, 13); c.lineTo(len + 13, 13); c.moveTo(len - 2, 0); c.lineTo(len + 17, 0); c.stroke();
  } else if (st === 'wand') {
    c.fillStyle = '#6d4c41'; c.fillRect(-6, -2.2, len, 4.4);
    const og = c.createRadialGradient(len + 5, -2, 1, len + 6, 0, 12); og.addColorStop(0, '#fff'); og.addColorStop(0.4, edge); og.addColorStop(1, tone(edge, -0.4));
    c.fillStyle = og; c.beginPath(); c.arc(len + 6, 0, 11, 0, 7); c.fill(); outline();
    c.fillStyle = glow; c.globalAlpha = 0.6 + 0.3 * Math.sin(t * 0.15); c.beginPath(); c.arc(len + 6, 0, 5, 0, 7); c.fill(); c.globalAlpha = 1;
  } else { // claw
    c.strokeStyle = tone(edge, -0.3); c.lineWidth = 6; for (const o of [-10, 0, 10]) { c.beginPath(); c.moveTo(4, o * 0.4); c.quadraticCurveTo(len * 0.7, o * 1.8 - 8, len + 5, o * 0.6 + 4); c.stroke(); }
    c.strokeStyle = edge; c.lineWidth = 3.5; for (const o of [-10, 0, 10]) { c.beginPath(); c.moveTo(4, o * 0.4); c.quadraticCurveTo(len * 0.7, o * 1.8 - 8, len + 5, o * 0.6 + 4); c.stroke(); }
  }
  c.restore();
}
