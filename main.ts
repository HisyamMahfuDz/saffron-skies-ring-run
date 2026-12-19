// Saffron Skies — Ring Run over Port Lumen (make.fun best-flight-game entry).
// Node 22, standard library only. The playable game is the static game/
// folder beside this file (offline, no network, no build step); this program
// hands the entry in: it copies game/ and screenshots/ to the output
// directory (MAKEFUN_OUTPUT_DIR, default /output) and writes dossier.json
// there with the vendored make.fun library, under the scorer's caps.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Saffron Skies: game/ + screenshots/ copied, dossier.json written to ' + out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('Saffron Skies: dossier refused: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
