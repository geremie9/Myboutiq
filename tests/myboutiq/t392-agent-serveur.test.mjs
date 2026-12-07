// t392 — la fonction serveur `agent` de MyVendeur (04/12/2026), contre une
// fausse base en mémoire et un faux Claude (comme t294 pour `voix`).
// Le patron : « gratuit mais susceptible de changer » — on vérifie que le
// passage au payant ne tient qu'à UNE ligne de réglages, que l'essai ne
// propose rien à la caisse, que le serveur n'écrit jamais dans la boutique.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RACINE, ICI } from './lib.mjs';
const D = path.join(RACINE, 'supabase/functions/agent');
const F = fs.mkdtempSync(path.join(os.tmpdir(), 'myboutiq-agent-'));
for (const f of ['cerveau.js', 'offres.js', 'recharge.js', 'whatsapp.js', 'patron.js', 'transcrire.js', 'demo.js', 'voix.js', 'campay.js', 'inscription.js']) fs.copyFileSync(path.join(D, f), path.join(F, f));
for (const f of ['faux-supa.mjs', 'scenario.mjs']) fs.copyFileSync(path.join(ICI, 'agent', 'serveur', f), path.join(F, f));
fs.copyFileSync(path.join(ICI, 'voix', 'faux-anthropic.mjs'), path.join(F, 'faux-anthropic.mjs'));
const src = fs.readFileSync(path.join(D, 'index.ts'), 'utf8');
const imp = "import { createClient } from 'jsr:@supabase/supabase-js@2';", impA = "import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0';";
if (!src.includes(imp) || !src.includes(impA)) { console.log('❌ imports introuvables dans agent/index.ts'); process.exit(1); }
fs.writeFileSync(path.join(F, 'index.ts'), src.replace(imp, "import { createClient } from './faux-supa.mjs';").replace(impA, "import Anthropic from './faux-anthropic.mjs';"));
const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scenario.mjs'], { encoding: 'utf8', cwd: F });
process.stdout.write((r.stdout || '') + (r.stderr || ''));
fs.rmSync(F, { recursive: true, force: true });
process.exit(r.status);
