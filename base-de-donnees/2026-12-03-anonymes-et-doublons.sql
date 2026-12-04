-- 03/12/2026 — appliqué à la main en production (bbncilovxzkcvlxvoqtg).
--
-- 1. LES COMPTES ANONYMES NE CRÉENT PLUS DE BOUTIQUE.
--    Audit sécurité du 02/12 : la connexion anonyme est ouverte dans
--    Supabase Auth, et un compte anonyme (sans numéro) pouvait créer des
--    boutiques à la chaîne. L'app ne crée jamais de compte anonyme. On ferme
--    la création seulement : les 3 boutiques « G » d'un ancien compte
--    anonyme de juillet (test du patron) restent lisibles et modifiables.
--    Le réglage « Allow anonymous sign-ins » est à décocher aussi dans le
--    tableau de bord (Authentication > Sign In / Providers) : l'outil n'y a
--    pas accès.
drop policy if exists ins_owner on public.boutiques;
create policy ins_owner on public.boutiques for insert to public
  with check (
    owner_id = (select auth.uid())
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

-- 2. LES DOUBLONS VIDES (fait le 03/12, à ne PAS rejouer).
--    21 copies vides nées du bug des envois croisés (corrigé en 24.82) :
--    même compte, même nom, aucun article, vente ni client. Chacune copiée
--    dans _sauvegarde_boutiques_supprimees (avec `_motif`) avant d'être
--    retirée ; dans chaque groupe on a gardé celle qui porte des données,
--    sinon la dernière synchronisée (celle du téléphone). 89 → 68 boutiques.
--    Les doublons restants (G, ETS KODJI, Gggg, Boko sini) ont tous des
--    données : on n'y touche pas.
