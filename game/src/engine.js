// Emberfall Tactics — rules engine: initiative order, movement, combat, enemy AI.
// Pure logic, no drawing: render.js reads the state this module mutates.

import { COLS, ROWS, TERRAIN, MISSIONS, makeUnit, resetIds } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function newGame(missionIdx = 0, carry = null) {
  resetIds();
  const m = MISSIONS[missionIdx];
  const units = [];
  for (const [cls, x, y] of m.heroes) {
    const hp = carry && carry[cls] != null ? Math.min(carry[cls], 999) : null;
    units.push(makeUnit(cls, 'hero', x, y, hp));
  }
  for (const [cls, x, y] of m.foes) units.push(makeUnit(cls, 'foe', x, y));
  const g = {
    missionIdx, mission: m, map: m.map, units,
    round: 1, queue: [], turnIdx: 0, active: null,
    phase: 'intro',            // intro | move | act | anim | over
    reachable: new Map(),      // key -> {cost, from}
    targets: [],               // units the active unit may strike/mend
    log: [], fx: [], banner: null, result: null, kills: 0,
    cursor: { x: 1, y: 3 }, hover: null, rngState: 1234567,
  };
  startRound(g);
  return g;
}

// Deterministic RNG so a battle can be replayed/tested; seeded per game.
export function rng(g) {
  g.rngState = (g.rngState * 1103515245 + 12345) & 0x7fffffff;
  return g.rngState / 0x7fffffff;
}

export const terrainAt = (g, x, y) => TERRAIN[g.map[y][x]];
export const unitAt = (g, x, y) => g.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const alive = (g, side) => g.units.filter(u => u.alive && u.side === side);

