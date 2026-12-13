// Emberfall Tactics — hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ (open game/index.html in desktop
// Chrome; it plays offline with keyboard and mouse). This program's only job is
// delivery: copy game/ and screenshots/ beside this file into the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere) and write
// dossier.json there using the vendored make.fun library, so the judge reads
// exactly the files that were entered. Running it twice writes identical bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the sealed gate: at most 4 screenshots of 256 KiB, game/ within
// 993 entries / 48 MiB, no path under game/ longer than 1,000 bytes.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) throw new Error(`${name}/ is missing beside main.ts`);
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

try {
  const dossier = buildDossier(outputDir, gateCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`Emberfall Tactics handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${outputDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    console.error('Fix the named file, then run: MAKEFUN_OUTPUT_DIR=out node main.ts');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
