// Emberfall Tactics — all drawing: painted terrain, hand-drawn unit sprites, HUD,
// turn-order ribbon, forecast panel and banners. Canvas 2D only, no assets.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, CLASSES, TERRAIN } from './data.js';
import { key, terrainAt, unitAt, forecast, alive } from './engine.js';

export const W = 1280, H = 480;
const PANEL_X = BOARD_X + COLS * TILE + 12;   // 676
const INK = '#f3e5c8', DIM = '#c9b18a', GOLD = '#e8b34b', RED = '#e0574a', GREEN = '#8fe388';

// Deterministic per-tile jitter so the meadow doesn't look stamped.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 974634211) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function draw(ctx, g, ui, time) {
  ctx.fillStyle = '#1d130b'; ctx.fillRect(0, 0, W, H);
  drawHeader(ctx, g);
  drawBoard(ctx, g, ui, time);
  drawPanel(ctx, g, ui);
  if (g.banner && g.banner.t < 1.6) drawBanner(ctx, g);
  if (g.phase === 'intro') drawIntro(ctx, g);
  if (g.phase === 'over') drawEnd(ctx, g);
}

function drawHeader(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, 56);
  grad.addColorStop(0, '#3a2413'); grad.addColorStop(1, '#241609');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = GOLD; ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('⚔ EMBERFALL TACTICS', 16, 36);
  ctx.font = '15px Georgia, serif'; ctx.fillStyle = INK;
  ctx.fillText(g.mission.title, 330, 36);
  ctx.textAlign = 'right';
  ctx.fillText(`Round ${g.round}   ·   Heroes ${alive(g, 'hero').length}   ·   Foes ${alive(g, 'foe').length}`, W - 16, 36);
  ctx.fillStyle = '#6b4a26'; ctx.fillRect(0, 54, W, 2);
}

function tileXY(x, y) { return [BOARD_X + x * TILE, BOARD_Y + y * TILE]; }

function drawBoard(ctx, g, ui, time) {
  // Board frame
  ctx.fillStyle = '#120b06';
  ctx.fillRect(BOARD_X - 4, BOARD_Y - 4, COLS * TILE + 8, ROWS * TILE + 8);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(ctx, g, x, y, time);

  const active = g.active;
  // Movement range (blue) + attack reach preview from reachable edge (red tint)
  if (active && active.side === 'hero' && g.phase === 'move' && !ui.moved) {
    for (const [k, v] of g.reachable) {
      if (!v.stop) continue;
      const [x, y] = k.split(',').map(Number);
      const [px, py] = tileXY(x, y);
      ctx.fillStyle = 'rgba(84,150,255,0.34)'; ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,200,255,0.8)'; ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
    }
  }
  // Threatened foes / mendable allies pulse
  if (active && active.side === 'hero' && (g.phase === 'act' || ui.moved)) {
    for (const t of g.targets) {
      const [px, py] = tileXY(t.x, t.y);
      const pulse = 0.45 + 0.3 * Math.sin(time * 6);
      ctx.fillStyle = t.side === 'foe' ? `rgba(224,60,40,${pulse})` : `rgba(90,220,120,${pulse})`;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4); ctx.lineWidth = 1;
    }
  }
  // Hover path preview
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath();
    ui.path.forEach((p, i) => {
      const [px, py] = tileXY(p.x, p.y);
      i === 0 ? ctx.moveTo(px + TILE / 2, py + TILE / 2) : ctx.lineTo(px + TILE / 2, py + TILE / 2);
    });
    ctx.stroke(); ctx.lineWidth = 1;
    const end = ui.path[ui.path.length - 1];
    const [ex, ey] = tileXY(end.x, end.y);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(ex + TILE / 2, ey + TILE / 2, 6, 0, 7); ctx.fill();
  }
  // Cursor
  const [cx, cy] = tileXY(g.cursor.x, g.cursor.y);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  const c = 11;
  for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox + dx * c, cy + oy); ctx.lineTo(cx + ox, cy + oy); ctx.lineTo(cx + ox, cy + oy + dy * c);
    ctx.stroke();
  }
  ctx.lineWidth = 1;

  // Units sorted by row for overlap sanity
  const units = g.units.filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of units) drawUnit(ctx, g, u, time, u === active);

  // Floating combat text
  ctx.textAlign = 'center'; ctx.font = 'bold 19px Georgia, serif';
  for (const f of g.fx) {
    const [px, py] = tileXY(f.x, f.y);
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    ctx.fillStyle = '#000'; ctx.fillText(f.text, px + TILE / 2 + 1, py + 8 - f.t * 34 + 1);
    ctx.fillStyle = f.color; ctx.fillText(f.text, px + TILE / 2, py + 8 - f.t * 34);
  }
  ctx.globalAlpha = 1;
}

