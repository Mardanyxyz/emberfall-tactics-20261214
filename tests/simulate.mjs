// Headless balance simulation: both sides driven by the utility AI for many seeds.
// Run: node tests/simulate.mjs  — asserts battles terminate and heroes can win.
import { newGame, planEnemyTurn, moveUnit, strike, advance, targetsFrom, alive } from '../game/src/engine.js';

let heroWins = 0, foeWins = 0, totalRounds = 0;
for (let seed = 0; seed < 40; seed++) {
  for (const mission of [0, 1]) {
    const g = newGame(mission);
    g.rngState = 1000 + seed * 7919 + mission;
    g.phase = 'move';
    let guard = 0;
    while (g.phase !== 'over' && guard++ < 600) {
      const u = g.active;
      if (!u || !u.alive) { advance(g); continue; }
      // The cleric mends the most wounded ally in reach instead of the AI plan.
      const plan = planEnemyTurn(g, u);
      moveUnit(g, u, plan.x, plan.y);
      const targets = targetsFrom(g, u, u.x, u.y);
      const t = plan.target && targets.includes(plan.target) ? plan.target : targets[0];
      if (t) strike(g, u, t);
      advance(g);
    }
    if (g.phase !== 'over') throw new Error(`battle did not terminate (seed ${seed}, mission ${mission})`);
    if (alive(g, 'hero').length) heroWins++; else foeWins++;
    totalRounds += g.round;
  }
}
console.log(`80 simulated battles: heroes won ${heroWins}, foes won ${foeWins}, avg rounds ${(totalRounds / 80).toFixed(1)}`);
if (heroWins === 0) throw new Error('heroes never win — balance is broken');
console.log('OK');
