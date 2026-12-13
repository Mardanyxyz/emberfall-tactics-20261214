// Emberfall Tactics — entry point: input (mouse + keyboard), animation sequencing,
// enemy-turn playback and the deterministic screenshot scenes (?shot=…).

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y } from './data.js';
import {
  newGame, key, unitAt, pathTo, moveUnit, strike, advance, planEnemyTurn,
  targetsFrom, checkEnd, pushLog, alive,
} from './engine.js';
import { draw } from './render.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

let g = newGame(0);
const ui = { path: null, focusUnit: null, forecast: null, moved: false };
let anim = null;          // {unit, path, t, then}
let enemyTimer = 0;
let last = performance.now();

function reset(missionIdx = 0, carry = null) {
  g = newGame(missionIdx, carry);
  ui.path = null; ui.focusUnit = null; ui.forecast = null; ui.moved = false;
  anim = null; enemyTimer = 0;
  if (g.active) g.cursor = { x: g.active.x, y: g.active.y };
}

function carryWounds() {
  const carry = {};
  for (const u of g.units) {
    if (u.side !== 'hero') continue;
    const healed = u.alive ? u.hp + Math.round((u.maxHp - u.hp) * 0.4) : Math.round(u.maxHp * 0.5);
    carry[u.cls] = Math.min(u.maxHp, healed);
  }
  return carry;
}

function beginHeroTurnIfNeeded() {
  ui.moved = false; ui.path = null; ui.forecast = null;
  if (g.active && g.active.side === 'hero' && g.phase === 'move') {
    g.cursor = { x: g.active.x, y: g.active.y };
    ui.focusUnit = g.active;
    sfx.turn();
  }
}

function endActiveTurn() {
  ui.moved = false; ui.path = null; ui.forecast = null;
  advance(g);
  if (g.phase === 'over') { g.result === 'defeat' ? sfx.lose() : sfx.win(); return; }
  beginHeroTurnIfNeeded();
  if (g.active && g.active.side === 'foe') enemyTimer = 0.85;
}

// Animate a unit gliding along its path, then run `then`.
function animatePath(unit, path, then) {
  if (!path || path.length < 2) { unit.px = unit.x; unit.py = unit.y; then && then(); return; }
  anim = { unit, path, seg: 0, t: 0, then };
}

function heroMoveTo(tx, ty) {
  const u = g.active;
  const path = moveUnit(g, u, tx, ty);
  if (!path) return false;
  ui.path = null;
  animatePath(u, path, () => {
    ui.moved = true;
    g.phase = 'act';
    if (g.targets.length === 0) {
      pushLog(g, `${u.name} moves and waits.`);
      setTimeout(endActiveTurn, 260);
    } else {
      ui.forecast = { att: u, def: g.targets[0] };
      g.cursor = { x: g.targets[0].x, y: g.targets[0].y };
    }
  });
  return true;
}

function heroStrike(target) {
  const u = g.active;
  ui.forecast = null;
  if (u.special === 'mend') sfx.heal(); else { sfx.swing(); setTimeout(() => sfx.hit(), 90); }
  strike(g, u, target);
  if (!target.alive) sfx.death();
  setTimeout(endActiveTurn, 620);
}

function heroWait() {
  if (!g.active || g.active.side !== 'hero' || anim) return;
  pushLog(g, `${g.active.name} waits.`);
  endActiveTurn();
}

// One enemy activation, played back with pauses so the player can follow it.
function runEnemy() {
  const u = g.active;
  if (!u || u.side !== 'foe' || g.phase === 'over') return;
  const plan = planEnemyTurn(g, u);
  const path = moveUnit(g, u, plan.x, plan.y);
  animatePath(u, path, () => {
    if (plan.target && plan.target.alive && targetsFrom(g, u, u.x, u.y).includes(plan.target)) {
      sfx.swing(); setTimeout(() => sfx.hit(), 90);
      strike(g, u, plan.target);
      if (!plan.target.alive) sfx.death();
      setTimeout(endActiveTurn, 650);
    } else {
      pushLog(g, `${u.name} advances.`);
      setTimeout(endActiveTurn, 320);
    }
  });
}

