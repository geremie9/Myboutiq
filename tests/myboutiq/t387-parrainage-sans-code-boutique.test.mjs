// t387 — LE PARRAINAGE NE DONNE PLUS LE CODE DE LA BOUTIQUE (24.84).
// Trouvé le 03/12/2026 en branchant le reçu de MyVendeur sur le parrainage :
// Réglages › « Programme parrainage » partageait « Mon code boutique :
// MARI0001 » EN ENTIER, et le code parrain PR-ETS-MARI0 en recopiait le
// début. Le code boutique est la moitié de la clé (l'autre est le PIN). Le
// patron : « corrige ». Le code d'invitation est maintenant tiré au hasard.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t387');
const { s, port } = await serveur();
const b = await chromium.launch();
// Une boutique qui a déjà l'ancien code parrain (données d'avant la 24.84, posées à la main exprès).
const d = nouvelleBoutique(); d.cfg.parrainCode = 'PR-ETS-MARI0';
const { p, errs } = await ouvrirCaisse(b, port, d);
await p.evaluate(() => { window.__ouverts = []; window.open = (u) => { window.__ouverts.push(String(u)); return null; }; });

let r = await p.evaluate(() => ({ pc: DB.cfg.parrainCode === undefined, inv: DB.cfg.invite }));
t(r.pc, 'l\'ancien code parrain (début du code boutique) a disparu au chargement');

// Le vrai bouton de Réglages.
await p.evaluate(() => { const el = Array.from(document.querySelectorAll('[onclick]')).find(x => /ouvrirParrainage\(\)/.test(x.getAttribute('onclick'))); el.click(); });
r = await p.evaluate(() => ({ u: window.__ouverts[0] || '', inv: DB.cfg.invite, code: DB.cfg.code }));
const msg = decodeURIComponent((r.u.split('text=')[1] || ''));
t(r.u.startsWith('https://wa.me/?text='), 'le bouton « Programme parrainage » ouvre WhatsApp avec le message');
t(/^[A-HJ-NP-Z2-9]{6}$/.test(r.inv) && !r.inv.startsWith('PR'), 'code d\'invitation tiré au hasard : ' + r.inv);
t(!msg.includes('MARI0001') && !msg.includes('MARI0') && !/code boutique/i.test(msg), '⚠️ le message ne contient plus le code boutique, ni son début');
t(msg.includes('*' + r.inv + '*') && msg.includes('https://myboutiq.online/?site&p=' + r.inv), 'le message porte le code d\'invitation et le lien du site : « ' + msg.split('\n').slice(-2).join(' / ') + ' »');

// Le même code à chaque fois, et il survit au rechargement et à la migration.
await p.evaluate(() => ouvrirParrainage());
r = await p.evaluate(() => ({ u: window.__ouverts[1], inv: DB.cfg.invite, apres: migrateDBData(JSON.parse(JSON.stringify(DB))).cfg.invite, stocke: JSON.parse(localStorage.getItem('myboutiq_v6')).cfg.invite }));
t(r.u === (await p.evaluate(() => window.__ouverts[0])) && r.apres === r.inv && r.stocke === r.inv, 'le même code la deuxième fois, gardé dans le téléphone et par la migration');
// Un code abîmé (venu d'un autre téléphone) est retiré, puis retiré au hasard à la demande.
r = await p.evaluate(() => { const x = migrateDBData({ cfg: { code: 'X', invite: '<b>1' } }); const y = migrateDBData({ cfg: { code: 'X', invite: 'PR-ETS-MARI0' } }); return [x.cfg.invite, y.cfg.invite]; });
t(r[0] === undefined && r[1] === undefined, 'un code d\'invitation abîmé ou un ancien PR-… est retiré par la migration');
t(!errs.length, 'aucune erreur dans la page' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); s.close();
fin();
