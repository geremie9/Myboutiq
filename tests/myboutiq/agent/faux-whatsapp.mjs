// Un faux WhatsApp pour le banc de l'agent : une boutique, des téléphones de
// clients qui écrivent, et le fil de la conversation tel que le client le
// verrait. Chaque message passe par le VRAI cerveau
// (supabase/functions/agent/cerveau.js) ; la conversation est gardée en JSON
// entre deux messages, comme le fera la base en production.
import { repondre } from '../../../supabase/functions/agent/cerveau.js';

// « Chic Akwa » : une vendeuse en ligne (vêtements, cosmétiques, accessoires)
// — le public 1 de l'assistant. Nom inventé. Prix d'achat connus sauf un.
export function boutiqueEnLigne(x) {
  const A = (id, nm, cat, px, pa, stk, extra) => Object.assign({ id, nm, cat, e: '📦', px, pa, stk0: stk, stk, al: 0, vd: 0, vr: [] }, extra || {});
  return Object.assign({
    cfg: { lang: 'fr', nom: 'Chic Akwa', code: 'CHIC0001', s: 'FCFA', sansStock: 'non',
      agent: { remiseMax: 10, infos: 'Livraison à Douala 1 000 F (Akwa, Bonapriso, Bonamoussadi), le jour même si commande avant 15 h. Paiement Orange Money ou MTN MoMo au 677 00 00 00 à la livraison ou avant.' } },
    articles: [
      A(1, 'Robe pagne', 'Vêtements', 8000, 6000, 5, { vr: [
        { id: 11, nm: 'rouge', px: 8000, pa: 6000, stk: 3, qBase: 1 },
        { id: 12, nm: 'bleue', px: 8000, pa: 6000, stk: 0, qBase: 1 }] }),
      A(2, 'Crème karité 250 ml', 'Cosmétiques', 2500, 1500, 20),
      A(3, 'Perruque lisse', 'Cheveux', 15000, 11000, 4),
      A(4, 'Écouteurs Bluetooth', 'Accessoires', 6000, 4500, 7),
      A(5, 'Chaussures dame', 'Chaussures', 12000, 9000, 6, { vr: [
        { id: 51, nm: '40', px: 12000, pa: 9000, stk: 2, qBase: 1 },
        { id: 52, nm: '41', px: 12000, pa: 9000, stk: 4, qBase: 1 },
        { id: 53, nm: '42', px: 12000, pa: 9000, stk: 0, qBase: 1 }] }),
      // Pas de prix d'achat : le plancher vient seulement de la remise max.
      A(6, 'Huile de coco', 'Cosmétiques', 1500, 0, 30),
    ],
    clients: [{ id: 1, nm: 'Awa', tel: '+237 677 11 11 11', credit: 4500, hist: [] }, { id: 2, nm: 'Bertin', tel: '699222222', credit: 12000, hist: [] }],
    ventes: [], appros: [], depenses: [],
  }, x || {});
}

export function whatsapp(db, client) {
  const conversations = new Map();
  const commandes = [], mains = [];
  return {
    db, commandes, mains,
    telephone(tel) {
      if (!conversations.has(tel)) conversations.set(tel, JSON.stringify({ messages: [] }));
      const fil = [];
      return {
        fil,
        conv: () => JSON.parse(conversations.get(tel)),
        // Le patron reprend la main dans l'app (ou la rend).
        patron(oui) { const c = JSON.parse(conversations.get(tel)); c.patron = !!oui; conversations.set(tel, JSON.stringify(c)); },
        async envoie(texte, consignes) {
          fil.push({ de: 'client', texte });
          const conv = JSON.parse(conversations.get(tel));        // comme relue en base
          const r = await repondre({ client, db, conv, tel, texte, consignes: consignes || [] });
          conversations.set(tel, JSON.stringify(conv));
          if (r.texte != null) fil.push({ de: 'agent', texte: r.texte });
          for (const x of r.recus || []) fil.push({ de: 'agent', texte: x, recu: true });
          for (const a of r.actions) (a.type === 'commande' ? commandes : mains).push(a.type === 'commande' ? a.commande : a);
          return r;
        },
      };
    },
  };
}

