// 24.51 — un faux SDK Anthropic pour le banc de la fonction `voix` : il note
// chaque appel (corps et options) et répond ce que le scénario a posé dans
// globalThis.__claude. Aucun appel ne part chez Anthropic.
class APIError extends Error { constructor(status, msg) { super(msg || ('http-' + status)); this.status = status; } }
export default class Anthropic {
  static APIError = APIError;
  constructor(o) {
    const C = globalThis.__claude || (globalThis.__claude = { appels: [], clients: [], reponse: null, panne: null });
    C.clients.push({ apiKey: o && o.apiKey, maxRetries: o && o.maxRetries });
    this.messages = {
      create: async (corps, opts) => {
        C.appels.push({ corps, opts });
        if (C.panne) throw new APIError(C.panne);
        return typeof C.reponse === 'function' ? C.reponse(corps) : C.reponse;
      },
    };
  }
}