function drawTerrain(ctx, g, x, y, time) {
  const glyph = g.map[y][x];
  const [px, py] = tileXY(x, y);
  const checker = (x + y) % 2 === 0;
  // Base meadow with warm variation
  const base = glyph === 'w' || glyph === 'b' ? null
    : checker ? '#5d7a35' : '#55702f';
  if (base) { ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE); }
  // Grass tufts
  if (glyph === '.' || glyph === 'f' || glyph === 'h') {
    ctx.strokeStyle = 'rgba(30,50,18,0.55)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const gx = px + 5 + hash(x, y, i) * 40, gy = py + 8 + hash(x, y, i + 9) * 38;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
    }
  }
  if (glyph === 'r') {
    ctx.fillStyle = checker ? '#a98a5b' : '#a07f52'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(90,66,38,0.5)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + hash(x, y, i) * 42, py + hash(x, y, i + 4) * 42, 6, 4);
  }
  if (glyph === 'f') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 12 + hash(x, y, i) * 26, ty = py + 30 + hash(x, y, i + 3) * 12;
      drawPine(ctx, tx, ty, 15 + hash(x, y, i + 6) * 7);
    }
  }
  if (glyph === 'h') {
    ctx.fillStyle = '#8a7a52';
    ctx.beginPath(); ctx.moveTo(px + 4, py + 42); ctx.lineTo(px + 25, py + 10); ctx.lineTo(px + 46, py + 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cbbd8f';
    ctx.beginPath(); ctx.moveTo(px + 18, py + 21); ctx.lineTo(px + 25, py + 10); ctx.lineTo(px + 32, py + 21); ctx.lineTo(px + 25, py + 25); ctx.closePath(); ctx.fill();
  }
  if (glyph === 'w' || glyph === 'b') {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, '#2e6d9e'); grad.addColorStop(1, '#1d4e75');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,0.65)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = py + 10 + i * 15 + Math.sin(time * 2 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 4 + hash(x, y, i) * 12, wy);
      ctx.quadraticCurveTo(px + 18, wy - 4, px + 30 + hash(x, y, i + 2) * 14, wy);
      ctx.stroke();
    }
    if (glyph === 'b') {
      ctx.fillStyle = '#9a8d78'; ctx.fillRect(px, py + 8, TILE, TILE - 16);
      ctx.fillStyle = '#7d7160';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + i * 13 + 2, py + 10, 2, TILE - 20);
      ctx.fillStyle = '#6e5a3e'; ctx.fillRect(px, py + 6, TILE, 4); ctx.fillRect(px, py + TILE - 10, TILE, 4);
    }
  }
  if (glyph === 'F') {
    ctx.fillStyle = '#6e6257'; ctx.fillRect(px + 5, py + 12, TILE - 10, TILE - 14);
    ctx.fillStyle = '#857768';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + i * 10, py + 5, 7, 9);
    ctx.fillStyle = '#3a2c1c'; ctx.fillRect(px + 20, py + 28, 10, 14);
    ctx.fillStyle = '#e0574a';
    ctx.beginPath(); ctx.moveTo(px + 25, py + 2); ctx.lineTo(px + 38, py + 7); ctx.lineTo(px + 25, py + 12); ctx.fill();
    ctx.strokeStyle = '#3a2c1c'; ctx.beginPath(); ctx.moveTo(px + 25, py + 2); ctx.lineTo(px + 25, py + 16); ctx.stroke();
  }
  if (glyph === 'v') {
    ctx.fillStyle = '#cbb590'; ctx.fillRect(px + 11, py + 24, 28, 18);
    ctx.fillStyle = '#9c4a2f';
    ctx.beginPath(); ctx.moveTo(px + 7, py + 25); ctx.lineTo(px + 25, py + 10); ctx.lineTo(px + 43, py + 25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3d22'; ctx.fillRect(px + 21, py + 31, 8, 11);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(px + 14, py + 29, 5, 5); ctx.fillRect(px + 32, py + 29, 5, 5);
  }
  if (glyph === 'm') {
    ctx.fillStyle = '#5c554c'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#776e62';
    ctx.beginPath(); ctx.moveTo(px + 2, py + 46); ctx.lineTo(px + 17, py + 8); ctx.lineTo(px + 30, py + 46); ctx.fill();
    ctx.fillStyle = '#8d8478';
    ctx.beginPath(); ctx.moveTo(px + 20, py + 46); ctx.lineTo(px + 36, py + 14); ctx.lineTo(px + 48, py + 46); ctx.fill();
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.moveTo(px + 13, py + 17); ctx.lineTo(px + 17, py + 8); ctx.lineTo(px + 21, py + 17); ctx.lineTo(px + 17, py + 20); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,14,8,0.35)'; ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawPine(ctx, x, y, s) {
  ctx.fillStyle = '#4a3220'; ctx.fillRect(x - 1.5, y - 4, 3, 6);
  for (let i = 0; i < 3; i++) {
    const w = s * (1 - i * 0.24), ty = y - 4 - i * s * 0.42;
    ctx.fillStyle = ['#2c5226', '#33602b', '#3c6e32'][i];
    ctx.beginPath(); ctx.moveTo(x - w / 2, ty); ctx.lineTo(x, ty - s * 0.62); ctx.lineTo(x + w / 2, ty); ctx.fill();
  }
}

