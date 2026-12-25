// t454 — CE QUE LE COMMERÇANT DOIT PAYER (25.26).
// Le patron, 25/12 : « Non je parle d'abonnement, ce qu'ils doivent payer pour
// utiliser MyBoutiQ ». Rejoué à plusieurs dates : le fondateur lisait
// « Gratuit » puis se voyait demander 3 000 F au lieu de 2 000 F ; aucun
// numéro pour payer ; rien n'annonçait la fin du gratuit ; 5 000 F même avec
// 14 boutiques ; 3 000 shillings au Kenya. L'horloge est FIXÉE à chaque pas :
// ce banc dit la même chose en décembre et en juillet.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse, vendre } from './caisse.mjs';
const { t, fin } = compteur('t454');
const { s, port } = await serveur();
const b = await chromium.launch();
const { p, errs } = await ouvrirCaisse(b, port, nouvelleBoutique());
await vendre(p, { lignes: [[2, 1]] });
await p.evaluate(() => { window.__wa = []; window.open = u => { window.__wa.push(decodeURIComponent(u)); }; });

const FOND = '2026-11-05T08:00:00Z', NEUF = '2027-01-03T08:00:00Z';
async function vue(jour, cree, o = {}) {
  await p.clock.setFixedTime(new Date(jour + 'T10:00:00Z'));
  return p.evaluate(([cree, o]) => {
    localStorage.setItem('myboutiq_abo', JSON.stringify({ code: DB.cfg.code, cree, plan: o.plan || 'gratuit', jusqu: o.jusqu || null }));
    if (!o.garde) localStorage.removeItem('myboutiq_abo_vu');
    window.__wa = []; closeSheet('ov-abo');
    majEtatAbonnement(); majLigneAbonnement();
    const ban = document.getElementById('cai-abo');
    const net = x => String(x || '').replace(/\s+/g, ' ').trim();
    const bandeau = ban.style.display !== 'none' ? net(document.getElementById('cai-abo-t').textContent) : '';
    ouvrirMonAbonnement();
    const c = document.getElementById('abo-corps'), q = x => net((c.querySelector(x) || {}).textContent);
    return { moi: q('.ab-moi'), pro: q('.ab-f.mis .ab-f-p'), proSous: q('.ab-f.mis .ab-f-s'), btns: [...c.querySelectorAll('.ab-btns button')].map(x => net(x.textContent)),
      txt: net(c.textContent), bandeau, ligne: net(document.getElementById('st-abo-s').textContent), pro2: estPro() };
  }, [cree, o]);
}
const payer = plan => p.evaluate(plan => { payerAbonnement(plan); const c = document.getElementById('abo-corps'); const r = { m: c.querySelector('#abo-montant').textContent.replace(/\s+/g, ' '), txt: c.innerText.replace(/\s+/g, ' ') }; window.__wa = []; c.querySelector('#abo-paye').click(); r.wa = (window.__wa[0] || '').replace(/[\u202f\u00a0]/g, ' '); return r; }, plan);

// ── Le fondateur sait qu'il l'est, et lit SON prix
let v = await vue('2026-12-25', FOND);
t(/Tu es Fondateur/.test(v.moi) && /0 FCFA ?jusqu’au 1ᵉʳ juin 2027/.test(v.moi) && /2 000 FCFA par mois, à vie/.test(v.moi), `25 décembre, fondateur : « ${v.moi.slice(0, 95)} »`);
t(/Rien à payer aujourd’hui/.test(v.moi) && v.btns.length === 1 && /question/.test(v.btns[0]), `rien à payer : aucun bouton « Payer » (${v.btns.join(' | ')})`);
t(/^2 000/.test(v.pro) && /au lieu de 3 000/.test(v.proSous), `sa carte Pro : ${v.pro}, « ${v.proSous} »`);
t(/Fondateur · 0 F jusqu’au 1ᵉʳ juin 2027/.test(v.ligne), `Réglages : « ${v.ligne} »`);
t(/Tu es Fondateur.*2 000 FCFA par mois à vie/.test(v.bandeau), `à la caisse, la bonne nouvelle : « ${v.bandeau} »`);
const place = await p.evaluate(() => { closeSheet('ov-abo'); goScreen('s-caisse'); return ['cai-abo-b', 'cai-abo-x'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return Math.round(r.width) + '×' + Math.round(r.height); }); });
t(place.every(x => Number(x.split('×')[1]) >= 44 && Number(x.split('×')[0]) >= 40), `« Voir » et ✕ se touchent du pouce (${place.join(', ')})`);
await p.evaluate(() => document.getElementById('cai-abo-x').click());
v = await vue('2026-12-26', FOND, { garde: true });
t(v.bandeau === '', `✕ : elle ne revient pas le lendemain`);
v = await vue('2027-01-05', FOND);
t(v.bandeau === '' && !/31 décembre/.test(v.txt), `le 5 janvier : plus d'annonce, plus d'offre périmée à l'écran`);

