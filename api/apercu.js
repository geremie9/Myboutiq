// ⭐ 25.42 — L'APERÇU DU LIEN DE LA VITRINE (le patron, 27/12 : « oui, prépare-le »).
// Quand un commerçant colle myboutiq.online/b/<slug> dans WhatsApp (un groupe,
// son statut), WhatsApp lit la page SANS lancer son JavaScript : il voyait
// donc « Ma boutique sur MyBoutiQ » et la même image pour tout le monde.
// Ici, et seulement pour les robots d'aperçu (WhatsApp, Facebook, Telegram…,
// voir la règle « has » de vercel.json), on écrit le NOM de la boutique, ses
// premiers articles et une de ses photos. Les clients, eux, ne passent jamais
// par ici : ils reçoivent boutique.html comme avant.
// ⚠️ Données publiques seulement (vitrine_lire : ni prix d'achat, ni code, ni
// quantités), tout échappé avant d'aller dans le HTML, photos filtrées comme
// imgSure(). Au moindre souci : l'aperçu général d'avant, jamais une erreur.
const SUPA = 'https://bbncilovxzkcvlxvoqtg.supabase.co';
const KEY = 'sb_publishable_ioKcc8BWl0W5jXm4sJM1DA_KEi2ySXQ';
const SITE = 'https://myboutiq.online';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function imgSure(u) {
  u = String(u == null ? '' : u).trim();
  if (/^https:\/\/bbncilovxzkcvlxvoqtg\.supabase\.co\/storage\/[A-Za-z0-9_\/.%-]+$/.test(u)) return u;
  if (/^\/?(photos-off|photos)\/[A-Za-z0-9_\/.%-]+\.(jpg|jpeg|png|webp)$/i.test(u)) return SITE + '/' + u.replace(/^\//, '');
  return null;
}
function page(o) {
  return '<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(o.titre) + '</title>'
    + '<meta name="description" content="' + esc(o.desc) + '">'
    + '<meta property="og:type" content="website">'
    + '<meta property="og:site_name" content="MyBoutiQ">'
    + '<meta property="og:title" content="' + esc(o.titre) + '">'
    + '<meta property="og:description" content="' + esc(o.desc) + '">'
    + '<meta property="og:url" content="' + esc(o.url) + '">'
    + '<meta property="og:image" content="' + esc(o.img) + '">'
    + '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
    + '<meta name="twitter:card" content="summary_large_image">'
    + '<link rel="canonical" href="' + esc(o.url) + '">'
    + '</head><body style="font-family:system-ui,sans-serif;text-align:center;padding:30px 16px">'
    + '<img src="' + esc(o.img) + '" alt="" style="max-width:260px;width:100%;border-radius:16px">'
    + '<h1 style="font-size:24px">' + esc(o.titre) + '</h1><p>' + esc(o.desc) + '</p>'
    + '<p><a href="' + esc(o.url) + '">Voir la boutique</a></p></body></html>';
}
module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || '').toLowerCase();
  const url = SITE + '/b/' + slug;
  const general = {
    titre: 'Ma boutique sur MyBoutiQ',
    desc: '👉 Touchez l\'article que vous voulez pour commander sur WhatsApp.',
    img: SITE + '/partage.jpg', url: /^[a-z0-9-]{6,60}$/.test(slug) ? url : SITE
  };
  let o = general;
  if (/^[a-z0-9-]{6,60}$/.test(slug)) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(SUPA + '/rest/v1/rpc/vitrine_lire', {
        method: 'POST', signal: ctl.signal,
        headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_slug: slug })
      });
      clearTimeout(t);
      const v = r.ok ? await r.json() : null;
      if (v && typeof v === 'object' && Array.isArray(v.articles)) {
        const nom = String(v.nom || '').trim() || 'La boutique';
        const arts = v.articles.filter(a => a && a.nm);
        let img = null;
        for (const a of arts) {
          img = imgSure(a.img) || ((a.vr || []).map(s => imgSure(s && s.img)).find(Boolean) || null);
          if (img) break;
        }
        const noms = arts.slice(0, 5).map(a => a.nm).join(', ');
        o = {
          titre: nom + ' — articles et prix',
          // Le patron, 27/12 : « avec la mention touche l'article que tu veux pour commander ».
          // Elle passe en premier : WhatsApp coupe la description après deux lignes.
          desc: '👉 Touchez l\'article que vous voulez pour commander.' + (noms ? ' ' + noms + (arts.length > 5 ? '…' : '.') : ''),
          // L'affiche dessinée (api/affiche.js) : le nom, la mention, quatre articles.
          img: SITE + '/api/affiche?slug=' + slug, url
        };
      }
    } catch (e) { o = general; }
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
  res.status(200).send(page(o));
};
