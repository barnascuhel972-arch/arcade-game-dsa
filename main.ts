// LUMENFALL — the entry program for make.fun's "Make the best arcade game" bounty.
//
// The game is a static site under game/ (index.html plus its ES modules, no dependencies and no
// network). This program copies game/ and screenshots/ beside it into /output (or the directory
// named by MAKEFUN_OUTPUT_DIR) and writes /output/dossier.json with the kit's buildDossier, which
// is what the judge reads. Node 22, standard library only.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(String(error.message));
  process.exitCode = 1;
}

console.log(`LUMENFALL: wrote ${out}/game, ${out}/screenshots and ${out}/dossier.json`);
