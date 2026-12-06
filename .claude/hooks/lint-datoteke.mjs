// PostToolUse hook: po urejanju .js/.jsx datoteke v backend/ ali frontend/ zažene
// `eslint --fix` samo za to datoteko. Preostale napake vrne agentu (izhodna koda 2).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const vhod = JSON.parse(readFileSync(0, 'utf8') || '{}');
const datoteka = vhod.tool_input?.file_path;
const projekt = process.env.CLAUDE_PROJECT_DIR || vhod.cwd || process.cwd();

if (!datoteka || !/\.(js|jsx|mjs|cjs)$/.test(datoteka)) process.exit(0);

const relativna = path.relative(projekt, path.resolve(projekt, datoteka));
const del = relativna.split(path.sep)[0];
if (!['backend', 'frontend'].includes(del)) process.exit(0);

const mapa = path.join(projekt, del);
const eslint = path.join(mapa, 'node_modules', 'eslint', 'bin', 'eslint.js');
if (!existsSync(eslint)) {
  console.error(`[lint-hook] ESLint ni nameščen v ${del}/ (zaženi npm install), preskakujem.`);
  process.exit(0);
}

const datotekaVMapi = path.relative(mapa, path.resolve(projekt, relativna));
const rezultat = spawnSync(process.execPath, [eslint, '--fix', datotekaVMapi], { cwd: mapa, encoding: 'utf8' });

if (rezultat.status !== 0) {
  console.error(`[lint-hook] ESLint je v ${relativna} našel napake, ki jih je treba popraviti:\n${rezultat.stdout}${rezultat.stderr}`);
  process.exit(2);
}
process.exit(0);
