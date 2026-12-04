// ============================================================
// 60 swords, balanced with a point budget (see swordCost):
//   common ~1.0 point, legendary ~2.0 points. Penalties (slower, shorter range...)
//   are negative points, so "big bonus + drawback" swords land on the same budget.
// You never roll a sword - you pick 1 of the 3 offered to you.
// ============================================================
const SWORD_DEFS = [
  // ---- original 10 ----
  ['Whirlwind Edge', '#c77dff', '↻', 'Your curves are 50% bigger.', { curve: 1.5 }, 'katana'],
  ['Swiftblade', '#4ad0ff', '»', 'You move 20% faster.', { speed: 1.2 }, 'dagger'],
  ['Dashfang', '#ff9f43', '➤', 'Dash forward every time you hit the ball.', { dash: 130 }, 'claw'],
  ['Titan Cleaver', '#ff5252', '✹', 'Stronger hits: the ball leaves 15% faster.', { hitPower: 1.15 }, 'axe'],
  ['Patience', '#3ddc84', '◔', 'Your parry lasts a bit longer (+30%).', { parryWin: 1.3 }, 'wand'],
  ['Dampener', '#7fd8ff', '▾', 'Your parries make the ball a bit slower.', { soft: 0.88 }, 'spear'],
  ['Wide Arc', '#ffd54f', '◎', 'Your parry range is a bit bigger (+25%).', { parryRange: 1.25 }, 'scythe'],
  ['Quicksilver', '#e0f7fa', '⚡', 'Parry cooldown is 0.5 seconds shorter.', { cdMinus: 30 }, 'saber', true],
  ['Verdant Blade', '#69f0ae', '❖', 'Where you parry, the ground turns green and slows your opponent.', { zone: { type: 'field', r: 85, t: 480, slow: 0.5, rgb: [105, 240, 174] } }, 'trident', true],
  ['Spiral Edge', '#ff80ff', '∞', 'Your curves are 2x bigger.', { curve: 2 }, 'sword', true],
  // ---- 40 more common ----
  ['Gale Edge', '#7fe6ff', '✦', 'Move 10% faster and curve 25% harder.', { speed: 1.1, curve: 1.25 }, 'sword'],
  ['Hammerfall', '#ff7043', '☄', 'Hits 10% harder, curves 15% bigger.', { hitPower: 1.1, curve: 1.15 }, 'axe'],
  ['Pendulum', '#b388ff', '☯', 'Curves 30% bigger, parry 12% longer.', { curve: 1.3, parryWin: 1.12 }, 'katana'],
  ['Cyclone Blade', '#80cbc4', '❂', 'Curves 75% bigger, but you move 10% slower.', { curve: 1.75, speed: 0.9 }, 'scythe'],
  ['Brutal Fang', '#e53935', '☠', 'Hits 22% harder, parry window 13% shorter.', { hitPower: 1.22, parryWin: 0.87 }, 'claw'],
  ['Shockwave', '#ffab40', '✺', 'Every parry knocks your opponent back.', { knock: 80 }, 'axe'],
  ['Frostbite', '#81d4fa', '❄', 'Parries slow your opponent 30% for 1.5s.', { pslow: [0.7, 1.5] }, 'spear'],
  ['Stinger', '#ffeb3b', '✚', 'Parries have a 12% chance to stun for 0.5s.', { stun: 0.12 }, 'dagger'],
  ['Sparkcaster', '#ea80fc', '✧', 'Parries slow your opponent 20% for 2.2s.', { pslow: [0.8, 2.2] }, 'wand'],
  ['Bulwark', '#90a4ae', '⬣', 'Balls aimed at you are 8% slower, range +5%.', { ballSlow: 0.92, parryRange: 1.05 }, 'sword'],
  ['Steadfast', '#a1887f', '▣', 'Curves aimed at you are halved.', { curveResist: 0.5 }, 'axe'],
  ["Fortune's Edge", '#ffd54f', '♣', '10% chance a hit on you is deflected.', { lucky: 0.1 }, 'sword'],
  ['Guardian', '#4db6ac', '♦', 'Balls aimed at you 5% slower, 5% deflect.', { ballSlow: 0.95, lucky: 0.05 }, 'spear'],
  ['Wardblade', '#b3e5fc', '◈', 'Untouchable for 0.3s after every parry.', { ghostPar: 0.3 }, 'saber'],
  ['Buckler', '#9ccc65', '◉', 'Parry 20% longer, enemy curves 20% weaker.', { parryWin: 1.2, curveResist: 0.8 }, 'wand'],
  ['Hourglass', '#ffcc80', '◐', 'Parry 15% longer, balls at you 5% slower.', { parryWin: 1.15, ballSlow: 0.95 }, 'trident'],
  ['Featherguard', '#e0f7fa', '❋', 'Parries slow the ball 6%, you move 10% faster.', { soft: 0.94, speed: 1.1 }, 'dagger'],
  ['Stonewall', '#78909c', '▦', 'Parries slow the ball 18%, but you move 10% slower.', { soft: 0.82, speed: 0.9 }, 'axe'],
  ['Mirrorshard', '#ce93d8', '◇', 'Enemy curves 30% weaker, parries slow the ball 5%.', { curveResist: 0.7, soft: 0.95 }, 'katana'],
  ['Zephyr', '#a5d6a7', '➶', 'Move 10% faster and dash a little on every parry.', { speed: 1.1, dash: 65 }, 'dagger'],
  ['Lunge', '#ff8a65', '⇢', 'Short dash on every parry, range +6%.', { dash: 100, parryRange: 1.06 }, 'spear'],
  ['Sprinter', '#4dd0e1', '≫', 'After a parry you run 30% faster for 1.5s.', { burst: [1.3, 1.5] }, 'sword'],
  ['Skater', '#9fa8da', '∿', 'After a parry you run 20% faster for 2.2s.', { burst: [1.2, 2.2] }, 'saber'],
  ['Rushblade', '#ef5350', '⇛', 'Long dash on every parry, but you move 3% slower.', { dash: 150, speed: 0.97 }, 'claw'],
  ['Swiftcurve', '#80deea', '≈', 'A bit faster, curvier, with a mini-dash.', { speed: 1.06, curve: 1.2, dash: 40 }, 'katana'],
  ['Quickdraw', '#fff176', '⌖', 'Parry cooldown 25% shorter.', { parryCd: 0.75 }, 'dagger'],
  ['Metronome Blade', '#bcaaa4', '♪', 'Parry cooldown 15% shorter, parry 12% longer.', { parryCd: 0.85, parryWin: 1.12 }, 'sword'],
  ['Rhythm', '#f48fb1', '♫', 'Every parry cuts your ability cooldown by 1s.', { abOnParry: 1 }, 'wand'],
  ['Tempo', '#aed581', '◷', 'Your ability recharges 20% faster.', { abCd: 0.8 }, 'trident'],
  ['Ready Blade', '#ffe082', '✓', 'Ability ready at round start; parries trim 0.5s off it.', { ready: true, abOnParry: 0.5 }, 'sword'],
  ['Momentum', '#ff8a80', '↗', 'Each parry widens your window; you move 4% slower.', { combo: true, speed: 0.96 }, 'scythe'],
  ['Precision', '#e6ee9c', '⊕', 'Very close parries are PERFECT; range -5%.', { perfect: true, parryRange: 0.95 }, 'saber'],
  ['Lazy Spin', '#d1a3ff', '↺', 'Even standing still, your parries curve.', { minCurve: 0.4 }, 'wand'],
  ['Tidebreaker', '#4fc3f7', '≋', 'Curves 20% bigger; standing parries curve a bit.', { curve: 1.2, minCurve: 0.24 }, 'scythe'],
  ['Overdrive', '#ffb74d', '⌁', 'Ability 10% faster, hits 7% harder.', { abCd: 0.9, hitPower: 1.07 }, 'axe'],
  ['Chronos', '#b0bec5', '⊙', 'Parry cd -10%, window +6%, balls at you 4% slower.', { parryCd: 0.9, ballSlow: 0.96, parryWin: 1.06 }, 'trident'],
  ['Tripwire', '#ff7043', '⚑', 'Parry drops a mine (stuns 0.8s); you move 10% slower.', { zone: { type: 'mine' }, speed: 0.9 }, 'dagger'],
  ['Mossblade', '#81c784', '✿', 'Small green patch where you parry; range +6%.', { zone: { type: 'field', r: 60, t: 360, slow: 0.5, rgb: [105, 240, 174] }, parryRange: 1.06 }, 'sword'],
  ['Rimeblade', '#b3e5fc', '❅', 'Frost patch where you parry; you move 7% faster.', { zone: { type: 'field', r: 55, t: 300, slow: 0.4, rgb: [150, 215, 255] }, speed: 1.07 }, 'spear'],
  ['Stormcaller', '#9575cd', '☈', 'Ability ready at round start, curves 25% bigger.', { ready: true, curve: 1.25 }, 'wand'],
  // ---- 10 more legendary ----
  ['Phoenix Edge', '#ff6e40', '♛', 'Every 3rd parry gives you a shield.', { shieldEvery: 3 }, 'sword', true],
  ['Void Reaper', '#7c4dff', '☾', 'Curves 50% bigger; parries slow the enemy 30% for 1.5s.', { curve: 1.5, pslow: [0.7, 1.5] }, 'scythe', true],
  ['Timeweaver', '#80d8ff', '⟳', 'Your parry cooldown is cut in half.', { parryCd: 0.5 }, 'saber', true],
  ['Tempest', '#40c4ff', '☁', 'Move 20% faster, plus a 30% burst after each parry.', { speed: 1.2, burst: [1.3, 1.5] }, 'trident', true],
  ['Seismic Fang', '#ff9100', '☗', 'Big knockback on every parry, 5% chance to stun.', { knock: 130, stun: 0.05 }, 'claw', true],
  ['Glacier Heart', '#4fc3f7', '❆', 'Big frost field where you parry; balls at you 4% slower.', { zone: { type: 'field', r: 75, t: 420, slow: 0.4, rgb: [150, 215, 255] }, ballSlow: 0.96 }, 'spear', true],
  ['Bastion', '#8d6e63', '♖', 'Balls aimed at you 12% slower; enemy curves 40% weaker.', { ballSlow: 0.88, curveResist: 0.6 }, 'axe', true],
  ['Resonance', '#f06292', '♬', 'Every parry cuts ability cooldown 1.5s; abilities 10% faster.', { abOnParry: 1.5, abCd: 0.9 }, 'wand', true],
  ['Ghost Edge', '#cfd8dc', '⚇', 'Untouchable for 0.6s after every parry.', { ghostPar: 0.6 }, 'katana', true],
  ['Lucky Seven', '#ffd740', '⑦', '20% chance that any hit on you is deflected.', { lucky: 0.2 }, 'sword', true],
];

