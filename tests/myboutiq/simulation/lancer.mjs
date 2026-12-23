/* node lancer.mjs <sortie.jsonl> [--qui id,id] [--profils 0,1] [--ouvriers 4] [--captures dossier] */
import { chromium, serveur } from '../lib.mjs'; import { METIERS, PROFILS } from './metiers.mjs'; import { jouer } from './marchand.mjs'; import fs from 'node:fs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sortie = a[0], qui = opt('qui', ''), prof = opt('profils', '0,1,2,3').split(',').map(Number), N = +opt('ouvriers', 4), cap = opt('captures', '');
const fait = new Set(fs.existsSync(sortie) ? fs.readFileSync(sortie, 'utf8').trim().split('\n').filter(Boolean).map(l => { const r = JSON.parse(l); return r.m + r.prof; }) : []);
const file = []; for (const k of prof) for (const m of METIERS) if ((!qui || qui.split(',').includes(m.id)) && !fait.has(m.id + k)) file.push([m, PROFILS[k]]);
const { s, port } = await serveur(); let n = 0; const tot = file.length;
await Promise.all(Array.from({ length: Math.min(N, tot) }, async () => {
  let b = await chromium.launch(), k = 0;
  while (file.length) { const [m, pr] = file.shift(); let r;
    try { r = await Promise.race([jouer(b, port, m, pr, { captures: cap }), new Promise((_, ko) => setTimeout(() => ko(new Error('plus de 4 minutes')), 240000))]); } catch (e) { r = { m: m.id, prof: pr.k, mort: String(e.message).slice(0, 200) }; await b.close().catch(() => {}); b = await chromium.launch(); }
    fs.appendFileSync(sortie, JSON.stringify(r) + '\n'); n++; const ko = Object.entries(r.phases || {}).filter(x => !x[1].ok).map(x => x[0]);
    console.log(`${n}/${tot} ${m.id}·${pr.k} ${Math.round((r.duree || 0) / 1000)}s ${r.mort ? 'MORT ' + r.mort : ''} ${ko.length ? 'KO: ' + ko.map(k => k + ' (' + r.phases[k].pourquoi + ')').join(' ; ') : 'ok'} écarts:${(r.ecarts || []).length}`);
    if (++k % 8 === 0) { await b.close(); b = await chromium.launch(); } }
  await b.close();
})); s.close(); process.exit(0); // sinon la dernière minuterie de 4 minutes retient le programme
