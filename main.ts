// Lantern Deep — The Sunken Maze: hand-in program (Node 22, stdlib only).
//
// The game itself is the static site under game/ (open game/index.html in
// a desktop browser, or serve it with `node serve.ts`): five procedurally
// carved sunken floors, lantern fog-of-war, a charting side map, a brass
// key locking each sun-gate, oil, coins, wraiths, timer and step counter.
//
// This program only hands the entry in: it copies game/ and screenshots/
// beside itself into the output directory (/output in the grader,
// MAKEFUN_OUTPUT_DIR elsewhere) and writes dossier.json there with the
// kit library's buildDossier, byte for byte as the gate rebuilds it.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps: dossier text, screenshot count/size, and the size of
// game/ itself. Passing them here means a local run refuses exactly
// what the grader would refuse, with the library's own message.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing beside this file');
  process.exit(1);
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('Lantern Deep dossier written:', dossier.length, 'bytes');
} catch (err) {
  if (err instanceof DossierError) {
    console.error('main.ts: no dossier.json written:', err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
