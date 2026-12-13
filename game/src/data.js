// Emberfall Tactics — static game data: terrain, unit classes, missions.
// Everything here is original: names, numbers and maps were written for this game.

export const COLS = 13;
export const ROWS = 8;
export const TILE = 50;
export const BOARD_X = 14;
export const BOARD_Y = 62;

// Terrain keyed by the map glyph. cost = movement points to enter (Infinity = impassable),
// def = damage soaked while standing there, atk = damage bonus, heal = HP restored at turn start.
export const TERRAIN = {
  '.': { name: 'Meadow',  cost: 1,        def: 0, atk: 0, heal: 0 },
  'r': { name: 'Old Road',cost: 1,        def: 0, atk: 0, heal: 0 },
  'f': { name: 'Pinewood',cost: 2,        def: 2, atk: 0, heal: 0 },
  'h': { name: 'High Hill',cost: 2,       def: 1, atk: 2, heal: 0 },
  'w': { name: 'River',   cost: Infinity, def: 0, atk: 0, heal: 0 },
  'b': { name: 'Stone Bridge', cost: 1,   def: 0, atk: 0, heal: 0 },
  'F': { name: 'Ember Fort', cost: 1,     def: 3, atk: 0, heal: 4 },
  'v': { name: 'Village', cost: 1,        def: 1, atk: 0, heal: 3 },
  'm': { name: 'Crags',   cost: Infinity, def: 0, atk: 0, heal: 0 },
};

// Unit classes. range = [min, max] Manhattan distance. speed drives the initiative
// turn order. special names the class ability the engine resolves.
export const CLASSES = {
  knight: { label: 'Knight',   hp: 38, atk: 12, def: 4, move: 4, range: [1, 1], speed: 5,
            crit: 10, special: 'shieldwall', blurb: 'Shieldwall: adjacent allies take -3 damage.' },
  archer: { label: 'Longbow',  hp: 22, atk: 10, def: 1, move: 5, range: [2, 3], speed: 8,
            crit: 20, special: 'volley', blurb: 'Deadeye: +15% crit from a hill or fort.' },
  mage:   { label: 'Pyromancer', hp: 22, atk: 14, def: 0, move: 4, range: [1, 2], speed: 6,
            crit: 10, special: 'splash', blurb: 'Emberburst: hits splash 4 dmg to neighbours.' },
  cleric: { label: 'Cleric',   hp: 24, atk: 7,  def: 2, move: 5, range: [1, 2], speed: 7,
            crit: 5,  special: 'mend', blurb: 'Mend: heal an ally for 12 instead of attacking.' },
  rogue:  { label: 'Rogue',    hp: 24, atk: 10, def: 2, move: 6, range: [1, 1], speed: 10,
            crit: 25, special: 'backstab', blurb: 'Backstab: +6 dmg when flanking with an ally.' },
  brute:  { label: 'Cinder Brute', hp: 40, atk: 13, def: 3, move: 4, range: [1, 1], speed: 4,
            crit: 10, special: 'smash', blurb: 'Smash: shoves the target back a tile.' },
  stinger:{ label: 'Ash Stinger', hp: 22, atk: 9, def: 1, move: 6, range: [1, 1], speed: 11,
            crit: 20, special: 'venom', blurb: 'Venom: poisons for 3 dmg a turn.' },
  hexer:  { label: 'Hexer',    hp: 20, atk: 12, def: 0, move: 4, range: [1, 2], speed: 7,
            crit: 10, special: 'hex', blurb: 'Hex: -4 attack until the victim acts.' },
  warg:   { label: 'Ember Warg', hp: 26, atk: 11, def: 1, move: 7, range: [1, 1], speed: 12,
            crit: 15, special: 'lunge', blurb: 'Lunge: +4 dmg after moving 4+ tiles.' },
  warlord:{ label: 'Warlord Vorgath', hp: 52, atk: 15, def: 5, move: 4, range: [1, 1], speed: 6,
            crit: 15, special: 'dread', blurb: 'Dread aura: nearby heroes deal -2 damage.' },
};

const HERO_NAMES = {
  knight: 'Ser Branna', archer: 'Ysolde', mage: 'Cinder Maeve',
  cleric: 'Brother Ansel', rogue: 'Pip Underfoot',
};

// Two linked missions. Heroes carry their wounds between them (healed 40% at camp).
export const MISSIONS = [
  {
    title: 'Mission I — The Ford at Emberfall',
    objective: 'Rout the raiding party. Hold the bridge, use the pinewood.',
    map: [
      '..ff....w..fm',
      '.f...hh.w.f..',
      '....h...w..v.',
      'rr.rr.bbbrrrr',
      '..f....bw..f.',
      '.v..ff..w.hh.',
      '....f...w..f.',
      '..ff..v.w...m',
    ],
    heroes: [
      ['knight', 1, 3], ['archer', 0, 2], ['mage', 1, 5], ['cleric', 0, 4], ['rogue', 2, 4],
    ],
    foes: [
      ['brute', 11, 3], ['stinger', 10, 1], ['hexer', 12, 5], ['warg', 9, 6],
      ['brute', 12, 2], ['stinger', 11, 6],
    ],
  },
  {
    title: 'Mission II — Vorgath at the Fort',
    objective: 'Defeat Warlord Vorgath and his guard. The fort heals its holder.',
    map: [
      '.ff..m...ff..',
      '..h....f....v',
      '....ff...hh..',
      '.rr.rr..F.rrr',
      '..v....ff....',
      '.f..hh....f..',
      '....f..m..h..',
      '.ff.....ff...',
    ],
    heroes: [
      ['knight', 1, 3], ['archer', 0, 1], ['mage', 1, 5], ['cleric', 0, 4], ['rogue', 2, 3],
    ],
    foes: [
      ['warlord', 8, 3], ['brute', 9, 2], ['brute', 9, 4], ['hexer', 11, 3],
      ['warg', 10, 6], ['stinger', 11, 1], ['stinger', 12, 5],
    ],
  },
];

let nextId = 1;
export function makeUnit(cls, side, x, y, carryHp = null) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side, x, y,
    name: side === 'hero' ? HERO_NAMES[cls] : c.label,
    hp: carryHp ?? c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def, move: c.move, range: c.range, speed: c.speed,
    crit: c.crit, special: c.special,
    poison: 0, hexed: 0, movedTiles: 0, acted: false, alive: true,
    px: x, py: y, flash: 0, bobSeed: Math.random() * Math.PI * 2,
  };
}
export function resetIds() { nextId = 1; }
