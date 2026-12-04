// t393 — MYVENDEUR DANS L'APP (24.89) : « Apprendre mes prix » et « Essayer
// mon vendeur ». Le patron, 04/12/2026 : « go ».
// Le vrai serveur (supabase/functions/agent) est remplacé par un faux fetch
// dans la page : on vérifie l'APP — MyVendeur reste invisible tant que le
// serveur ne dit pas « allumé » pour CETTE boutique ; la photo de prix passe
// par l'écran « vérifie les prix » de toujours et ce sont les fonctions de
// toujours qui créent les articles (variantes comprises, sans doublon) ; le
// texte venu du serveur est échappé ; une commande d'essai ne touche pas la
// caisse.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t393');
const { s, port } = await serveur();
const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
// Le faux serveur MyVendeur : il note chaque appel et répond ce que le banc pose.
await p.evaluate(() => {
  window.__agt = { appels: [], rep: {} };
  const vrai = window.fetch;
  window.fetch = async (u, o) => {
    if (String(u).includes('/functions/v1/agent')) {
      const corps = JSON.parse(o.body); window.__agt.appels.push(corps);
      const r = window.__agt.rep[corps.action] || { s: 503, j: { ok: false, motif: 'ferme' } };
      return new Response(JSON.stringify(r.j), { status: r.s, headers: { 'Content-Type': 'application/json' } });
    }
    return vrai(u, o);
  };
  try { localStorage.removeItem('myboutiq_agent'); } catch (e) {}
  _agt = { allume: false, ts: 0, code: '', message: '' };
});
const visibles = () => p.evaluate(() => Array.from(document.querySelectorAll('.agt-entree')).map(e => e.style.display !== 'none'));

// ── 1. Éteint par défaut : rien ne change pour personne ──
await p.evaluate(() => agentMajEntrees());
let v = await visibles();
t(v.length === 3 && v.every(x => !x), 'MyVendeur pas allumé : ses trois entrées (Autres façons d\'ajouter ; Réglages : l\'essayer, le régler — 24.93) restent cachées');
await p.evaluate(() => ouvrirApprendrePrix());
t(!(await p.evaluate(() => document.getElementById('ov-agt-prix').classList.contains('show'))), 'pas allumé : « Apprendre mes prix » ne s\'ouvre pas');
// Le serveur répond « fermé » (pas de clé) : toujours caché.
await p.evaluate(() => agentEtat(true));
v = await visibles();
t(v.every(x => !x) && (await p.evaluate(() => window.__agt.appels[0] && window.__agt.appels[0].action === 'etat' && window.__agt.appels[0].pin === '123456' && window.__agt.appels[0].code === 'MARI0001')),
  'l\'état est demandé avec le code et le PIN de la boutique ; « fermé » → toujours caché');

// ── 2. Allumé pour CETTE boutique ──
await p.evaluate(() => { window.__agt.rep.etat = { s: 200, j: { ok: true, allume: true, payant: false, reste_jour: 300, message: 'MyVendeur est gratuit pendant le lancement.' } }; });
await p.evaluate(() => agentEtat(true));
v = await visibles();
t(v.every(x => x), 'allumé : les deux entrées apparaissent');
const garde = await p.evaluate(() => JSON.parse(localStorage.getItem('myboutiq_agent')));
t(garde.allume && garde.code === 'MARI0001' && garde.ts > 0, 'la réponse est gardée (6 h), pour la boutique MARI0001');
const n0 = await p.evaluate(() => window.__agt.appels.length);
await p.evaluate(() => agentEtat());
t(await p.evaluate(n => window.__agt.appels.length === n, n0), 'redemandé dans les 6 h : aucun appel au serveur');
// Une autre boutique sur le même téléphone : l'ancienne réponse ne vaut pas.
t(await p.evaluate(() => { const c = DB.cfg.code; DB.cfg.code = 'AUTRE001'; const r = agentAllume(); DB.cfg.code = c; return r === false; }), 'une autre boutique sur ce téléphone : la réponse de MARI0001 ne vaut pas pour elle');
// Un vendeur ne le voit pas.
t(await p.evaluate(() => { role = 'vendeur'; agentMajEntrees(); const vis = Array.from(document.querySelectorAll('.agt-entree')).some(e => e.style.display !== 'none'); role = 'patron'; agentMajEntrees(); return !vis; }), 'un vendeur ne voit pas MyVendeur (réservé au patron)');