// ---- Unit sprites: little painted figures, distinct silhouette per class ----
const PALETTE = {
  knight:  { cloth: '#3e6fb0', trim: '#d9e6f5', skin: '#e8b98d' },
  archer:  { cloth: '#4d7c3a', trim: '#c9a86a', skin: '#d99e6b' },
  mage:    { cloth: '#8e3b8f', trim: '#ffb347', skin: '#f0c8a0' },
  cleric:  { cloth: '#e8e0cc', trim: '#e8b34b', skin: '#c98a5e' },
  rogue:   { cloth: '#3c3c46', trim: '#9ad1ff', skin: '#e8b98d' },
  brute:   { cloth: '#7a3b26', trim: '#d98a4b', skin: '#8fae5a' },
  stinger: { cloth: '#5a4a2a', trim: '#b6e34d', skin: '#a8bf6a' },
  hexer:   { cloth: '#2e2a4a', trim: '#b48cff', skin: '#9db38a' },
  warg:    { cloth: '#5a4632', trim: '#e0574a', skin: '#6e5840' },
  warlord: { cloth: '#6e1f1f', trim: '#e8b34b', skin: '#8fae5a' },
};

function drawUnit(ctx, g, u, time, isActive) {
  const bob = Math.sin(time * 3 + u.bobSeed) * 1.6;
  const cx = BOARD_X + u.px * TILE + TILE / 2;
  const cy = BOARD_Y + u.py * TILE + TILE / 2 + bob;
  const p = PALETTE[u.cls];
  const foe = u.side === 'foe';
  // Side ring + active halo
  ctx.beginPath(); ctx.ellipse(cx, cy + 19, 17, 6, 0, 0, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  ctx.strokeStyle = foe ? RED : '#57b6ff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(cx, cy + 19, 17, 6, 0, 0, 7); ctx.stroke();
  if (isActive && g.phase !== 'over') {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(cx, cy + 19, 21 + Math.sin(time * 5) * 2, 8, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - 38 + Math.sin(time * 5) * 2);
    ctx.lineTo(cx + 6, cy - 38 + Math.sin(time * 5) * 2); ctx.lineTo(cx, cy - 29 + Math.sin(time * 5) * 2); ctx.fill();
  }
  ctx.lineWidth = 1;
  if (u.flash > 0) { ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 40); }

  const big = u.cls === 'brute' || u.cls === 'warlord' ? 1.22 : 1;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(big, big);
  if (u.cls === 'warg') drawWarg(ctx, p);
  else drawFigure(ctx, u, p, foe);
  ctx.restore();
  ctx.globalAlpha = 1;

  // HP bar + status pips
  const bw = 38, bx = cx - bw / 2, by = cy + 25;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
  const frac = u.hp / u.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#6fce5a' : frac > 0.25 ? '#e8b34b' : RED;
  ctx.fillRect(bx, by, bw * frac, 5);
  ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.fillText(u.hp, cx, by + 5);
  if (u.poison > 0) { ctx.fillStyle = '#b6e34d'; ctx.beginPath(); ctx.arc(bx + bw + 6, by + 2, 4, 0, 7); ctx.fill(); }
  if (u.hexed > 0) { ctx.fillStyle = '#b48cff'; ctx.font = 'bold 11px Georgia'; ctx.fillText('✦', bx - 7, by + 6); }
}

