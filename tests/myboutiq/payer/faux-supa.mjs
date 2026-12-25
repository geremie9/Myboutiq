// Juste ce que `payer` demande à Supabase.
export function createClient() {
  const W = globalThis.__W;
  return {
    auth: { getUser: async j => ({ data: { user: W.users[j] ? { id: W.users[j] } : null } }) },
    rpc: async (n, a) => { W.rpc.push([n, a]); return { data: W.repRpc(n, a), error: null }; },
    from(t) {
      const f = []; let val = null;
      const q = { select: () => q, eq: (k, v) => { f.push([k, v]); return q; }, update: o => { val = o; return q; },
        maybeSingle: async () => ({ data: trouve()[0] || null, error: null }),
        then: (ok) => { if (val) trouve().forEach(r => Object.assign(r, val)); ok({ data: trouve(), error: null }); } };
      const trouve = () => (t === 'app_admins' ? W.admins.map(user_id => ({ user_id })) : Object.values(W.paie)).filter(r => f.every(([k, v]) => r[k] === v));
      return q;
    },
  };
}