// ── 3. Apprendre mes prix ──
await p.evaluate(() => { window.__agt.rep.offres = { s: 200, j: { ok: true, illisible: ['ligne 7'], articles: [
  { nom: 'Pagne wax', prix: null, categorie: 'Vêtements', sortes: [{ nom: '6 yards', prix: 8000 }, { nom: '3 yards', prix: 5000 }], doute: false, existe: null },
  { nom: 'Riz', prix: 650, categorie: null, sortes: [], doute: false, existe: 2 },
  { nom: '<img src=x onerror="window.__xss=1">Lait', prix: 900, categorie: null, sortes: [], doute: false, existe: null },
  { nom: 'Crème karité', prix: 2500, categorie: 'Cosmétiques', sortes: [], doute: false, existe: null },
] } }; });
await p.evaluate(() => { ouvrirApprendrePrix(); document.getElementById('agp-txt').value = 'pagne 6 yards 8000, 3 yards 5000, riz 650, lait 900, crème karité 2500'; });
await p.evaluate(() => agtPrixTexte());
await p.waitForTimeout(500);
const ap = await p.evaluate(() => window.__agt.appels.find(a => a.action === 'offres'));
t(ap && ap.texte.includes('karité') && Array.isArray(ap.images) && !ap.images.length, 'la dictée part au serveur (action offres)');
const ex = await p.evaluate(() => ({ ouvert: document.getElementById('ov-express') ? document.getElementById('ov-express').classList.contains('show') : null,
  liste: _expListe.map(a => ({ nm: a.nm, px: a.px, vr: (a._vr || []).map(x => x.nm + ':' + x.px) })), prixFerme: !document.getElementById('ov-agt-prix').classList.contains('show') }));
t(ex.prixFerme && ex.liste.length === 3 && !ex.liste.some(a => a.nm === 'Riz'), 'la liste arrive dans l\'écran « vérifie les prix » — Riz, déjà en boutique, n\'y est pas : ' + JSON.stringify(ex.liste.map(a => a.nm)));
t(JSON.stringify(ex.liste[0].vr) === '["6 yards:8000","3 yards:5000"]' && ex.liste[0].px === 0, 'le pagne arrive avec ses deux sortes et leurs prix');
await p.waitForTimeout(300);
t(await p.evaluate(() => !window.__xss && !document.querySelector('#ov-express img[src="x"]')), '⚠️ un nom piégé venu du serveur ne s\'exécute pas à l\'écran');
// Le même écran reçoit « Coller une liste » et les fichiers modèles venus de WhatsApp : un nom brut, non neutralisé.
await p.evaluate(() => { _verserModele({ nom: 'modèle reçu', articles: [{ nm: '<img src=y onerror="window.__xss2=1">Sel', px: 100, pa: 0, stk: 0, paUnitaire: true }] }); try { expRender(); } catch (e) {} });
await p.waitForTimeout(300);
t(await p.evaluate(() => !window.__xss2 && !document.querySelector('#ov-express img[src="y"]')), '⚠️ « Coller une liste » / modèle reçu : un nom piégé ne s\'exécute plus dans l\'écran « vérifie les prix » (défaut d\'avant, corrigé)');
await p.evaluate(() => { _expListe = _expListe.filter(a => !/Sel$/.test(a.nm)); try { expRender(); } catch (e) {} });
// Il valide avec le vrai bouton, comme d'habitude.
for (let i = 0; i < 4; i++) { const reste = await p.evaluate(() => _expListe.length); if (!reste) break; await p.evaluate(() => expCreerTous()); await p.waitForTimeout(500); }
const crees = await p.evaluate(() => DB.articles.filter(a => a.nm === 'Pagne wax' || a.nm === 'Crème karité' || /Lait$/.test(a.nm) && a.nm !== 'Lait Nido').map(a => ({ nm: a.nm, px: a.px, vr: (a.vr || []).map(v => v.nm + ':' + v.px) })));
t(crees.length === 3 && crees.find(a => a.nm === 'Crème karité').px === 2500, 'les articles sont créés par la caisse elle-même : ' + JSON.stringify(crees.map(a => a.nm)));
const pg = crees.find(a => a.nm === 'Pagne wax');
t(pg && pg.vr.length === 2 && pg.vr.some(x => /6 yards:8000/.test(x)), 'le pagne a ses deux sortes dans la caisse : ' + JSON.stringify(pg && pg.vr));
t(await p.evaluate(() => DB.articles.filter(a => a.nm === 'Riz').length === 1), 'aucun doublon : il n\'y a toujours qu\'un Riz');
// Fermé côté serveur : un message clair, rien ne bouge.
await p.evaluate(() => { window.__agt.rep.offres = { s: 503, j: { ok: false, motif: 'ferme' } }; ouvrirApprendrePrix(); document.getElementById('agp-txt').value = 'savon 300'; });
await p.evaluate(() => agtPrixTexte());
t(/pas encore ouvert/.test(await p.evaluate(() => document.getElementById('agp-etat').textContent)), 'serveur fermé : « MyVendeur n\'est pas encore ouvert pour ta boutique »');
await p.evaluate(() => closeSheet('ov-agt-prix'));