function drawFigure(ctx, u, p, foe) {
  // Cloak / body
  ctx.fillStyle = p.cloth;
  ctx.beginPath();
  ctx.moveTo(-11, 18); ctx.quadraticCurveTo(-13, -4, -6, -12);
  ctx.lineTo(6, -12); ctx.quadraticCurveTo(13, -4, 11, 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = p.trim; ctx.fillRect(-11, 13, 22, 3.4);
  // Head
  ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(0, -17, 7.4, 0, 7); ctx.fill();
  // Eyes
  ctx.fillStyle = foe ? '#ffdf6b' : '#26201a';
  ctx.fillRect(-3.6, -18, 2.2, 2.2); ctx.fillRect(1.6, -18, 2.2, 2.2);
  const dir = foe ? -1 : 1;
  switch (u.cls) {
    case 'knight': case 'warlord': {
      ctx.fillStyle = u.cls === 'knight' ? '#b9c7d6' : '#4a4a52';
      ctx.beginPath(); ctx.arc(0, -19, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -19, 16, 3);
      ctx.fillStyle = u.cls === 'knight' ? '#3e6fb0' : RED;
      ctx.beginPath(); ctx.moveTo(0, -27); ctx.quadraticCurveTo(9 * dir, -30, 12 * dir, -22);
      ctx.quadraticCurveTo(5 * dir, -24, 0, -23); ctx.fill();
      // Shield + sword
      ctx.fillStyle = u.cls === 'knight' ? '#7fa6cc' : '#5a3a2a';
      ctx.beginPath(); ctx.moveTo(-16, -8); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8);
      ctx.quadraticCurveTo(-11, 15, -16, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = p.trim; ctx.stroke();
      ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(19, -14); ctx.stroke(); ctx.lineWidth = 1;
      break;
    }
    case 'archer': {
      ctx.fillStyle = '#3a5c2a';
      ctx.beginPath(); ctx.moveTo(-8, -19); ctx.quadraticCurveTo(0, -31, 8, -19); ctx.lineTo(5, -15); ctx.lineTo(-5, -15); ctx.fill();
      ctx.strokeStyle = '#8a5f36'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(13, -4, 13, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(17, -16); ctx.lineTo(17, 8); ctx.stroke();
      ctx.strokeStyle = '#d9c9a0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(19, -4); ctx.stroke(); ctx.lineWidth = 1;
      break;
    }
    case 'mage': case 'hexer': {
      ctx.fillStyle = p.cloth;
      ctx.beginPath(); ctx.moveTo(-11, -20); ctx.lineTo(3, -38); ctx.lineTo(11, -20); ctx.closePath(); ctx.fill();
      ctx.fillRect(-12, -21, 24, 3.4);
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(15, -18); ctx.stroke(); ctx.lineWidth = 1;
      const orb = ctx.createRadialGradient(15, -21, 1, 15, -21, 8);
      orb.addColorStop(0, '#fff3c8'); orb.addColorStop(0.5, p.trim); orb.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(15, -21, 8, 0, 7); ctx.fill();
      break;
    }
    case 'cleric': {
      ctx.fillStyle = '#f4ecd8';
      ctx.beginPath(); ctx.arc(0, -20, 8.4, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8.4, -20, 3, 12); ctx.fillRect(5.4, -20, 3, 12);
      ctx.strokeStyle = '#8a5f36'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(12, -14); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = GOLD; ctx.fillRect(8, -22, 8, 3); ctx.fillRect(10.5, -26, 3, 11);
      break;
    }
    case 'rogue': case 'stinger': {
      ctx.fillStyle = p.cloth;
      ctx.beginPath(); ctx.moveTo(-8, -18); ctx.quadraticCurveTo(0, -30, 8, -18); ctx.lineTo(6, -13); ctx.lineTo(-6, -13); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-6, -14, 12, 4);
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(18, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(-17, -2); ctx.stroke(); ctx.lineWidth = 1;
      if (u.cls === 'stinger') { ctx.fillStyle = '#b6e34d'; ctx.beginPath(); ctx.arc(18, -6, 2.6, 0, 7); ctx.fill(); }
      break;
    }
    case 'brute': {
      ctx.fillStyle = p.skin;
      ctx.beginPath(); ctx.arc(-13, -8, 6, 0, 7); ctx.arc(13, -8, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(-5, -6); ctx.moveTo(4, -11); ctx.lineTo(5, -6); ctx.stroke();
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(20, -12); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = '#8d8478'; ctx.fillRect(14, -20, 12, 10);
      break;
    }
  }
}

function drawWarg(ctx, p) {
  ctx.fillStyle = p.cloth;
  ctx.beginPath(); ctx.ellipse(0, 4, 17, 10, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(-15, -4, 8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-20, -10); ctx.lineTo(-17, -18); ctx.lineTo(-13, -11); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-12, -11); ctx.lineTo(-8, -18); ctx.lineTo(-5, -10); ctx.fill();
  ctx.fillStyle = '#ffdf6b'; ctx.fillRect(-19, -6, 2.4, 2.4);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-22, 1); ctx.lineTo(-20, 5); ctx.lineTo(-18, 1); ctx.fill();
  ctx.strokeStyle = p.cloth; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.quadraticCurveTo(24, -6, 22, -14); ctx.stroke();
  ctx.lineWidth = 3.4;
  for (const lx of [-10, -4, 7, 13]) { ctx.beginPath(); ctx.moveTo(lx, 11); ctx.lineTo(lx, 19); ctx.stroke(); }
  ctx.lineWidth = 1;
  ctx.fillStyle = RED; ctx.fillRect(-11, -3, 5, 9);
}

// ---- Right-hand panel ------------------------------------------------------------
function drawPanel(ctx, g, ui) {
  const x = PANEL_X, w = W - x - 12;
  ctx.fillStyle = '#2a1a0e'; ctx.fillRect(x, BOARD_Y - 4, w, ROWS * TILE + 8);
  ctx.strokeStyle = '#6b4a26'; ctx.strokeRect(x + 0.5, BOARD_Y - 3.5, w - 1, ROWS * TILE + 7);
  drawTurnRibbon(ctx, g, x + 10, BOARD_Y + 6, w - 20);

  const focus = ui.focusUnit || g.active;
  let y = BOARD_Y + 78;
  if (focus) y = drawUnitCard(ctx, g, focus, x + 12, y, w - 24);
  if (ui.forecast) y = drawForecast(ctx, g, ui.forecast, x + 12, y + 6, w - 24);

  // Objective + terrain legend fill the panel and teach the rules at a glance.
  const oy = Math.max(y + 14, BOARD_Y + 196);
  ctx.font = 'bold 13px Georgia, serif'; ctx.fillStyle = GOLD; ctx.textAlign = 'left';
  ctx.fillText('OBJECTIVE', x + 12, oy);
  ctx.font = '13.5px Georgia, serif'; ctx.fillStyle = INK;
  ctx.fillText(clip(g.mission.objective, 66), x + 12, oy + 19);
  ctx.font = '12.5px Georgia, serif'; ctx.fillStyle = DIM;
  const legend = [
    '🌲 Pinewood +2 def · ⛰ Hill +2 atk · 🏰 Fort/village mends · 🌊 River blocks',
    'Blue tiles = move range · red = strike range · gold ring = acting now',
  ];
  legend.forEach((l, i) => ctx.fillText(l, x + 12, oy + 40 + i * 16));

  // Battle log
  const logY = BOARD_Y + ROWS * TILE - 82;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 10, logY, w - 20, 56);
  ctx.font = '12.5px Georgia, serif'; ctx.textAlign = 'left';
  g.log.slice(-4).forEach((line, i) => {
    ctx.fillStyle = i === Math.min(3, g.log.length - 1) ? INK : DIM;
    ctx.fillText(clip(line, 58), x + 16, logY + 16 + i * 13.5);
  });
  ctx.font = '12px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText('Click / arrows+Enter: move & strike · Tab: next · W: wait · R: restart', x + 12, BOARD_Y + ROWS * TILE - 12);
}

function clip(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

function drawTurnRibbon(ctx, g, x, y, w) {
  ctx.font = 'bold 13px Georgia, serif'; ctx.fillStyle = GOLD; ctx.textAlign = 'left';
  ctx.fillText('TURN ORDER — fastest first', x, y + 4);
  const order = g.queue.slice(g.turnIdx).filter(u => u.alive);
  const nextRound = g.queue.slice(0, g.turnIdx).filter(u => u.alive);
  const show = [...order, ...nextRound].slice(0, 9);
  show.forEach((u, i) => {
    const bx = x + i * 62, by = y + 12;
    ctx.fillStyle = i === 0 ? '#5a3d16' : 'rgba(0,0,0,0.4)';
    ctx.fillRect(bx, by, 56, 44);
    ctx.strokeStyle = i === 0 ? GOLD : u.side === 'foe' ? '#8a4038' : '#38648a';
    ctx.strokeRect(bx + 0.5, by + 0.5, 55, 43);
    const p = PALETTE[u.cls];
    ctx.fillStyle = p.cloth; ctx.beginPath(); ctx.arc(bx + 28, by + 17, 10, 0, 7); ctx.fill();
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(bx + 28, by + 14, 5.6, 0, 7); ctx.fill();
    ctx.font = '10px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = INK;
    ctx.fillText(clip(u.name.split(' ').pop(), 9), bx + 28, by + 36);
    ctx.fillStyle = u.side === 'foe' ? RED : '#57b6ff';
    ctx.fillRect(bx + 4, by + 39, 48 * (u.hp / u.maxHp), 3);
    if (i < show.length - 1) { ctx.fillStyle = DIM; ctx.font = '13px Georgia'; ctx.fillText('›', bx + 59, by + 26); }
  });
  ctx.textAlign = 'left';
}

function drawUnitCard(ctx, g, u, x, y, w) {
  const c = CLASSES[u.cls];
  ctx.fillStyle = u.side === 'foe' ? 'rgba(110,31,31,0.45)' : 'rgba(38,70,110,0.45)';
  ctx.fillRect(x, y, w, 86);
  ctx.strokeStyle = u.side === 'foe' ? '#8a4038' : '#38648a'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 85);
  ctx.textAlign = 'left';
  ctx.font = 'bold 19px Georgia, serif'; ctx.fillStyle = INK;
  ctx.fillText(`${u.name}`, x + 12, y + 24);
  ctx.font = '13px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText(`${c.label} · ${u.side === 'hero' ? 'Hero' : 'Foe'} · on ${terrainAt(g, u.x, u.y).name}`, x + 12, y + 42);
  ctx.font = '14px Georgia, serif'; ctx.fillStyle = INK;
  const rng = u.range[0] === u.range[1] ? u.range[0] : `${u.range[0]}–${u.range[1]}`;
  ctx.fillText(`HP ${u.hp}/${u.maxHp}   ATK ${u.atk}   DEF ${u.def}   MOVE ${u.move}   RANGE ${rng}   SPD ${u.speed}   CRIT ${u.crit}%`, x + 12, y + 62);
  ctx.font = 'italic 12.5px Georgia, serif'; ctx.fillStyle = GOLD;
  ctx.fillText(c.blurb, x + 12, y + 79);
  return y + 86;
}

function drawForecast(ctx, g, fc, x, y, w) {
  const { att, def } = fc;
  const f = forecast(g, att, def);
  ctx.fillStyle = 'rgba(90,30,20,0.55)'; ctx.fillRect(x, y, w, 58);
  ctx.strokeStyle = GOLD; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 57);
  ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = 'bold 15px Georgia, serif';
  if (att.special === 'mend') {
    ctx.fillText(`✚ Mend ${def.name}: heal ${Math.min(12, def.maxHp - def.hp)} HP — click to confirm`, x + 12, y + 24);
  } else {
    ctx.fillText(`⚔ ${att.name} → ${def.name}: ${f.dmg} dmg · ${f.crit}% crit${f.lethal ? ' · LETHAL' : ''}` +
      (f.counter ? ` · counter ${f.counter}` : ' · no counter'), x + 12, y + 24);
  }
  ctx.font = '12.5px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText(att.special === 'mend'
    ? 'Click the highlighted ally to mend them, or press W to wait instead.'
    : 'Click the highlighted foe to strike, or press W to wait instead.', x + 12, y + 44);
  return y + 58;
}