// Point value of each power (the balance rules). Common swords sum to ~1, legendary ~2.
const SWORD_COST = {
  curve: (m) => (m - 1) * 2, speed: (m) => (m - 1) * 5, hitPower: (m) => (m - 1) * 6.67, parryWin: (m) => (m - 1) * 3.33,
  parryRange: (m) => (m - 1) * 4, soft: (m) => (1 - m) * 8.33, cdMinus: (f) => f / 15, dash: (d) => d / 130,
  parryCd: (m) => (1 - m) * 4, ballSlow: (m) => (1 - m) * 10, curveResist: (m) => (1 - m) * 2, lucky: (p) => p * 10,
  abCd: (m) => (1 - m) * 5, abOnParry: (s) => s, burst: (v) => (v[0] - 1) * v[1] * 2.2, pslow: (v) => (1 - v[0]) * v[1] * 2.2,
  knock: (d) => d / 80, stun: (p) => p * 8, ghostPar: (s) => s * 3.3, shieldEvery: (n) => 6 / n, ready: () => 0.5,
  combo: () => 1.2, perfect: () => 1.2, minCurve: (v) => v * 2.5,
  zone: (z) => (z.type === 'mine' ? 1.5 : 2 * Math.pow(z.r / 85, 2) * (z.t / 480) * ((1 - z.slow) / 0.5)),
};
function swordCost(mods) {
  let total = 0;
  for (const k of Object.keys(mods)) total += SWORD_COST[k](mods[k]);
  return Math.round(total * 100) / 100;
}

