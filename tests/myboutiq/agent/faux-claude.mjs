// Un faux client Claude pour le banc de l'agent WhatsApp (t386) : il note
// chaque requête (corps et options, copiés au moment de l'appel) et répond ce
// que le scénario décide. Aucun appel ne part chez Anthropic : le banc
// vérifie le CODE (garde-fous, boucle, cache), pas le jugement du modèle —
// celui-là passe par outils/agent-banc/evaluer.mjs avec une vraie clé.
export class APIError extends Error { constructor(status, msg) { super(msg || ('http-' + status)); this.status = status; } }

let _n = 0;
export const texte = (t) => ({ type: 'text', text: t });
export const outil = (name, input) => ({ type: 'tool_use', id: 'toolu_' + (++_n), name, input });
export const reponse = (blocs, stop) => ({
  content: blocs, stop_reason: stop || (blocs.some(b => b.type === 'tool_use') ? 'tool_use' : 'end_turn'),
  usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 900, cache_creation_input_tokens: 0 },
});

// script(corps, i) → une réponse (ou lance une APIError). i = numéro de l'appel.
export function fauxClaude(script) {
  const appels = [];
  const create = (beta) => async (corps, opts) => {
    appels.push({ beta, corps: JSON.parse(JSON.stringify(corps)), opts });
    return script(corps, appels.length - 1, appels);
  };
  return { appels, messages: { create: create(false) }, beta: { messages: { create: create(true) } } };
}
// Le dernier message du client (texte), vu dans une requête.
export function dernierClient(corps) {
  for (let i = corps.messages.length - 1; i >= 0; i--) {
    const m = corps.messages[i];
    if (m.role === 'user' && typeof m.content === 'string') return m.content;
  }
  return '';
}
// Les résultats d'outils renvoyés dans la dernière requête.
export function resultats(corps) {
  const m = corps.messages[corps.messages.length - 1];
  return m && m.role === 'user' && Array.isArray(m.content) ? m.content.filter(b => b.type === 'tool_result') : [];
}