// Initiative: every living unit acts once per round, fastest first. Ties favour heroes,
// then the unit that has waited longest (stable by id). This interleaving is the game's
// heartbeat — the turn-order ribbon in the HUD shows exactly this queue.
export function startRound(g) {
  // Anti-stalemate: from round 13 the ember storm scorches everyone each round,
  // so a battle always ends (and turtling on a fort stops being free).
  if (g.round > 12) {
    pushLog(g, 'The ember storm rages — everyone burns for 2!');
    for (const u of g.units) if (u.alive) hurt(g, u, 2, 'poison');
  }
  g.queue = g.units.filter(u => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
  g.turnIdx = 0;
  for (const u of g.units) u.acted = false;
  beginTurn(g);
}

export function beginTurn(g) {
  while (g.turnIdx < g.queue.length && !g.queue[g.turnIdx].alive) g.turnIdx++;
  if (g.turnIdx >= g.queue.length) { g.round++; startRound(g); return; }
  const u = g.active = g.queue[g.turnIdx];
  u.movedTiles = 0;
  // Start-of-turn effects: poison ticks, fort/village mending.
  if (u.poison > 0) {
    u.poison--; hurt(g, u, 3, 'poison');
    pushLog(g, `${u.name} suffers 3 poison damage.`);
    if (!u.alive) { advance(g); return; }
  }
  const heal = terrainAt(g, u.x, u.y).heal;
  if (heal && u.hp < u.maxHp) {
    u.hp = Math.min(u.maxHp, u.hp + heal);
    addFx(g, u.x, u.y, '+' + heal, '#8fe388');
  }
  g.reachable = reachableTiles(g, u);
  g.targets = targetsFrom(g, u, u.x, u.y);
  g.phase = u.side === 'hero' ? 'move' : 'anim';
  g.banner = { text: u.side === 'hero' ? `${u.name}'s turn` : `${u.name} moves…`,
               sub: `Round ${g.round} · ${g.mission.title}`, t: 0 };
}

export function advance(g) {
  if (checkEnd(g)) return;
  g.turnIdx++;
  beginTurn(g);
}

export function checkEnd(g) {
  if (alive(g, 'foe').length === 0) {
    g.phase = 'over';
    g.result = g.missionIdx + 1 < MISSIONS.length ? 'mission-won' : 'campaign-won';
    return true;
  }
  if (alive(g, 'hero').length === 0) { g.phase = 'over'; g.result = 'defeat'; return true; }
  return false;
}

// Dijkstra over terrain costs. Enemy-occupied tiles block; allies may be passed through
// but not stopped on. Returns Map key -> {cost, from} for path reconstruction.
export function reachableTiles(g, u) {
  const seen = new Map([[key(u.x, u.y), { cost: 0, from: null }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(g, x, y);
      if (!isFinite(t.cost)) continue;
      const occ = unitAt(g, x, y);
      if (occ && occ.side !== u.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > u.move) continue;
      const k = key(x, y);
      if (!seen.has(k) || seen.get(k).cost > cost) {
        seen.set(k, { cost, from: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  // Tiles may be passed through but not stopped on when occupied (own start excepted).
  // They stay in the map so path reconstruction can walk through them; `stop` says
  // whether the unit may end its move there.
  for (const [k, v] of seen) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(g, x, y);
    v.stop = !occ || occ === u;
  }
  return seen;
}

export function pathTo(g, u, tx, ty) {
  const reach = g.reachable;
  if (!reach.has(key(tx, ty))) return null;
  const path = [];
  let k = key(tx, ty);
  while (k) { const [x, y] = k.split(',').map(Number); path.unshift({ x, y }); k = reach.get(k).from; }
  return path;
}

// Who can `u` strike (or mend, for the cleric) standing at (x,y)?
export function targetsFrom(g, u, x, y) {
  const out = [];
  for (const v of g.units) {
    if (!v.alive || v === u) continue;
    const d = Math.abs(v.x - x) + Math.abs(v.y - y);
    if (d < u.range[0] || d > u.range[1]) continue;
    if (u.special === 'mend') { if (v.side === u.side && v.hp < v.maxHp) out.push(v); }
    else if (v.side !== u.side) out.push(v);
  }
  return out;
}

// Damage forecast shared by the UI panel and the resolver, so they never disagree.
export function forecast(g, att, def, fromX = att.x, fromY = att.y) {
  let atk = att.atk + terrainAt(g, fromX, fromY).atk;
  if (att.hexed > 0) atk -= 4;
  if (def.side === 'hero' && g.units.some(u => u.alive && u.special === 'dread' &&
      Math.abs(u.x - att.x) + Math.abs(u.y - att.y) <= 2)) atk -= 2;
  if (att.special === 'backstab' && flanked(g, att, def)) atk += 6;
  if (att.special === 'lunge' && att.movedTiles >= 4) atk += 4;
  let guard = def.def + terrainAt(g, def.x, def.y).def;
  if (def.side === 'hero' && g.units.some(u => u.alive && u !== def &&
      u.special === 'shieldwall' && dist(u, def) === 1)) guard += 3;
  let crit = att.crit;
  const glyph = g.map[fromY][fromX];
  if (att.special === 'volley' && (glyph === 'h' || glyph === 'F')) crit += 15;
  const dmg = Math.max(1, atk - guard);
  const counter = def.alive && Math.abs(att.x - def.x) + Math.abs(att.y - def.y) >= def.range[0]
    && Math.abs(att.x - def.x) + Math.abs(att.y - def.y) <= def.range[1] && def.special !== 'mend'
    ? Math.max(1, Math.floor((def.atk - att.def - terrainAt(g, att.x, att.y).def) / 2)) : 0;
  return { dmg, crit, counter, lethal: dmg >= def.hp };
}

function flanked(g, att, def) {
  return g.units.some(u => u.alive && u.side === att.side && u !== att && dist(u, def) === 1);
}

export function hurt(g, u, amount, kind = 'hit') {
  u.hp -= amount; u.flash = 1;
  addFx(g, u.x, u.y, '-' + amount, kind === 'poison' ? '#b6e34d' : '#ffd9a0');
  if (u.hp <= 0 && u.alive) {
    u.alive = false; u.hp = 0;
    if (u.side === 'foe') g.kills++;
    pushLog(g, `${u.name} falls!`);
    addFx(g, u.x, u.y, '✕', '#ff7a5c');
  }
}

// Resolve one attack (or mend). Returns a short narration for the log/banner.
export function strike(g, att, def) {
  if (att.special === 'mend') {
    const healed = Math.min(12, def.maxHp - def.hp);
    def.hp += healed;
    addFx(g, def.x, def.y, '+' + healed, '#8fe388');
    pushLog(g, `${att.name} mends ${def.name} for ${healed}.`);
    return;
  }
  const f = forecast(g, att, def);
  const crit = rng(g) * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  hurt(g, def, dmg);
  pushLog(g, `${att.name} hits ${def.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}.`);
  if (att.special === 'splash') {
    for (const v of g.units) {
      if (v.alive && v.side !== att.side && v !== def && dist(v, def) === 1) {
        hurt(g, v, 4); pushLog(g, `Emberburst scorches ${v.name} for 4.`);
      }
    }
  }
  if (def.alive && att.special === 'venom') { def.poison = 2; pushLog(g, `${def.name} is poisoned.`); }
  if (def.alive && att.special === 'hex') { def.hexed = 1; pushLog(g, `${def.name} is hexed (-4 attack).`); }
  if (def.alive && att.special === 'smash') shove(g, att, def);
  if (def.alive && f.counter > 0) {
    hurt(g, att, f.counter);
    pushLog(g, `${def.name} counters for ${f.counter}.`);
  }
  if (att.hexed > 0) att.hexed = 0;
}

function shove(g, att, def) {
  const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
  const x = def.x + dx, y = def.y + dy;
  if (inBounds(x, y) && isFinite(terrainAt(g, x, y).cost) && !unitAt(g, x, y)) {
    def.x = x; def.y = y; pushLog(g, `${def.name} is shoved back!`);
  }
}

export function moveUnit(g, u, tx, ty) {
  const path = pathTo(g, u, tx, ty);
  if (!path) return null;
  u.movedTiles = path.length - 1;
  u.x = tx; u.y = ty;
  g.targets = targetsFrom(g, u, tx, ty);
  return path;
}

// ---- Enemy AI: utility scoring over every reachable tile × target -----------------
// Score = damage dealt (lethal is king) + terrain safety - exposure to hero retaliation
// + a pull toward the nearest hero so the pack actually engages. Hexers prefer targets
// they can debuff; stingers prefer unpoisoned victims; the warlord holds the fort.
export function planEnemyTurn(g, u) {
  const reach = reachableTiles(g, u);
  let best = null;
  const heroes = alive(g, u.side === 'foe' ? 'hero' : 'foe');
  for (const [k, v] of reach) {
    if (!v.stop) continue;
    const [x, y] = k.split(',').map(Number);
    const terr = terrainAt(g, x, y);
    const nearest = Math.min(...heroes.map(h => Math.abs(h.x - x) + Math.abs(h.y - y)));
    let score = -nearest * 3.2 + terr.def * 2.2 + terr.atk * 1.5 + terr.heal * 1.2;
    // The warlord holds his fort while heroes are near, but sallies out rather
    // than camp forever if they hang back.
    if (u.special === 'dread' && g.map[y][x] === 'F' && nearest <= 4) score += 14;
    // Exposure: heroes who could hit this tile next round.
    for (const h of heroes) {
      const d = Math.abs(h.x - x) + Math.abs(h.y - y);
      if (d <= h.move + h.range[1]) score -= Math.max(0, h.atk - u.def - terr.def) * 0.35;
    }
    const targets = targetsFrom(g, u, x, y);
    let target = null, targetScore = 0;
    for (const t of targets) {
      const f = forecast(g, { ...u, x, y }, t, x, y);
      let s = f.dmg * 3 + (f.lethal ? 60 : 0) - f.counter * 2;
      if (t.special === 'mend') s += 10;                    // kill the healer first
      if (u.special === 'venom' && t.poison === 0) s += 8;
      if (u.special === 'hex' && t.hexed === 0) s += 8;
      if (s > targetScore) { targetScore = s; target = t; }
    }
    score += targetScore;
    if (!best || score > best.score) best = { x, y, target, score };
  }
  return best;
}

export function addFx(g, x, y, text, color) {
  g.fx.push({ x, y, text, color, t: 0 });
}
export function pushLog(g, line) {
  g.log.push(line);
  if (g.log.length > 60) g.log.shift();
}