const SWORDS = SWORD_DEFS.map((d, i) => {
  const legendary = !!d[6];
  const skinName = d[0] + ' blade';
  return {
    id: i, name: d[0], legendary, color: d[1], icon: d[2], desc: d[3], mods: d[4], cost: swordCost(d[4]),
    // each sword has its own themed blade skin, used automatically when you pick it
    skin: { id: 'sword' + i, name: skinName, edge: d[1], glow: tone(d[1], 0.45), style: d[5], trail: i % 4, rainbow: d[0] === 'Spiral Edge' },
  };
});
const COMMON_SWORDS = SWORDS.filter((s) => !s.legendary).map((s) => s.id);
const LEGENDARY_SWORDS = SWORDS.filter((s) => s.legendary).map((s) => s.id);
const LEGENDARY_CHANCE = 0.2;

// 3 choices. Every common sword is equally likely; with a 20% chance one of the
// 3 slots is a legendary instead (each legendary equally likely).
function swordOptions() {
  const pool = COMMON_SWORDS.slice(), out = [];
  while (out.length < 3) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  if (Math.random() < LEGENDARY_CHANCE) {
    out[Math.floor(Math.random() * 3)] = LEGENDARY_SWORDS[Math.floor(Math.random() * LEGENDARY_SWORDS.length)];
  }
  return out;
}