function drawBanner(ctx, g) {
  const t = g.banner.t;
  const alpha = t < 0.2 ? t / 0.2 : t > 1.25 ? Math.max(0, (1.6 - t) / 0.35) : 1;
  ctx.globalAlpha = alpha * 0.92;
  const bw = 420, bx = BOARD_X + COLS * TILE / 2 - bw / 2, by = BOARD_Y + 16;
  ctx.fillStyle = '#1d130b'; ctx.fillRect(bx, by, bw, 64);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, 64); ctx.lineWidth = 1;
  ctx.textAlign = 'center'; ctx.fillStyle = GOLD; ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText(g.banner.text, bx + bw / 2, by + 30);
  ctx.font = '13px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText(g.banner.sub, bx + bw / 2, by + 51);
  ctx.globalAlpha = 1;
}

function overlay(ctx, title, lines, foot) {
  ctx.fillStyle = 'rgba(12,8,5,0.72)'; ctx.fillRect(0, 56, W, H - 56);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD; ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, W / 2, 168);
  ctx.font = '17px Georgia, serif'; ctx.fillStyle = INK;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 208 + i * 26));
  ctx.font = 'bold 16px Georgia, serif'; ctx.fillStyle = '#ffe9a8';
  ctx.fillText(foot, W / 2, 208 + lines.length * 26 + 34);
}