// ── Celui qui arrive après le 31 décembre
v = await vue('2027-01-05', NEUF);
t(!/ondateur/.test(v.txt) && /0 FCFA ?jusqu’au 1ᵉʳ mars 2027/.test(v.moi) && /^3 000/.test(v.pro), `boutique du 3 janvier : pas un mot des fondateurs, gratuit jusqu'au 1ᵉʳ mars, puis 3 000`);
v = await vue('2027-03-10', '2027-02-20T08:00:00Z');
t(/Essai Pro/.test(v.moi) && /22 mars 2027/.test(v.moi) && v.pro2, `née le 20 février : ses 30 jours d'essai vont jusqu'au 22 mars`);
v = await vue('2027-03-31', NEUF);
t(/Formule Gratuit/.test(v.moi) && !v.pro2 && /Payer le Pro · 3 000/.test(v.btns[0]), `essai fini : Gratuit, « ${v.btns[0]} »`);

// ── La fin du gratuit s'annonce : 30, 7, 1 jour, puis une semaine
const suite = {};
for (const j of ['2027-04-20', '2027-05-02', '2027-05-25', '2027-05-31', '2027-06-03', '2027-06-20']) suite[j] = (await vue(j, FOND)).bandeau;
t(suite['2027-04-20'] === '' && /encore 30 jours.*2 000/.test(suite['2027-05-02']) && /encore 7 jours/.test(suite['2027-05-25']) && /encore 1 jour\./.test(suite['2027-05-31']) && /n’est plus offert/.test(suite['2027-06-03']) && suite['2027-06-20'] === '', `30, 7, 1 jour avant, une semaine après, puis silence : « ${suite['2027-05-25']} »`);
t(/caisse, elle, reste gratuite/.test(suite['2027-05-25']), `chaque rappel redit que la caisse reste gratuite`);
await vue('2027-05-20', FOND); await p.evaluate(() => fermerRappelAbo());
const memePalier = (await vue('2027-05-21', FOND, { garde: true })).bandeau !== '', suivant = (await vue('2027-05-26', FOND, { garde: true })).bandeau;
t(memePalier === false && /encore 6 jours/.test(suivant), `fermé à 12 jours : muet le lendemain, de retour dans la dernière semaine`);
const seul = await p.evaluate(() => { const e = DB.equipe; DB.equipe = e.slice(0, 1); majEtatAbonnement(); const r = document.getElementById('cai-abo').style.display; DB.equipe = e; return r; });
t(seul === 'none', `sans vendeur ni autre boutique : on ne lui parle pas d'argent, rien ne change pour lui`);
const vend = await p.evaluate(() => { role = 'vendeur'; majEtatAbonnement(); const r = document.getElementById('cai-abo').style.display; role = 'patron'; return r; });
t(vend === 'none', `le vendeur ne voit jamais le rappel`);

// ── Payer
v = await vue('2027-06-05', FOND);
t(/Payer le Pro · 2 000/.test(v.btns[0]), `5 juin, fondateur : « ${v.btns[0]} »`);
const regl = await p.evaluate(() => { closeSheet('ov-abo'); goScreen('s-settings'); goScreen('s-abonnement'); const r = document.getElementById('plans-cont').innerText; goScreen('s-caisse'); return r; });
t(/Payer le Pro/.test(regl) && !/Rien à payer/.test(regl), `Réglages › Abonnement est repeint à l'ouverture (il gardait la situation du lancement)`);
let pa = await payer('pro');
t(/^2 000/.test(pa.m) && /Je veux la formule Fondateur — 2 000 FCFA par mois/.test(pa.wa) && /Code : MARI0001/.test(pa.wa), `il paie 2 000 F, pas 3 000 : « ${pa.wa.split('\n')[2]} »`);
t(/Ne paie à aucun autre numéro/.test(pa.txt) && !/\b6\d{2} \d/.test(pa.txt) && /À quel numéro/.test(pa.wa), `aucun numéro enregistré : l'écran n'en invente pas, il propose de le demander`);
const copie = await p.evaluate(() => { ABO_MOMO = [{ op: 'Orange Money', num: '600 00 00 00', nom: 'Compte du <banc>' }]; let c = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: x => { c = x; return Promise.resolve(); } } }); payerAbonnement('pro'); document.querySelector('.ab-num button').click(); return { c, txt: document.getElementById('abo-corps').innerText, larg: document.querySelector('#ov-abo .bsht').scrollWidth <= document.querySelector('#ov-abo .bsht').clientWidth }; });
pa = await payer('pro');
t(copie.c === '600000000' && /600 00 00 00/.test(copie.txt) && /Compte du <banc>/.test(copie.txt) && copie.larg, `numéro enregistré : affiché avec le nom du compte, copié d'un geste (${copie.c})`);
t(/J’ai payé la formule Fondateur — 2 000/.test(pa.wa) && /Référence du paiement/.test(pa.wa), `« J'ai payé » : la formule, le montant et la place de la référence`);
await p.evaluate(() => { ABO_MOMO = []; });
v = await vue('2027-06-05', FOND, { plan: 'fondateur', jusqu: '2027-06-10' });
t(/Formule Fondateur/.test(v.moi) && /Payé jusqu’au 10 juin 2027/.test(v.moi) && /dans 5 jours/.test(v.bandeau), `payé : « ${v.moi.slice(0, 70)} », et le renouvellement s'annonce`);
await p.evaluate(() => document.getElementById('cai-abo-b').click());
t(/^2\s000/.test(await p.evaluate(() => (document.getElementById('abo-montant') || {}).textContent || '')), `« Renouveler » ouvre le paiement, au bon prix`);
v = await vue('2026-12-28', FOND, { plan: 'gratuit', jusqu: '2026-12-20' });
t(!/expiré|terminé|enouvel/.test(v.bandeau) && !/Expiré/.test(v.ligne), `une vieille date passée pendant que tout est offert : on ne réclame rien`);