// ── 4. Essayer mon vendeur ──
const avantVentes = await p.evaluate(() => DB.ventes.length + ':' + DB.articles.length);
await p.evaluate(() => { window.__agt.rep.essai = { s: 200, j: { ok: true, texte: 'La crème karité est à 2 500 F 😊 <b>promo</b>', recus: ['🧾 Ets Marie — commande\n1 × Crème karité : 2 500 F\nReçu MyBoutiQ · myboutiq.online'], commandes: 1, essai: true } }; });
await p.evaluate(() => { ouvrirEssaiVendeur(); document.getElementById('age-txt').value = 'je prends la crème'; });
await p.evaluate(() => agtEssaiEnvoyer());
await p.waitForTimeout(300);
const fil = await p.evaluate(() => Array.from(document.querySelectorAll('#age-fil .age-b')).map(e => ({ c: e.className, t: e.textContent, h: e.innerHTML })));
t(fil.some(x => /age-cl/.test(x.c) && x.t === 'je prends la crème') && fil.some(x => /age-vd/.test(x.c) && x.t.includes('2 500 F')), 'le patron écrit comme un client, son vendeur répond avec ses prix');
t(fil.some(x => /age-vd/.test(x.c) && x.h.includes('&lt;b&gt;promo')), '⚠️ la réponse du serveur est échappée (pas de HTML injecté)');
t(fil.some(x => /age-rc/.test(x.c) && x.t.includes('Reçu MyBoutiQ')) && fil.some(x => /Essai : cette commande ne va pas dans ta caisse/.test(x.t)), 'le reçu signé s\'affiche, avec « essai : cette commande ne va pas dans ta caisse »');
t(await p.evaluate(a => DB.ventes.length + ':' + DB.articles.length === a, avantVentes), '⚠️ la commande d\'essai ne touche ni les ventes ni le stock');
await p.evaluate(() => agtEssaiRecommencer());
await p.evaluate(() => { document.getElementById('age-txt').value = 'bonjour'; });
await p.evaluate(() => agtEssaiEnvoyer());
t(await p.evaluate(() => { const l = window.__agt.appels.filter(a => a.action === 'essai'); return l[l.length - 1].recommencer === true && l[0].recommencer === false; }), '« Recommencer » repart d\'une conversation neuve');
// La démo ne parle jamais au serveur.
t(await p.evaluate(async () => { DB.cfg.demo = true; const n = window.__agt.appels.length; const r = await agentEtat(true); delete DB.cfg.demo; return r === false && window.__agt.appels.length === n; }), 'la boutique de démo ne demande rien au serveur');
t(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); s.close();
fin();
