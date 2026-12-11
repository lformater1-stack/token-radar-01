// Token launch radar entry point (Node 22, standard library only).
// Reads the sealed snapshot, builds the ranked board with lib/model.ts,
// writes board.json, a compact data.js for the dashboard, copies the
// dashboard and screenshots into the output, and finally writes
// dossier.json with buildDossier from vendor/makefun-board.ts so the
// gate can rebuild and compare it byte for byte.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf('--' + name);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith('--' + name + '='));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write('radar: no snapshot at ' + inputFile + '\n');
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const rows = buildBoard(snapshot, 180);

const watch = new Set(snapshot.watchlist);
const missing = snapshot.watchlist.filter((s) => !rows.some((r) => r.slug === s));
if (missing.length > 0) {
  process.stderr.write('radar: watchlist not covered: ' + missing.join(', ') + '\n');
  process.exit(1);
}
if (rows.length < 100) {
  process.stderr.write('radar: only ' + rows.length + ' rows\n');
  process.exit(1);
}
void watch;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), JSON.stringify({ rows }) + '\n');

// Compact data for the static dashboard: same rows, farm steps included.
const compact = rows.map((r) => [
  r.rank, r.slug, r.name, r.category, r.chains, r.tvl_usd, r.change_7d,
  r.listed_at, r.age_days, r.implied_value_usd, r.multiple, r.watchlist ? 1 : 0, r.farm_steps,
]);
const meta = { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, total: snapshot.protocols.length, watchlist: snapshot.watchlist.length };
writeFileSync(join(out, 'data.js'), 'window.RADAR_META=' + JSON.stringify(meta) + ';\nwindow.RADAR_ROWS=' + JSON.stringify(compact) + ';\n');

function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(to, name));
    names.push(name);
  }
  return names;
}

copyDir(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyDir(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write('radar: need at least 3 screenshots, found ' + shots.length + '\n');
  process.exit(1);
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } }));
process.stdout.write('radar: ' + rows.length + ' rows, watchlist ' + snapshot.watchlist.length + '/' + snapshot.watchlist.length + ' covered, wrote board.json, data.js, dashboard, screenshots (' + shots.length + '), dossier.json\n');
