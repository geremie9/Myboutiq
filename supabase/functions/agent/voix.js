// ═══════════════════════════════════════════════════════════════════
//  agent — LA RÉPONSE EN VOCAL (25.01, le patron : « go pour tout », service
//  recommandé : Azure, voix neuronales de Microsoft).
//
//  Règle de coût : MyVendeur ne répond en vocal QUE si le client a envoyé
//  un vocal (celui qui parle préfère écouter). Une réponse de 150
//  caractères ≈ 0,000 2 $ chez Azure (≈ 1,4 F) : on coupe à 600 caractères.
//  Sans clé (Secret VOIX_CLE_AZURE + VOIX_REGION_AZURE), rien ne part : la
//  réponse reste en texte, comme avant.
//  Voix par défaut (changeables par Secret, sans republier) : une voix
//  française et une voix anglaise du Nigeria (l'accent anglais le plus proche
//  du Cameroun anglophone chez Azure). Aucune voix n'est clonée ici : une
//  voix clonée ne se fera qu'avec l'accord écrit de la personne.
//  Sans dépendance : testé au banc t428 avec un faux fetch.
// ═══════════════════════════════════════════════════════════════════
export const VOIX_DEFAUT = { fr: 'fr-FR-DeniseNeural', en: 'en-NG-EzinneNeural' };
export const VOIX_MAX = 600;

// Ce qui ne se dit pas : émojis, adresses, signes. « 8 000 F » se dit « 8 000 francs ».
export function texteParlable(t) {
  return String(t == null ? '' : t)
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\b(\d[\d\s]*)\s*(F|FCFA|XAF)\b/g, '$1 francs')
    .replace(/[*_#<>"`|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, VOIX_MAX);
}
export function langueDuTexte(t) {
  const s = ' ' + String(t || '').toLowerCase() + ' ';
  const fr = (s.match(/ (je|tu|le|la|les|est|pour|avec|merci|bonjour|oui|ton|ta) /g) || []).length;
  const en = (s.match(/ (the|you|is|for|with|thanks|hello|yes|your|i'll|we) /g) || []).length;
  return en > fr ? 'en' : 'fr';
}
const echapper = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function ssml(texte, voix, langue) {
  return '<speak version="1.0" xml:lang="' + (langue === 'en' ? 'en-NG' : 'fr-FR') + '"><voice name="' + echapper(voix) + '">' + echapper(texte) + '</voice></speak>';
}
// Rend les octets d'un fichier OGG/Opus (ce que WhatsApp lit comme un vocal), ou null.
export async function synthAzure(cle, region, texte, { fetchFn = fetch, voix = VOIX_DEFAUT, delai = 15000 } = {}) {
  const t = texteParlable(texte);
  if (!cle || !/^[a-z0-9]{3,30}$/.test(String(region || '')) || !t) return null;
  const l = langueDuTexte(t);
  const ctl = new AbortController(); const minut = setTimeout(() => ctl.abort(), delai);
  try {
    const r = await fetchFn('https://' + region + '.tts.speech.microsoft.com/cognitiveservices/v1', {
      method: 'POST', signal: ctl.signal,
      headers: { 'Ocp-Apim-Subscription-Key': cle, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'ogg-24khz-16bit-mono-opus', 'User-Agent': 'myvendeur' },
      body: ssml(t, (voix && voix[l]) || VOIX_DEFAUT[l], l),
    });
    if (!r.ok) return null;
    const o = new Uint8Array(await r.arrayBuffer());
    return o.length > 100 && o.length < 5 * 1024 * 1024 ? o : null;
  } catch { return null; } finally { clearTimeout(minut); }
}
