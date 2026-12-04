// Une fausse base pour le banc de la fonction serveur `agent` (t392) : les
// tables en mémoire, les RPC agent_autoriser / agent_compter jouées par le
// scénario (BASE._rpc), un journal de chaque appel. Aucun appel réseau.
export const BASE = { boutiques: [], voix_cles: [], agent_conversations: [], agent_propositions: [], agent_numeros: [], agent_reglages: [], agent_boutiques: [], agent_usage: [], _rpc: {}, _users: {}, journal: [] };
function requete(table) {
  const filtres = [], filtresGte = []; let mode = 'select', valeurs = null, ordre = null, limite = null;
  const lignes = () => (BASE[table] || []).filter(l => filtres.every(([k, v]) => l[k] === v) && filtresGte.every(([k, v]) => String(l[k]) >= String(v)));
  const q = {
    select() { return q; }, eq(k, v) { filtres.push([k, v]); return q; }, gte(k, v) { filtresGte.push([k, v]); return q; },
    insert(v) { BASE.journal.push({ table, insert: v }); (BASE[table] = BASE[table] || []).push({ ...v }); return Promise.resolve({ data: null, error: null }); },
    order(k, o) { ordre = [k, o && o.ascending !== false]; return q; }, limit(n) { limite = n; return q; },
    update(v) { mode = 'update'; valeurs = v; return q; },
    upsert(v) { BASE.journal.push({ table, upsert: v }); const t = BASE[table] = BASE[table] || [];
      const i = t.findIndex(l => l.code === v.code && l.tel === v.tel && l.canal === v.canal); if (i >= 0) t[i] = { ...t[i], ...v }; else t.push(v);
      return Promise.resolve({ data: null, error: null }); },
    maybeSingle() { return Promise.resolve({ data: lignes()[0] || null, error: null }); },
    then(ok, ko) {
      let r;
      if (mode === 'update') { lignes().forEach(l => Object.assign(l, valeurs)); BASE.journal.push({ table, update: valeurs, filtres }); r = { data: null, error: null }; }
      else { let l = lignes(); if (ordre) l = l.slice().sort((a, b) => (a[ordre[0]] > b[ordre[0]] ? 1 : -1) * (ordre[1] ? 1 : -1)); if (limite) l = l.slice(0, limite); r = { data: l, error: null }; }
      return Promise.resolve(r).then(ok, ko);
    },
  };
  return q;
}
export function createClient() {
  return {
    from: (t) => requete(t),
    rpc: async (nom, args) => { BASE.journal.push({ rpc: nom, args }); const f = BASE._rpc[nom]; return f ? { data: await f(args), error: null } : { data: null, error: { message: 'rpc inconnue' } }; },
    auth: { getUser: async (j) => ({ data: { user: BASE._users[j] || null } }) },
  };
}
