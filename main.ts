// KESTREL REACH — Survey of the Ember Belt, for the make.fun bounty
// best-space-exploration-game-20261204-1200.
//
// The entrypoint (Node 22, standard library only): it copies this repository's game/ and
// screenshots/ beside it to /output and writes /output/dossier.json, the summary the judge
// reads, with the vendored make.fun library. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; game/ over 993
// files or 48 MiB, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(reportRefusals(out, caps, err));
  process.exitCode = 1;
}

/**
 * Every reason buildDossier would refuse `dir` under `caps`, one line each. buildDossier
 * stops at its first refusal; this walks the same trees and lists them all, so a local
 * run shows the whole problem before the grader ever sees it.
 */
function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const problems: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  const game = listTree(gameDir);
  if (!game.ok) {
    problems.push('dossier: game/ is missing or not a directory (it holds the static files, index.html at its root)');
  } else {
    if (game.entries > caps.game_max_files) {
      problems.push(`dossier cap: game/ has ${fmt(game.entries)} files and directories (max ${fmt(caps.game_max_files)})`);
    }
    if (game.bytes > caps.game_max_bytes) {
      problems.push(`dossier cap: game/'s files come to ${fmt(game.bytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
    }
    for (const longPath of game.longPaths.slice(0, 5)) {
      problems.push(`dossier cap: game/${longPath} is over ${fmt(caps.game_path_max_bytes)} bytes as a path`);
    }
    if (game.longPaths.length > 5) problems.push(`dossier cap: ... and ${fmt(game.longPaths.length - 5)} more long paths under game/`);
    for (const link of game.links.slice(0, 5)) {
      problems.push(`dossier: game/${link} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
    const index = game.files.find((f) => f.path === 'index.html');
    if (!index) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shots: string[] = [];
  try {
    const st = lstatSync(shotsDir);
    if (!st.isDirectory()) throw new Error('not a directory');
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds the screenshots, the first by name the cover)');
  }
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
    const head = readFileSync(path).subarray(0, 8);
    if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }

  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

interface TreeFile { path: string; bytes: number }
interface TreeResult {
  ok: boolean;
  entries: number;
  bytes: number;
  files: TreeFile[];
  longPaths: string[];
  links: string[];
}

/** Walk a directory tree the way buildDossier does: count every entry, sum file bytes. */
function listTree(root: string): TreeResult {
  const result: TreeResult = { ok: false, entries: 0, bytes: 0, files: [], longPaths: [], links: [] };
  let rootStat;
  try {
    rootStat = lstatSync(root);
  } catch {
    return result;
  }
  if (!rootStat.isDirectory()) return result;
  result.ok = true;
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      result.entries += 1;
      if (Buffer.byteLength(path) > 1000) result.longPaths.push(path);
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        result.files.push({ path, bytes: st.size });
        result.bytes += st.size;
      } else result.links.push(path);
    }
  }
  return result;
}