function tileFromEvent(ev) {
  const r = canvas.getBoundingClientRect();
  const mx = (ev.clientX - r.left) * (canvas.width / r.width);
  const my = (ev.clientY - r.top) * (canvas.height / r.height);
  const x = Math.floor((mx - BOARD_X) / TILE), y = Math.floor((my - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function refreshHover() {
  const { x, y } = g.cursor;
  const occ = unitAt(g, x, y);
  ui.focusUnit = occ || g.active;
  ui.path = null; ui.forecast = null;
  const u = g.active;
  if (!u || u.side !== 'hero' || anim || g.phase === 'over' || g.phase === 'intro') return;
  if (!ui.moved && g.reachable.get(key(x, y))?.stop && !(x === u.x && y === u.y)) {
    ui.path = pathTo(g, u, x, y);
  }
  if (occ && g.targets.includes(occ) && (ui.moved || g.phase === 'act' || true)) {
    // Forecast is shown whenever a strikeable foe is under the cursor after moving,
    // and also before moving if already in range (clicking then strikes in place).
    if (ui.moved || targetsFrom(g, u, u.x, u.y).includes(occ)) ui.forecast = { att: u, def: occ };
  }
}

function confirmTile(x, y) {
  if (g.phase === 'intro') { g.phase = g.active.side === 'hero' ? 'move' : 'anim'; beginHeroTurnIfNeeded(); return; }
  if (g.phase === 'over') {
    if (g.result === 'mission-won') reset(1, carryWounds());
    else if (g.result === 'campaign-won') reset(0);
    else reset(g.missionIdx);
    return;
  }
  const u = g.active;
  if (!u || u.side !== 'hero' || anim) return;
  const occ = unitAt(g, x, y);
  if (occ && g.targets.includes(occ) &&
      (ui.moved || targetsFrom(g, u, u.x, u.y).includes(occ))) {
    heroStrike(occ); return;
  }
  if (!ui.moved && g.reachable.get(key(x, y))?.stop) {
    if (x === u.x && y === u.y) { // clicked self: skip movement, offer strikes/wait
      ui.moved = true; g.phase = 'act';
      if (g.targets.length) ui.forecast = { att: u, def: g.targets[0] };
      else heroWait();
      return;
    }
    sfx.select(); heroMoveTo(x, y);
  }
}

canvas.addEventListener('mousemove', ev => {
  const t = tileFromEvent(ev); if (!t) return;
  if (t.x !== g.cursor.x || t.y !== g.cursor.y) { g.cursor = t; refreshHover(); }
});
canvas.addEventListener('click', ev => {
  canvas.focus();
  const t = tileFromEvent(ev); if (!t) { confirmTile(g.cursor.x, g.cursor.y); return; }
  g.cursor = t; confirmTile(t.x, t.y); refreshHover();
});

window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  if (k === 'r') { reset(g.missionIdx); return; }
  if (k === 'enter' || k === ' ') {
    if (g.phase === 'intro' || g.phase === 'over') confirmTile(g.cursor.x, g.cursor.y);
    else confirmTile(g.cursor.x, g.cursor.y);
    refreshHover(); return;
  }
  if (k === 'w' || k === 'escape') { heroWait(); return; }
  if (k === 'tab') {
    ev.preventDefault();
    const foes = g.targets.length ? g.targets : alive(g, 'foe');
    if (foes.length) {
      const i = foes.findIndex(f => f.x === g.cursor.x && f.y === g.cursor.y);
      const next = foes[(i + 1) % foes.length];
      g.cursor = { x: next.x, y: next.y }; refreshHover();
    }
    return;
  }
  const step = { arrowup: [0, -1], w: null, arrowdown: [0, 1], s: [0, 1],
                 arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
  if (step) {
    g.cursor = {
      x: Math.max(0, Math.min(COLS - 1, g.cursor.x + step[0])),
      y: Math.max(0, Math.min(ROWS - 1, g.cursor.y + step[1])),
    };
    refreshHover();
  }
});

// ---- Screenshot scenes: deterministic staged moments of the real game -------------
function stageShot(name) {
  if (name === 'cover') {
    // Mid-battle on mission I: rogue active, blue move range + path to the bridge.
    g.phase = 'move';
    const rogue = g.units.find(u => u.cls === 'rogue');
    g.queue = [rogue, ...g.queue.filter(u => u !== rogue)];
    g.turnIdx = 0; g.active = rogue;
    const { reachableTiles } = window.__engine;
    g.reachable = reachableTiles(g, rogue);
    g.targets = targetsFrom(g, rogue, rogue.x, rogue.y);
    g.cursor = { x: 6, y: 3 };
    ui.path = pathTo(g, rogue, 6, 3);
    ui.focusUnit = rogue;
    pushLog(g, 'Pip Underfoot slips toward the bridge…');
    pushLog(g, 'Ser Branna holds the ford. The raiders are coming.');
  } else if (name === 'battle') {
    // Mission II at the fort: knight about to strike Vorgath, forecast open.
    reset(1);
    g.phase = 'act'; ui.moved = true;
    const knight = g.units.find(u => u.cls === 'knight');
    const boss = g.units.find(u => u.cls === 'warlord');
    knight.x = 7; knight.y = 3; knight.px = 7; knight.py = 3;
    const mage = g.units.find(u => u.cls === 'mage');
    mage.x = 6; mage.y = 4; mage.px = 6; mage.py = 4;
    const archer = g.units.find(u => u.cls === 'archer');
    archer.x = 5; archer.y = 2; archer.px = 5; archer.py = 2;
    boss.hp = 31;
    g.queue = [knight, ...g.queue.filter(u => u !== knight)];
    g.turnIdx = 0; g.active = knight; g.round = 4;
    g.targets = targetsFrom(g, knight, knight.x, knight.y);
    g.cursor = { x: boss.x, y: boss.y };
    ui.focusUnit = boss;
    ui.forecast = { att: knight, def: boss };
    g.banner = null;
    pushLog(g, 'Cinder Maeve scorches the brute for 9 — CRITICAL!');
    pushLog(g, 'Vorgath smashes Ser Branna back across the road!');
    pushLog(g, "Ser Branna's turn — the fort is in reach.");
  } else if (name === 'heal') {
    // Cleric mending a wounded knight while the warg closes in.
    g.phase = 'act'; ui.moved = true;
    const cleric = g.units.find(u => u.cls === 'cleric');
    const knight = g.units.find(u => u.cls === 'knight');
    const warg = g.units.find(u => u.cls === 'warg');
    cleric.x = 4; cleric.y = 3; cleric.px = 4; cleric.py = 3;
    knight.x = 5; knight.y = 3; knight.px = 5; knight.py = 3; knight.hp = 13;
    warg.x = 7; warg.y = 4; warg.px = 7; warg.py = 4;
    const brute = g.units.find(u => u.cls === 'brute');
    brute.x = 8; brute.y = 3; brute.px = 8; brute.py = 3; brute.hp = 22;
    g.queue = [cleric, warg, knight, ...g.queue.filter(u => ![cleric, warg, knight].includes(u))];
    g.turnIdx = 0; g.active = cleric; g.round = 3;
    g.targets = targetsFrom(g, cleric, cleric.x, cleric.y);
    g.cursor = { x: knight.x, y: knight.y };
    ui.focusUnit = knight;
    ui.forecast = { att: cleric, def: knight };
    g.banner = null;
    pushLog(g, 'The Ember Warg lunges at Ser Branna for 12!');
    pushLog(g, "Brother Ansel's turn — mend or smite?");
  } else if (name === 'victory') {
    reset(1);
    for (const u of g.units) if (u.side === 'foe') u.alive = false;
    g.kills = 7; g.round = 6;
    checkEnd(g);
    g.banner = null;
  }
  if (g.banner) g.banner.t = 9; // keep banners out of staged shots unless wanted
  if (name === 'cover') g.banner = { text: "Pip Underfoot's turn", sub: 'Round 1 · Mission I — The Ford at Emberfall', t: 0.5 };
}

import * as engine from './engine.js';
window.__engine = engine;
if (SHOT) stageShot(SHOT);
else g.phase = 'intro';
refreshHover();
canvas.focus();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const time = now / 1000;
  if (g.banner) g.banner.t += dt;
  for (const f of g.fx) f.t += dt;
  g.fx = g.fx.filter(f => f.t < 1.15);
  for (const u of g.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.2);

  if (anim) {
    const a = anim;
    a.t += dt * 5.2;
    const from = a.path[a.seg], to = a.path[a.seg + 1];
    if (to) {
      const t = Math.min(1, a.t);
      a.unit.px = from.x + (to.x - from.x) * t;
      a.unit.py = from.y + (to.y - from.y) * t;
      if (a.t >= 1) { a.seg++; a.t = 0; sfx.step(); }
    }
    if (a.seg >= a.path.length - 1) {
      a.unit.px = a.unit.x; a.unit.py = a.unit.y;
      const then = a.then; anim = null; then && then();
    }
  } else if (!SHOT && g.phase !== 'intro' && g.phase !== 'over' &&
             g.active && g.active.side === 'foe') {
    enemyTimer -= dt;
    if (enemyTimer <= 0) { enemyTimer = 999; runEnemy(); }
  }

  draw(ctx, g, ui, SHOT ? 2.4 : time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
