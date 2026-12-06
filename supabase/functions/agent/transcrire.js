// ═══════════════════════════════════════════════════════════════════
//  agent — les VOCAUX des clients WhatsApp, en texte (04/12/2026).
//  Même service et mêmes réglages que la dictée de la caisse
//  (supabase/functions/voix/fournisseurs.js, qui reste la référence) :
//  Groq Whisper, en français, avec les noms des articles de LA boutique
//  pour bien entendre « Mützig », « karité ». Copié ici en petit parce
//  qu'une fonction serveur ne peut pas importer le dossier d'une autre.
//  Un vocal WhatsApp fait souvent 5 à 30 s ; au-delà de 16 Mo, on refuse.
// ═══════════════════════════════════════════════════════════════════
export const GROQ = { url: 'https://api.groq.com/openai/v1/audio/transcriptions', modele: 'whisper-large-v3-turbo' };
const propre = (m) => String(m == null ? '' : m).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
// ⚠️ 07/12/2026 (auto-évaluation) : l'invite disait « Cameroun, francs CFA,
// français » à toutes les boutiques — Whisper entendait du français même
// dans un vocal en anglais de Lagos ou en swahili de Nairobi. Le pays et la
// devise de LA boutique, et aucune langue imposée (Whisper la reconnaît seul).
export function invite(mots, { pays = '', devise = '' } = {}) {
  const vus = new Set(), l = [];
  for (const m of Array.isArray(mots) ? mots : []) { const x = propre(m); if (x && !vus.has(x.toLowerCase())) { vus.add(x.toLowerCase()); l.push(x); } if (l.length >= 150) break; }
  return ('Boutique' + (propre(pays) ? ' (' + propre(pays) + ')' : '') + (propre(devise) ? ', prix en ' + propre(devise) : '') + '. Un client passe commande : articles, quantités, prix, quartier de livraison. Articles : ' + l.join(', ') + '.').slice(0, 800);
}
export async function transcrireGroq(cle, base64, mime, mots, { delai = 15000, fetchFn = fetch, pays = '', devise = '' } = {}) {
  if (!cle || !base64) return '';
  const octets = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  if (octets.length > 16 * 1024 * 1024) return '';
  const ext = /ogg|opus/.test(mime) ? 'ogg' : /mpeg|mp3/.test(mime) ? 'mp3' : /mp4|m4a|aac/.test(mime) ? 'm4a' : /amr/.test(mime) ? 'amr' : 'ogg';
  const fd = new FormData();
  fd.append('file', new Blob([octets], { type: mime || 'audio/ogg' }), 'vocal.' + ext);
  fd.append('model', GROQ.modele);
  fd.append('prompt', invite(mots, { pays, devise }));
  fd.append('response_format', 'json');
  fd.append('temperature', '0');
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), delai);
  try {
    const r = await fetchFn(GROQ.url, { method: 'POST', headers: { Authorization: 'Bearer ' + cle }, body: fd, signal: ctl.signal });
    if (!r.ok) return '';
    const j = await r.json();
    return String(j.text || '').trim().slice(0, 1500);
  } catch { return ''; } finally { clearTimeout(t); }
}