function drawIntro(ctx, g) {
  overlay(ctx, 'EMBERFALL TACTICS', [
    g.mission.title,
    g.mission.objective,
    'Units act in initiative order — fastest first, heroes and foes interleaved.',
    'Blue tiles: where the active hero can move. Red tiles: who they can strike.',
    'Forests and forts soak damage, hills sharpen attacks, rivers block the way.',
  ], 'Click or press Enter to begin');
}

function drawEnd(ctx, g) {
  if (g.result === 'defeat') {
    overlay(ctx, 'THE EMBER DIES', [
      'Your company has fallen and the ford is lost.',
      `You survived ${g.round} rounds and felled ${g.kills} foes.`,
    ], 'Press Enter to try the mission again');
  } else if (g.result === 'mission-won') {
    overlay(ctx, 'MISSION WON!', [
      `The raiders break and flee in round ${g.round}.`,
      'Your heroes rest at camp and mend 40% of their wounds…',
      'But smoke rises over the fort: Vorgath himself awaits.',
    ], 'Press Enter for Mission II — Vorgath at the Fort');
  } else {
    overlay(ctx, '🏆 EMBERFALL IS FREE', [
      `Warlord Vorgath falls in round ${g.round}. The valley breathes again.`,
      `${alive(g, 'hero').length} of 5 heroes stand; ${g.kills} foes felled in the final battle.`,
      'Thank you for playing Emberfall Tactics.',
    ], 'Press Enter to play the campaign again');
  }
}