// ── Plusieurs boutiques : la liste du patron, pas DB.boutiques
const nb = await p.evaluate(() => { const k = cleProprietaire(); saveMesBoutiques([1, 2, 3, 4, 5].map(i => ({ code: 'BOUT000' + i, nom: 'B' + i, prop: k })).concat([{ code: 'AUTRE001', nom: 'X', prop: 'tel:99999999' }])); return _nbBoutiques(); });
t(nb === 5, `cinq boutiques à lui, une à quelqu'un d'autre sur le même téléphone : ${nb}`);
pa = await payer('grossiste');
t(/^7 000/.test(pa.m) && /\(5 boutiques\)/.test(pa.wa), `Grossiste à 5 boutiques : ${pa.m}`);
await p.evaluate(() => saveMesBoutiques([]));

// ── Hors zone FCFA
const ke = await p.evaluate(() => { const c = DB.cfg, a = [c.pays, c.d, c.s]; c.pays = { n: 'Kenya', c: 'KES', cc: '254' }; c.d = 'Shilling'; c.s = 'KSh'; ouvrirMonAbonnement(); majEtatAbonnement(); const r = { txt: document.getElementById('abo-corps').innerText, ban: document.getElementById('cai-abo').style.display, pro: estPro() }; [c.pays, c.d, c.s] = a; return r; });
t(!/\d[\s\u202f]000/.test(ke.txt) && /Kenya/.test(ke.txt) && ke.ban === 'none', `Kenya : aucun faux prix en shillings, on propose d'écrire`);
await p.clock.setFixedTime(new Date('2027-09-01T10:00:00Z'));
t(await p.evaluate(() => { const c = DB.cfg.pays; DB.cfg.pays = { n: 'Kenya', c: 'KES' }; const r = estPro(); DB.cfg.pays = c; return r && !estPro(); }), `et rien ne s'y ferme tant qu'aucun prix n'y existe`);

// ── L'exploitant voit le bon prix, le site oublie l'offre finie
const adm = await p.evaluate(() => { _abonFiltre = ''; _abonnes = [{ code: 'AAAA0001', nom: 'Ancienne', cree_le: '2026-10-01', plan: 'gratuit' }, { code: 'BBBB0001', nom: 'Nouvelle', cree_le: '2027-02-01', plan: 'gratuit' }]; renderAbonnes(); return [...document.querySelectorAll('#ab-lst .hist-sale')].map(x => !!x.querySelector('.ab-adm-f')); });
t(adm.length === 2 && adm.filter(Boolean).length === 1, `panneau des abonnements : la boutique d'avant porte « Fondateur : 2 000 F »`);
t(await p.evaluate(() => { _offreSite(); return document.getElementById('vp-l4').style.display === 'none'; }), `le site ne promet plus l'offre une fois la date passée`);
for (const [jour, vu] of [['2026-12-30', true], ['2027-01-02', false]]) {
  const q = await b.newPage(); await q.clock.setFixedTime(new Date(jour + 'T10:00:00Z'));
  await q.route('**/*', r => r.request().url().includes('127.0.0.1') ? r.continue() : r.abort());
  await q.goto(`http://127.0.0.1:${port}/accueil.html`);
  t(await q.evaluate(() => getComputedStyle(document.getElementById('fondateurs')).display !== 'none') === vu, `page d'accueil le ${jour} : offre ${vu ? 'visible' : 'effacée'}`);
  await q.close();
}
t(errs.length === 0, `aucune erreur JS ${errs.slice(0, 2).join(' | ')}`);
await b.close(); s.close();
fin();
