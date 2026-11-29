// t370 — LES MOTS ET LES ARTICLES S'AFFICHENT PENDANT QU'IL PARLE (24.53).
// Le patron, le 29/11/2026, sur sa capture de l'écran d'écoute : « et je veux
// voir instantanément ». Le service payant ne rend le texte qu'à la fin ; la
// voix du téléphone donne les mots au fil de la voix : ils s'écrivent sous
// « Je t'écoute », et les photos des articles reconnus apparaissent dessous.
// Si le service ne rend rien, ce que le téléphone a entendu sert.
import { chromium, serveur, compteur } from './lib.mjs';
import { nouvelleBoutique, ouvrirCaisse } from './caisse.mjs';
const { t, fin } = compteur('t370');
const { s, port } = await serveur();
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
const URL_VOIX = 'https://bbncilovxzkcvlxvoqtg.supabase.co/functions/v1/voix';
const d = nouvelleBoutique();
d.articles.push({ id: 40, nm: 'Mützig 65 cl', e: '', cat: 'Boissons', px: 750, pa: 620, stk0: 24, al: 0, vd: 0 });
const { ctx, p, errs } = await ouvrirCaisse(b, port, d);
let texteServeur = 'deux Mützig et un riz', phrases = 0;
await p.route(URL_VOIX, async r => {
  const ct = r.request().headers()['content-type'] || '';
  if (ct.includes('application/json')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reste: 36000, lignes: [], inconnus: [] }) });
  phrases++; await new Promise(x => setTimeout(x, 500));
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: texteServeur }) });
});
await p.evaluate(() => {
  window._shopPin = '123456';
  // La fausse voix : du son de 0,4 à 1,4 s, puis le silence.
  navigator.mediaDevices.getUserMedia = async () => {
    const ac = new AudioContext(); await ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), dst = ac.createMediaStreamDestination();
    o.frequency.value = 300; g.gain.value = 0; o.connect(g); g.connect(dst); o.start();
    setTimeout(() => { g.gain.value = 0.6; }, 400); setTimeout(() => { g.gain.value = 0; }, 1400);
    return dst.stream;
  };
  // La fausse voix du téléphone : un plan de résultats [délai, texte, fini].
  window.__plan = []; window.__srs = [];
  window.SpeechRecognition = window.webkitSpeechRecognition = function () {
    const r = this; window.__srs.push(r);
    this.start = () => {
      if (window.__srPanne && r._direct) { setTimeout(() => r.onerror && r.onerror({ error: 'audio-capture' }), 30); return; }
      const res = [];
      window.__plan.forEach(([ms, txt, fini]) => setTimeout(() => {
        if (r.arrete) return;
        const x = { isFinal: fini, 0: { transcript: txt }, length: 1 };
        if (fini) { res.length = 0; res.push(x); } else { res.length = 0; res.push(x); }
        r.onresult && r.onresult({ resultIndex: 0, results: res.slice() });
        if (fini && !r.continuous) { r.onend && r.onend(); }
      }, ms));
    };
    this.stop = () => { r.arrete = true; setTimeout(() => r.onend && r.onend(), 10); };
    this.abort = () => { r.arrete = true; };
  };
});
await p.evaluate(async () => { await voixProEtat(true); });
const ecran = () => p.evaluate(() => { const o = document.getElementById('vpro-ov'); return { vu: !!o && o.classList.contains('show'), s: (document.getElementById('vpro-s') || {}).textContent || '', photos: [...document.querySelectorAll('#vpro-vu .vpro-a b')].map(x => x.textContent) }; });
const lancer = () => p.evaluate(() => { document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); viderPanier(); window.__toasts = []; voiceSearch(); });
const finEcoute = () => p.waitForFunction(() => !document.getElementById('vpro-ov').classList.contains('show'), null, { timeout: 12000 }).catch(() => {});

