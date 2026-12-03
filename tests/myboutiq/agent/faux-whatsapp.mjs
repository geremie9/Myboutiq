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
