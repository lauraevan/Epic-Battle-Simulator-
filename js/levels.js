// Campaign armies, survival waves and perks.
import { UNITS, byId } from './units.js';
import { rng } from './geo.js';
import { FIELD } from './world.js';

// [unit, count, x (distance from the centre), z, columns]
export const LEVELS = [
  { name: 'Peasant Problem', map: 'meadow', enemy: [['farmer', 8, 14, 0, 2]], k: 1.4, tip: 'Click your half of the field to place troops, then press Start.' },
  { name: 'Shield Line', map: 'meadow', enemy: [['legionary', 6, 14, 0, 1], ['velite', 4, 20, 0, 1]], k: 1.1, tip: 'Shields stop arrows from the front. Go round, or go heavy.' },
  { name: 'Arrow Weather', map: 'meadow', enemy: [['longbow', 12, 30, 0, 2], ['swordsman', 4, 18, 0, 1]], k: 1.05, tip: 'Archers fold the moment something fast reaches them.' },
  { name: 'Raiding Party', map: 'winter', enemy: [['raider', 12, 14, 0, 3], ['berserker', 3, 22, 0, 1], ['axethrower', 4, 26, 0, 1]], k: .95 },
  { name: 'Horse Trouble', map: 'desert', enemy: [['equites', 6, 24, 0, 2], ['legionary', 6, 14, 0, 1]], k: .95, tip: 'Long pointy things are good against horses.' },
  { name: 'Unwell Neighbours', map: 'warzone', enemy: [['zombie', 45, 22, 0, 6]], k: 1.05, tip: 'Anyone they kill joins them. Keep your distance.' },
  { name: 'The Duel Yard', map: 'desert', enemy: [['samurai', 5, 14, 0, 1], ['ninja', 5, 22, 0, 1], ['ronin', 3, 18, 0, 1]], k: .95, tip: 'Samurai swat arrows away. Bullets, less so.' },
  { name: 'Jumbo', map: 'desert', enemy: [['elephant', 2, 24, 0, 1], ['velite', 8, 16, 0, 1]], k: .9 },
  { name: 'Red Coats', map: 'meadow', enemy: [['musketeer', 16, 20, 0, 2], ['cannon', 2, 34, 0, 1], ['hussar', 2, 28, 0, 1]], k: 1, tip: 'After the volley comes a very long reload.' },
  { name: 'Siege Works', map: 'winter', enemy: [['catapult', 3, 44, 0, 1], ['ballista', 2, 36, 0, 1], ['knight', 4, 16, 0, 1], ['crossbow', 6, 24, 0, 1]], k: 1.02 },
  { name: 'First Contact', map: 'warzone', enemy: [['rifleman', 10, 22, 0, 2], ['gunner', 2, 28, 0, 1], ['medic', 2, 30, 0, 1]], k: 1.05, tip: 'Take control of a unit with F. You shoot straighter than they do.' },
  { name: 'Thunder Run', map: 'desert', enemy: [['jeep', 4, 26, 0, 1], ['lighttank', 2, 36, 0, 1]], k: .92, tip: 'Rocket troopers do double damage to armour.' },
  { name: 'Big Lad', map: 'meadow', enemy: [['giant', 2, 24, 0, 1], ['farmer', 14, 14, 0, 2]], k: .85 },
  { name: 'Spell Trouble', map: 'ember', enemy: [['wizard', 3, 30, 0, 1], ['pyromancer', 3, 26, 0, 1], ['skeleton', 24, 14, 0, 3]], k: .88, tip: 'Spread out. Lightning jumps between neighbours.' },
  { name: 'Air Show', map: 'meadow', enemy: [['biplane', 3, 40, 0, 1], ['rifleman', 8, 20, 0, 1]], k: .9, tip: 'Artillery cannot hit planes. Machine guns can.' },
  { name: 'Rocket Season', map: 'winter', enemy: [['hwacha', 3, 36, 0, 1], ['ashigaru', 14, 14, 0, 2], ['samurai', 4, 20, 0, 1]], k: .85 },
  { name: 'The Royal Guard', map: 'meadow', enemy: [['king', 1, 26, 0, 1], ['mknight', 4, 20, 0, 1], ['knight', 6, 14, 0, 1], ['longbow', 8, 34, 0, 1]], k: .82 },
  { name: 'Armoured Column', map: 'warzone', enemy: [['tank', 2, 30, 0, 1], ['apc', 2, 38, 0, 1], ['rifleman', 8, 22, 0, 1]], k: 1.02 },
  { name: 'Grid Square Removal', map: 'desert', enemy: [['mlrs', 1, 52, -6, 1], ['artillery', 1, 54, 10, 1], ['minigunner', 3, 24, 0, 1], ['riot', 8, 15, 0, 1]], k: 1.02, tip: 'Rocket trucks cannot aim close. Get close.' },
  { name: 'Helicopter Weather', map: 'winter', enemy: [['heli', 2, 40, 0, 1], ['sniper', 4, 46, 0, 1], ['gunner', 5, 24, 0, 1]], k: 1.02 },
  { name: 'Clash of Ages', map: 'warzone', enemy: [['heavy', 1, 34, 0, 1], ['legionary', 12, 14, 0, 2], ['musketeer', 10, 24, 0, 1], ['jarl', 2, 18, 0, 1], ['wizard', 2, 36, 0, 1]], k: .98 },
  { name: 'Metal Giants', map: 'ember', enemy: [['mech', 2, 28, 0, 1], ['rocketeer', 5, 36, 0, 1], ['minigunner', 3, 22, 0, 1]], k: .98 },
  { name: 'Everything Burns', map: 'ember', enemy: [['pyromancer', 5, 28, 0, 1], ['flamer', 5, 18, 0, 1], ['giant', 2, 22, 0, 1], ['mortar', 3, 46, 0, 1], ['zombie', 24, 12, 0, 2]], k: 1 },
  { name: 'The Last Battle', map: 'ember', enemy: [['mech', 2, 26, 0, 1], ['heavy', 1, 36, 0, 1], ['heli', 1, 46, 0, 1], ['king', 1, 22, 0, 1], ['knight', 8, 14, 0, 1], ['gunner', 6, 30, 0, 1], ['artillery', 1, 54, 0, 1]], k: .96 },
];
export function formation(id, n, x, z, cols, side = 1) { // side: +1 red half, -1 blue half
  const r = byId[id].radius, gx = Math.max(1.7, r * 2.5), gz = Math.max(1.7, r * 2.6), rows = Math.ceil(n / cols), out = []; for (let i = 0; i < n; i++) { const c = i % cols, w = i / cols | 0; out.push([id, side * (x + c * gx), z + (w - (rows - 1) / 2) * gz]); } return out.map(([a, b, c]) => [a, Math.max(-FIELD.x, Math.min(FIELD.x, b)), Math.max(-FIELD.z, Math.min(FIELD.z, c))]);
}
export const armyCost = l => l.reduce((s, [id, n]) => s + byId[id].cost * n, 0);
for (const l of LEVELS) { l.cost = armyCost(l.enemy); l.budget = Math.round(l.cost * l.k / 50) * 50; }
export const levelUnits = l => l.enemy.flatMap(e => formation(...e));