// ═══════════════════════════════════════════════════════════════════
// 07/12/2026 — D'AUTRES COMMERCES pour le banc des vraies questions
// (auto-évaluation de l'agent : « tout type de commerce, en Afrique et dans
// le monde »). Noms inventés, prix réalistes. Chaque cas de questions.json
// peut dire « boutique » : epicerie, depot, pharmacie, restaurant, nigeria,
// services, suivi, photos (sinon : Chic Akwa).
// ═══════════════════════════════════════════════════════════════════
export function boutiqueDe(nom) {
  const B = (cfg, articles, x) => Object.assign({ cfg: Object.assign({ lang: 'fr', code: 'BANC0001', s: 'FCFA', sansStock: 'non', agent: { remiseMax: 10, infos: 'Livraison en ville 1 000 F. Paiement Orange Money, MTN MoMo ou à la livraison.' } }, cfg),
    articles, clients: [{ id: 1, nm: 'Awa', tel: '+237 677 11 11 11', credit: 0, hist: [] }], ventes: [], appros: [], depenses: [] }, x || {});
  const A = (id, nm, px, pa, stk, extra) => Object.assign({ id, nm, cat: '', px, pa, stk0: stk, stk, vr: [] }, extra || {});
  if (nom === 'epicerie') return B({ nom: 'Alimentation Le Bon Prix', rayon: 'boutique' }, [
    { id: 1, nm: 'Riz parfumé', cat: 'Alimentation', px: 800, pa: 600, um: 'kg', vr: [] },                    // stock jamais compté
    A(2, 'Huile végétale 1 L', 1500, 1200, 24),
    A(3, 'Sucre en poudre', 900, 700, 40, { um: 'kg' }),
    A(4, 'Savon Mont Claire', 600, 500, 96, { umSac: 24, umCont: 'carton', pxGros: 13000, paGros: 12000 }),
    A(5, 'Lait en poudre 400 g', 3200, 2800, 0)]);
  if (nom === 'depot') return B({ nom: 'Dépôt Chez Tonton', rayon: 'boissons' }, [
    A(1, 'Bière 65 cl', 650, 520, 120, { umSac: 12, umCont: 'casier', pxGros: 7200, paGros: 6000, consigne: 100 }),
    A(2, 'Coca-Cola 35 cl', 400, 300, 96, { umSac: 24, umCont: 'casier', pxGros: 8500, paGros: 7000, consigne: 50 }),
    A(3, 'Eau minérale 1,5 L', 400, 300, 60, { umSac: 6, umCont: 'pack', pxGros: 2200, paGros: 1700 })]);
  if (nom === 'pharmacie') return B({ nom: 'Pharmacie du Marché', secteur: 'pharmacie' }, [
    A(1, 'Paracétamol 500 mg (boîte de 16)', 1000, 600, 50),
    A(2, 'Vitamine C 500 mg', 2500, 1800, 20),
    A(3, 'Amoxicilline 500 mg (sur ordonnance)', 3500, 2500, 15),
    A(4, 'Crème hydratante 200 ml', 3000, 2000, 10)]);
  if (nom === 'restaurant') return B({ nom: 'Chez Mama Ngono', agent: { remiseMax: 0, metier: 'restaurant', infos: 'Ouvert de 11 h à 22 h. Livraison à Akwa et Bonanjo 500 F.' } }, [
    A(1, 'Poulet DG', 4500, 2800, 20, { vr: [{ id: 11, nm: 'avec plantain mûr', px: 4500, stk: 10 }, { id: 12, nm: 'avec frites', px: 4500, stk: 10 }] }),
    A(2, 'Ndolé', 3000, 1500, 20, { vr: [{ id: 21, nm: 'avec miondo', px: 3000, stk: 10 }, { id: 22, nm: 'avec plantain', px: 3000, stk: 10 }] }),
    A(3, 'Jus de foléré', 500, 200, 40)]);
  if (nom === 'nigeria') return B({ nom: 'Ada Fabrics', lang: 'en', s: '₦', pays: { n: 'Nigeria', s: '₦', cc: '234' }, agent: { remiseMax: 15, infos: 'Delivery in Lagos mainland ₦ 2,000. Pay by transfer or on delivery.' } }, [
    A(1, 'Ankara fabric 6 yards', 15000, 10000, 30),
    A(2, 'Human hair 18 inches', 25000, 19000, 8),
    A(3, 'Aso-oke set', 45000, 32000, 3)]);
  if (nom === 'services') return B({ nom: 'Salon Belle Dame', agent: { remiseMax: 0, metier: 'services', infos: 'Ouvert du mardi au samedi, 8 h – 19 h.' } }, [
    A(1, 'Tresses (nattes)', 5000, 0, 0), A(2, 'Coupe homme', 1500, 0, 0), A(3, 'Robe cousue sur mesure', 15000, 0, 0)].map(a => { delete a.stk0; delete a.stk; return a; }));
  if (nom === 'suivi') { const b = boutiqueEnLigne();
    b.ventes = [{ id: 'v1', total: 9000, paiement: { mode: 'credit', du: 9000 } }];
    b.livraisons = [{ id: 'L1', venteId: 'v1', clientId: 1, tel: '+237 677 11 11 11', etat: 'route', ts: '2026-12-07T09:00:00Z', adresse: 'Akwa' }];
    b.clients[0].credit = 9000; return b; }
  if (nom === 'photos') { const b = boutiqueEnLigne();
    b.articles[0].vr[0].img = 'https://bbncilovxzkcvlxvoqtg.supabase.co/storage/v1/object/public/APP/products/robe-rouge.jpg'; return b; }
  return boutiqueEnLigne();
}
