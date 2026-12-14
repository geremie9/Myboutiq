// t391 — CE QUE LA PAGE DE CONFIDENTIALITÉ PROMET, LE SERVEUR LE FAIT (04/12/2026).
// En relisant toute la base pour le dossier d'audit, trois promesses de
// politique-confidentialite.html n'étaient pas tenues : « aucune copie
// n'est conservée » (la sauvegarde de nuit gardait la dernière copie pour
// toujours), « photos effacées » (aucune règle ne permettait à la caisse
// de les effacer — échec muet), « votre boutique et votre compte » (le
// compte restait). Corrigé côté serveur (base-de-donnees/2026-12-04-…).
// Ce banc ne peut pas joindre le serveur : il garde la page, le SQL et la
// caisse d'accord entre eux.
import fs from 'node:fs';
import path from 'node:path';
import { compteur, RACINE } from './lib.mjs';
const { t, fin } = compteur('t391');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
const page = lire('politique-confidentialite.html').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const sql = lire('base-de-donnees/2026-12-04-abonnement-et-suppression.sql');
const html = lire('index.html');

// ── La page dit ce que fait le serveur ──
t(/copie de chaque boutique est prise et gardée 60 jours/.test(page), 'la page annonce les copies de secours de 60 jours');
t(/copies de secours, et votre compte s'il n'a plus d'autre boutique/.test(page), 'la suppression emporte les copies de secours et le compte : la page le dit');
t(/Europe \(Irlande\)/.test(page), 'la page dit où sont les serveurs');
// 25.19 — Depuis la migration du 13/12 (2026-12-13-code-equipe-sans-clair.sql),
// le code équipe n'est plus gardé en clair : la page ne doit plus promettre de le rappeler.
t(/jamais gardé lisible/.test(page) && /plus aucune copie en clair/.test(page) && !/Seul le compte du patron peut la lire/.test(page), 'le PIN du patron et le code équipe (empreintes, plus de copie en clair) sont décrits tels qu\'ils sont');
t(/Kodji Geremie/.test(page) && /Vercel Web Analytics/.test(page) && /ne pose aucun cookie/.test(page), 'la page dit qui est responsable, et la mesure des visites du site');
t(/au moins 5 commerçants différents/.test(page), 'les prix indicatifs sont expliqués (médiane, 5 commerçants au moins)');
t(!/contrôles d'accès, et n'est jamais transmis/.test(page), 'l\'ancienne phrase vague sur le PIN est partie');

// ── Le SQL tient la promesse ──
const supprimer = (sql.match(/FUNCTION public\.supprimer_ma_boutique[\s\S]*?\$function\$;/) || [''])[0];
t(/delete from public\.sauvegardes_boutiques where code = p_code/.test(supprimer), 'supprimer_ma_boutique efface les sauvegardes de nuit');
t(/delete from auth\.users where id = v_row\.owner_id/.test(supprimer) && /app_admins/.test(supprimer), 'et le compte, jamais celui d\'un exploitant');
t(/exception when others then null/.test(supprimer), 'un échec sur le compte n\'empêche jamais la suppression de la boutique');
t(/interval '30 days'[\s\S]*not exists \(select 1 from public\.boutiques b where b\.code = s\.code\)/.test(sql), 'les copies d\'une boutique disparue partent à 30 jours');
t(/patron_voit_ses_photos[\s\S]*for select/.test(sql) && /patron_efface_ses_photos[\s\S]*for delete/.test(sql), 'les deux règles storage (voir ET effacer) sont là — sans SELECT, rien ne s\'efface');
t(/new\.abonne_jusqu := old\.abonne_jusqu/.test(sql) && /revoke execute on function public\._proteger_colonnes_exploitant/.test(sql), 'l\'abonnement est figé pour le patron, et la fonction n\'est pas appelable');

// ── La caisse efface les photos AVANT la boutique ──
// La règle patron_efface_ses_photos reconnaît le patron par SA boutique :
// une fois la boutique supprimée, plus aucune photo ne peut l'être.
const corps = (html.match(/async function confirmerSupprBoutique\(\)\{[\s\S]*?\n\}/) || [''])[0];
const iPhotos = corps.indexOf("storage.from('APP').remove"), iRpc = corps.indexOf("rpc('supprimer_ma_boutique'");
t(iPhotos > 0 && iRpc > 0 && iPhotos < iRpc, 'la caisse efface les photos avant de supprimer la boutique');
t(/products\/'\+\(DB\.cfg\.code/.test(html), 'les photos sont nommées products/<code>-… : c\'est ce que la règle reconnaît');

// ── MyVendeur (04/12/2026) : la page et le serveur disent la même chose ──
const purge = lire('base-de-donnees/2026-12-04-agent-purge.sql');
t(/effacée de nos serveurs 90 jours après son dernier message/.test(page) && /agent_conversations where maj_le < now\(\) - interval '90 days'/.test(purge), 'MyVendeur : 90 jours pour une conversation, sur la page ET dans la purge de nuit');
t(/effacé dans la nuit qui suit/.test(page) && /not exists \(select 1 from public\.boutiques/.test(purge) && /cron\.schedule\('agent-purge'/.test(purge), 'boutique supprimée : MyVendeur effacé dans la nuit (purge planifiée)');
t(/Meta/.test(page) && /Anthropic/.test(page) && /Groq/.test(page) && /États-Unis/.test(page), 'les trois services qui traitent les messages sont nommés, et où');
const agent = ['index.ts', 'whatsapp.js', 'transcrire.js'].map(f => lire('supabase/functions/agent/' + f)).join('\n');
t(/api\.groq\.com/.test(agent) && /graph\.facebook\.com/.test(agent) && !/openai\.com|googleapis\.com\/v1beta|mistral\.ai/.test(agent), 'et l\'agent n\'en appelle pas d\'autre que ceux que la page nomme');

fin();