// ── 1. Voix payante : les mots et les photos pendant qu'il parle ──
await p.evaluate(() => { window.__plan = [[300, 'deux Mützig', false], [700, 'deux Mützig et un riz', false]]; });
await lancer();
await p.waitForTimeout(900);
let e = await ecran();
t(e.vu && /« deux Mützig et un riz »/.test(e.s), `pendant qu'il parle, ses mots s'écrivent : ${e.s}`);
t(e.photos.length === 2 && /Mützig/.test(e.photos.join()) && /Riz/.test(e.photos.join()), `et les articles reconnus apparaissent en photo : ${e.photos.join(' · ')}`);
await finEcoute();
let r = await p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), direct: window.__srs.filter(x => x._direct).length }));
t(r.panier['40-0'] === 2 && r.panier['2-0'] > 0 && phrases === 1, `à la fin, le texte du service payant va au panier (${JSON.stringify(r.panier)})`);
t(r.direct === 1, 'une seule voix du téléphone, pour l\'affichage');

// ── 2. Le service ne rend rien : ce que le téléphone a entendu sert ──
texteServeur = '';
await p.evaluate(() => { window.__plan = [[300, 'trois Mützig', false]]; });
await lancer(); await finEcoute();
r = await p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), toasts: window.__toasts.join(' / ') }));
t(r.panier['40-0'] === 3, `service muet (micro pris par le téléphone ?) : « trois Mützig » entendu par le téléphone va au panier (${JSON.stringify(r.panier)})`);
t(!/rien entendu/.test(r.toasts), 'et pas de « je n\'ai rien entendu » trompeur');

// ── 3. La voix du téléphone en panne : rien ne change ──
texteServeur = 'un riz';
await p.evaluate(() => { window.__srPanne = true; window.__plan = []; });
await lancer(); await p.waitForTimeout(700);
e = await ecran();
t(e.vu && /Dis les articles/.test(e.s) && !e.photos.length, `voix du téléphone en panne : l'écran attend comme avant (« ${e.s} »)`);
await finEcoute();
r = await p.evaluate(() => JSON.parse(JSON.stringify(panier)));
t(r['2-0'] > 0, `le texte du service payant passe quand même (${JSON.stringify(r)})`);
await p.evaluate(() => { window.__srPanne = false; });

// ── 3 bis. Deux commandes à moins de 9 s : la minuterie de la 1re ne coupe pas la 2e ──
// (avant 24.53, la minuterie de 9 s de la 1re arrêtait n'importe quel enregistrement en cours)
texteServeur = 'un riz';
await p.evaluate(() => { window.__plan = []; window.__t1 = Date.now(); });
await lancer(); await finEcoute();
await p.waitForFunction(() => Date.now() - window.__t1 > 8000, null, { timeout: 15000, polling: 50 });
await lancer();
await p.waitForFunction(() => Date.now() - window.__t1 > 9400, null, { timeout: 15000, polling: 50 });
const vivant = await p.evaluate(() => !!_vproRec && _vproRec.state === 'recording');
t(vivant, 'une 2e commande commencée 8 s après la 1re enregistre encore à 9,4 s : la minuterie de la 1re ne la coupe plus');
await finEcoute();

// ── 4. Dictée gratuite : les mots en direct, puis la commande une seule fois ──
await p.evaluate(() => { _vpro.ok = false; window.__plan = [[150, 'deux', false], [350, 'deux Mützig', false], [600, 'deux Mützig', true]]; viderPanier(); document.querySelectorAll('.ov').forEach(o => o.classList.remove('show')); _vLoc = { etat: 'absent', ts: Date.now() }; voiceSearch(); });
await p.waitForTimeout(450);
e = await ecran();
t(e.vu && /« deux Mützig »/.test(e.s) && e.photos.length === 1, `dictée gratuite : les mots et la photo pendant qu'il parle (${e.s} · ${e.photos.join()})`);
await p.waitForTimeout(500);
r = await p.evaluate(() => ({ panier: JSON.parse(JSON.stringify(panier)), vu: document.getElementById('vpro-ov').classList.contains('show') }));
t(r.panier['40-0'] === 2 && !r.vu, `puis la commande part une fois (${JSON.stringify(r.panier)}) et l'écran se ferme`);
t(!errs.length, `aucune erreur JavaScript (${errs.slice(0, 2).join(' / ')})`);
await ctx.close(); await b.close(); s.close();
fin();
