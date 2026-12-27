// ⭐ L'AFFICHE DE LA VITRINE DANS WHATSAPP (le patron, 27/12 : « qu'à l'intérieur
// de WhatsApp, sans quitter WhatsApp, quelqu'un voie la boutique, et clique »).
// Une image 1200 × 630 dessinée à la volée : le nom de la boutique, « Touchez
// l'article que vous voulez pour commander », et quatre de ses articles avec
// photo et prix. WhatsApp la montre en GRAND dans le groupe ou la conversation ;
// un toucher ouvre la vitrine. Données publiques seulement (vitrine_lire).
// Au moindre souci : l'image générale (partage.jpg), jamais une erreur.
import { ImageResponse } from '@vercel/og';
// ⚠️ Pas en « edge » : la fonction pèse 1,26 Mo et la limite y est de 1 Mo.
const SUPA = 'https://bbncilovxzkcvlxvoqtg.supabase.co';
const KEY = 'sb_publishable_ioKcc8BWl0W5jXm4sJM1DA_KEi2ySXQ';
const SITE = 'https://myboutiq.online';
function imgSure(u) {
  u = String(u == null ? '' : u).trim();
  if (/^https:\/\/bbncilovxzkcvlxvoqtg\.supabase\.co\/storage\/[A-Za-z0-9_\/.%-]+\.(jpg|jpeg|png)$/i.test(u)) return u;
  if (/^\/?(photos-off|photos)\/[A-Za-z0-9_\/.%-]+\.(jpg|jpeg|png)$/i.test(u)) return SITE + '/' + u.replace(/^\//, '');
  return null;
}
const argent = (n, sym) => { const s = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return /^(\$|US\$|£|₦)$/.test(sym) ? sym + ' ' + s : s + ' ' + sym; };
const el = (type, style, children) => ({ type, props: { style, children } });
const img = (src, style) => ({ type: 'img', props: { src, style } });
export async function GET(req) {
  const slug = (new URL(req.url).searchParams.get('slug') || '').toLowerCase();
  const repli = () => Response.redirect(SITE + '/partage.jpg', 302);
  if (!/^[a-z0-9-]{6,60}$/.test(slug)) return repli();
  try {
    const r = await fetch(SUPA + '/rest/v1/rpc/vitrine_lire', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug })
    });
    const v = r.ok ? await r.json() : null;
    if (!v || !Array.isArray(v.articles)) return repli();
    const sym = String(v.sym || 'F').slice(0, 6);
    const nom = String(v.nom || '').trim().slice(0, 40) || 'Ma boutique';
    // Les articles avec photo d'abord : l'affiche doit donner envie.
    const arts = v.articles.filter(a => a && a.nm).map(a => {
      const vr = (a.vr || []).filter(Boolean);
      const photo = imgSure(a.img) || vr.map(s => imgSure(s.img)).find(Boolean) || null;
      let px = a.px || 0; vr.forEach(s => { if (s.px && (!px || s.px < px)) px = s.px; });
      return { nm: String(a.nm).slice(0, 22), photo, px, dp: !a.px && vr.length > 1, um: a.um || '' };
    });
    const choix = arts.filter(a => a.photo).concat(arts.filter(a => !a.photo)).slice(0, 4);
    const carte = a => el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', width: 235, height: 238, background: '#fff', borderRadius: 24, padding: 12, boxShadow: '0 6px 18px rgba(0,0,0,.25)' }, [
      a.photo ? img(a.photo, { width: 124, height: 124, objectFit: 'cover', borderRadius: 18 })
        : el('div', { display: 'flex', width: 124, height: 124, borderRadius: 18, background: '#EDE9F6', color: '#9C90C0', fontSize: 70, fontWeight: 700, alignItems: 'center', justifyContent: 'center' }, a.nm.charAt(0).toUpperCase()),
      el('div', { display: 'flex', marginTop: 8, fontSize: 24, fontWeight: 700, color: '#1A1A2E' }, a.nm),
      a.px ? (() => { const t = (a.dp ? 'à partir de ' : '') + argent(a.px, sym) + (a.um ? ' / ' + a.um : ''); return el('div', { display: 'flex', marginTop: 4, fontSize: t.length > 17 ? 20 : 26, fontWeight: 800, color: '#341764' }, t); })() : el('div', { display: 'flex' }, '')
    ]);
    // Deux rangées de deux, posées à la main : le dessin ne sait pas bien faire passer à la ligne.
    const rangee = l => el('div', { display: 'flex', flexDirection: 'row', justifyContent: 'center', marginTop: 8, marginBottom: 8 }, l.map(a => el('div', { display: 'flex', marginLeft: 8, marginRight: 8 }, [carte(a)])));
    const grille = el('div', { display: 'flex', flexDirection: 'column', width: 510, justifyContent: 'center' }, [rangee(choix.slice(0, 2))].concat(choix.length > 2 ? [rangee(choix.slice(2, 4))] : []));
    const gauche = el('div', { display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 560, paddingRight: 20 }, [
      el('div', { display: 'flex', fontSize: 30, fontWeight: 700, color: '#F5A623' }, 'Ma boutique en ligne'),
      el('div', { display: 'flex', fontSize: nom.length > 18 ? 60 : 84, fontWeight: 800, color: '#fff', lineHeight: 1.05, marginTop: 8 }, nom),
      el('div', { display: 'flex', fontSize: 30, color: '#E9E2FF', marginTop: 18 }, (arts.length || 0) + ' articles avec leurs prix'),
      el('div', { display: 'flex', marginTop: 34, background: '#25D366', color: '#fff', fontSize: 34, fontWeight: 800, borderRadius: 22, padding: '18px 26px', lineHeight: 1.2 }, 'Touchez l\u2019article que vous voulez pour commander'),
      el('div', { display: 'flex', fontSize: 24, color: '#BFB3E6', marginTop: 26 }, 'myboutiq.online')
    ]);
    return new ImageResponse(
      el('div', { display: 'flex', width: 1200, height: 630, padding: '30px 40px', background: 'linear-gradient(135deg,#200E4E 0%,#341764 55%,#57216B 100%)', alignItems: 'center' }, [gauche, grille]),
      { width: 1200, height: 630, headers: { 'Cache-Control': 'public, max-age=0, s-maxage=1800, stale-while-revalidate=86400' } }
    );
  } catch (e) { return repli(); }
}
