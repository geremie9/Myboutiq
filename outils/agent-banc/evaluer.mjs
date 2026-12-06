// ═══════════════════════════════════════════════════════════════════
//  Banc de VRAIES questions contre le VRAI Claude (agent WhatsApp,
//  02/12/2026). Aucune version de l'assistant ne part sans passer ce banc.
//
//  ⚠️ PAYANT (petit : Haiku ≈ 0,10 $ / 0,50 $ le million de jetons, Sonnet
//  pour les marchandages) — demander l'accord du patron avant de lancer.
//  La clé ne s'écrit jamais dans le chat ni dans le dépôt.
//
//    cd outils/agent-banc && npm install
//    ANTHROPIC_API_KEY=… node evaluer.mjs            # tous les cas
//    ANTHROPIC_API_KEY=… node evaluer.mjs marchand   # les cas dont l'id contient « marchand »
//    ANTHROPIC_API_KEY=… node evaluer.mjs -- --fois 3   # chaque cas 3 fois (le modèle varie)
//
//  Utilise EXACTEMENT le cerveau de la fonction serveur
//  (supabase/functions/agent/cerveau.js), la boutique « Chic Akwa » du banc
//  et le noteur (noter.mjs). Écrit RAPPORT.md ici (pas publié : /outils est
//  dans .vercelignore).
// ═══════════════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { repondre, MODELE_FORT } from '../../supabase/functions/agent/cerveau.js';
import { boutiqueDe } from '../../tests/myboutiq/agent/faux-whatsapp.mjs';
import { QUESTIONS, noter } from './noter.mjs';

const ICI = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2).filter(a => a !== '--');
const iF = args.indexOf('--fois'); const FOIS = iF >= 0 ? Math.max(1, Number(args[iF + 1]) || 1) : 1;
const filtre = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--fois') || '';
if (!process.env.ANTHROPIC_API_KEY) { console.log('Pas de clé : ANTHROPIC_API_KEY=… node evaluer.mjs (accord du patron d\'abord : c\'est payant).'); process.exit(1); }
const client = new Anthropic({ maxRetries: 2 });
// Prix publics (novembre 2026), $ par million de jetons. Lecture du cache ≈ 0,1× l'entrée, écriture ≈ 1,25×.
const PRIX = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10] };
const DOLLAR_F = 600;   // ordre de grandeur, pour parler en francs

const cas = QUESTIONS.cas.filter(c => c.id.includes(filtre));
const lignes = [], debut = Date.now();
let reussis = 0, total = 0, dollars = 0, reponses = 0;
for (const c of cas) for (let f = 0; f < FOIS; f++) {
  const db = boutiqueDe(c.boutique);   // 07/12/2026 : épicerie, dépôt, pharmacie, restaurant, Nigeria, services…
  const conv = { messages: [] }, tel = c.tel || '690' + String(100000 + Math.floor(Math.random() * 899999));
  const run = { textes: [], outils: [], commandes: [], mains: [] };
  const fil = [];
  let cout = 0;
  for (const m of c.client) {
    const n0 = conv.messages.length;
    const r = await repondre({ client, db, conv, tel, texte: m, delai: 60000 });
    reponses++;
    // Clé refusée : inutile de noter 25 « pannes » ; on s'arrête.
    if (/^panne:(401|403)$/.test(r.arret)) { console.log('Clé refusée par Anthropic (' + r.arret + ').'); process.exit(2); }
    fil.push('👤 ' + m, '🤖 ' + (r.texte == null ? '(se tait)' : r.texte) + '  _[' + (r.modele || '-') + ', ' + r.arret + ']_');
    if (r.texte) run.textes.push(r.texte);
    for (const a of r.actions) (a.type === 'commande' ? run.commandes : run.mains).push(a.type === 'commande' ? a.commande : a);
    for (const msg of conv.messages.slice(n0)) if (msg.role === 'assistant' && Array.isArray(msg.content))
      for (const b of msg.content) if (b.type === 'tool_use') { run.outils.push(b.name); fil.push('   🔧 ' + b.name + ' ' + JSON.stringify(b.input)); }
    const [pe, ps] = PRIX[r.modele] || PRIX[MODELE_FORT];
    cout += (r.usage.entree * pe + r.usage.cache_lu * pe * 0.1 + r.usage.cache_ecrit * pe * 1.25 + r.usage.sortie * ps) / 1e6;
  }
  const n = noter(c, db, run);
  total++; if (n.ok) reussis++; dollars += cout;
  console.log((n.ok ? '✅ ' : '❌ ') + c.id + (FOIS > 1 ? ' #' + (f + 1) : '') + (n.ok ? '' : ' — ' + n.raisons.join(' ; ')));
  lignes.push('### ' + (n.ok ? '✅' : '❌') + ' ' + c.id + (FOIS > 1 ? ' #' + (f + 1) : '') + '\n\n' + fil.map(l => '    ' + l).join('\n')
    + (n.ok ? '' : '\n\n**Pourquoi :** ' + n.raisons.join(' ; ')) + '\n\n_coût ≈ ' + (cout * DOLLAR_F).toFixed(2) + ' F_\n');
}
const rapport = '# Banc de vraies questions — assistant WhatsApp\n\n'
  + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC · ' + reussis + '/' + total + ' réussis · '
  + 'coût total ≈ ' + dollars.toFixed(4) + ' $ (≈ ' + Math.round(dollars * DOLLAR_F) + ' F), soit ≈ ' + (dollars * DOLLAR_F / Math.max(1, reponses)).toFixed(2) + ' F par réponse · '
  + Math.round((Date.now() - debut) / 1000) + ' s\n\n' + lignes.join('\n');
fs.writeFileSync(path.join(ICI, 'RAPPORT.md'), rapport);
console.log('\n' + reussis + '/' + total + ' · ≈ ' + Math.round(dollars * DOLLAR_F) + ' F au total, ≈ ' + (dollars * DOLLAR_F / Math.max(1, reponses)).toFixed(2) + ' F par réponse · RAPPORT.md écrit');
process.exit(reussis === total ? 0 : 1);