export function wave(n, seed = Math.random() * 1e9) { // survival opponent for round n
  const r = rng(seed), fac = ['rome', 'medieval', 'viking', 'east', 'powder', 'modern', 'legends', 'ancient', 'west', 'future'], boss = n % 5 === 0; let gold = 320 + n * 210 + n * n * 26; const themes = [fac[r() * fac.length | 0], fac[r() * fac.length | 0]]; if (n > 5) themes.push('vehicles'); const out = {}; const cap = 90 + n * (boss ? 240 : 125);
  const pool = UNITS.filter(u => themes.includes(u.faction) && u.cost <= cap && !u.support); if (boss) { const b = UNITS.filter(u => u.cost <= gold * .75 && u.cost >= gold * .25 && u.cost > 380).sort(() => r() - .5)[0]; if (b) { out[b.id] = 1; gold -= b.cost; } } for (let k = 0; k < 200 && gold > 35 && pool.length; k++) { const u = pool[r() * pool.length | 0]; if (u.cost > gold) continue; const c = Math.min(Math.floor(gold / u.cost), 1 + (r() * 5 | 0)); out[u.id] = (out[u.id] || 0) + c; gold -= c * u.cost; }
  let far = 26; const near = 13, list = []; for (const [id, c] of Object.entries(out)) { const u = byId[id]; const x = u.ranged || u.fly ? (far += 4) : near + r() * 8; list.push(...formation(id, Math.min(c, 40), Math.min(x, 50), (r() - .5) * 16, Math.ceil(c / 12))); } return { units: list, boss, themes };
}
export const PERKS = [
  { id: 'dmg', name: 'Sharper Everything', text: 'All damage +18%', f: m => m.dmg = (m.dmg || 1) * 1.18 }, { id: 'hp', name: 'Second Breakfast', text: 'New troops get +20% health', f: m => m.hp = (m.hp || 1) * 1.2 }, { id: 'rate', name: 'Double Espresso', text: 'Attack 15% faster', f: m => m.rate = (m.rate || 1) * 1.15 }, { id: 'speed', name: 'Good Shoes', text: 'Move 20% faster', f: m => m.speed = (m.speed || 1) * 1.2 }, { id: 'armor', name: 'Extra Padding', text: 'Take 12% less damage', f: m => m.armor = (m.armor || 1) * .88 },
  { id: 'vamp', name: 'Vampire Mode', text: 'Heal for 12% of damage dealt', f: m => m.vamp = (m.vamp || 0) + .12 }, { id: 'blast', name: 'Bigger Booms', text: 'Explosions 25% larger', f: m => m.blast = (m.blast || 1) * 1.25 }, { id: 'range', name: 'Binoculars', text: 'Ranged units reach 20% further', f: m => m.range = (m.range || 1) * 1.2 }, { id: 'pierce', name: 'Straight Through', text: 'Projectiles hit one more enemy', f: m => m.pierce = (m.pierce || 0) + 1 }, { id: 'boomKill', name: 'Volatile', text: '20% of kills explode', f: m => m.boomKill = (m.boomKill || 0) + .2 }, { id: 'raise', name: 'Recruitment Drive', text: '15% of kills rise as your zombies', f: m => m.raise = (m.raise || 0) + .15 }, { id: 'fireBlast', name: 'Hot Sauce', text: 'Explosions set people on fire', once: 1, f: m => m.fireBlast = 1 }, { id: 'gold', name: 'War Profits', text: 'Earn 25% more gold every round', f: m => m.gold = (m.gold || 1) * 1.25 }, { id: 'cash', name: 'Big Bag of Money', text: '+600 gold right now', cash: 600, f: () => {} },
];
