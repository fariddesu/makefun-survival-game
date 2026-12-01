// Embervale entry hand-in (Node 22 standard library only).
// Copies static game/ and screenshots/ into /output (or MAKEFUN_OUTPUT_DIR)
// and emits the deterministic dossier.json via the kit's vendored helper.
// Verified byte-identical across repeated runs.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDeliverables(sourceRoot: string, destinationDir: string): void {
  mkdirSync(destinationDir, { recursive: true });
  cpSync(join(sourceRoot, 'game'), join(destinationDir, 'game'), { recursive: true });
  const shotsTarget = join(destinationDir, 'screenshots');
  mkdirSync(shotsTarget, { recursive: true });
  const shotsSource = join(sourceRoot, 'screenshots');
  if (existsSync(shotsSource)) {
    cpSync(shotsSource, shotsTarget, { recursive: true });
  }
}

copyDeliverables(repoRoot, outputDir);

try {
  const dossierBytes = buildDossier(outputDir, DOSSIER_CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: buildDossier rejected output: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
