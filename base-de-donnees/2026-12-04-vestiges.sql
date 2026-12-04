-- 2026-12-04 — Audit O5 : les quatre fonctions vestiges sont supprimées.
--
-- Pourquoi : chacune est un objet de plus à auditer, et deux d'entre elles
-- seraient dangereuses si un droit revenait par erreur (Supabase accorde
-- l'exécution par défaut à anon et authenticated) :
--   · obtenir_boutique_par_code   lit une boutique sur son seul code ;
--   · sauvegarder_boutique_par_code   l'écrase sur son seul code ;
--   · rejoindre_boutique          lit l'ancienne colonne `pin` en clair et
--                                 les anciennes tables utilisateurs / acces_boutique ;
--   · obtenir_catalogue_regional  montre les articles et photos des AUTRES
--                                 boutiques (l'app 24.93 ne l'appelle plus).
--
-- Vérifié avant (production, 04/12/2026) :
--   · aucune n'était exécutable par anon ni authenticated (service_role seul) ;
--   · aucune fonction SQL, tâche pg_cron ni vue ne les appelle ;
--   · aucune fonction du dossier supabase/functions ne les nomme ;
--   · dans l'app, seul l'appel mort à obtenir_catalogue_regional restait ;
--     il est retiré en 24.93 (banc t396). Les téléphones pas encore mis à
--     jour recevaient déjà un refus ; ils reçoivent maintenant « fonction
--     inconnue », que l'app traite de la même façon (« Erreur de recherche »).
--
-- Joué d'abord sur la base d'essai (kjjfmkobvuqwnfmhsbrq), puis en production.

drop function if exists public.obtenir_boutique_par_code(text);
drop function if exists public.sauvegarder_boutique_par_code(text, jsonb);
drop function if exists public.rejoindre_boutique(text, text);
drop function if exists public.obtenir_catalogue_regional(text, text, text, integer);

-- ── Pour les remettre (copie exacte lue en production le 04/12/2026) ──────
-- Ne les remettre qu'avec, juste après :
--   revoke execute on function … from public, anon, authenticated;
/*
CREATE OR REPLACE FUNCTION public.obtenir_boutique_par_code(p_code text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT data FROM public.boutiques WHERE code = p_code AND actif = true LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.obtenir_catalogue_regional(p_secteur text, p_region text, p_exclude_code text, p_limit integer DEFAULT 60)
 RETURNS TABLE(nom text, articles jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select b.nom,
    (select jsonb_agg(jsonb_build_object('nm',a->>'nm','e',a->>'e','img',a->>'img','cat',a->>'cat'))
     from jsonb_array_elements(coalesce(b.data->'articles','[]'::jsonb)) a
     where a->>'img' is not null and a->>'img' <> ''
       and a->>'nm' is not null
       and length(trim(a->>'nm')) >= 2
       -- ni nom de fichier, ni « À nommer »
       and lower(a->>'nm') !~ '^(img|image|photo|pic|dsc|screenshot|capture|whatsapp)[-_ ]?[0-9]{3,}'
       and lower(a->>'nm') !~ '^(à nommer|a nommer|name me|article )[0-9 ]*$'
    ) as articles
  from public.boutiques b
  where b.code <> p_exclude_code
    and b.actif = true
    and (p_secteur is null or b.secteur = p_secteur)
    and (p_region is null or b.region = p_region)
  limit p_limit;
$function$;

CREATE OR REPLACE FUNCTION public.rejoindre_boutique(p_code text, p_pin text)
 RETURNS TABLE(boutique_id uuid, role text, utilisateur_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_boutique public.boutiques%ROWTYPE;
  v_user public.utilisateurs%ROWTYPE;
BEGIN
  SELECT * INTO v_boutique FROM public.boutiques b WHERE b.code = p_code AND b.actif = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Code boutique invalide';
  END IF;

  -- PIN patron ?
  IF v_boutique.pin = p_pin THEN
    INSERT INTO public.acces_boutique(user_id, boutique_id, role)
    VALUES ((select auth.uid()), v_boutique.id, 'patron')
    ON CONFLICT (user_id, boutique_id) DO UPDATE SET role = 'patron';
    RETURN QUERY SELECT v_boutique.id, 'patron'::text, NULL::uuid;
    RETURN;
  END IF;

  -- PIN vendeur ?
  SELECT * INTO v_user FROM public.utilisateurs u
    WHERE u.boutique_id = v_boutique.id AND u.pin = p_pin AND u.actif = true;
  IF FOUND THEN
    INSERT INTO public.acces_boutique(user_id, boutique_id, utilisateur_id, role)
    VALUES ((select auth.uid()), v_boutique.id, v_user.id, 'vendeur')
    ON CONFLICT (user_id, boutique_id) DO UPDATE SET role = 'vendeur', utilisateur_id = v_user.id;
    RETURN QUERY SELECT v_boutique.id, 'vendeur'::text, v_user.id;
    RETURN;
  END IF;

  RAISE EXCEPTION 'PIN incorrect';
END;
$function$;

CREATE OR REPLACE FUNCTION public.sauvegarder_boutique_par_code(p_code text, p_data jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_boutique public.boutiques%ROWTYPE;
  v_anciens_articles int;
  v_nouveaux_articles int;
  v_anciennes_ventes int;
  v_nouvelles_ventes int;
BEGIN
  SELECT * INTO v_boutique FROM public.boutiques WHERE code = p_code AND actif = true LIMIT 1;
  IF v_boutique.id IS NULL THEN RETURN false; END IF;

  -- Protection anti-destruction : on refuse une sauvegarde qui ferait
  -- "disparaitre" brutalement des articles ou des ventes deja enregistres.
  -- (une sauvegarde legitime ne perd jamais l'historique des ventes)
  v_anciens_articles := jsonb_array_length(COALESCE(v_boutique.data->'articles','[]'::jsonb));
  v_nouveaux_articles := jsonb_array_length(COALESCE(p_data->'articles','[]'::jsonb));
  v_anciennes_ventes := jsonb_array_length(COALESCE(v_boutique.data->'ventes','[]'::jsonb));
  v_nouvelles_ventes := jsonb_array_length(COALESCE(p_data->'ventes','[]'::jsonb));

  -- Si l'ancienne boutique avait des donnees et que la nouvelle version
  -- arrive quasiment vide, c'est suspect (ecrasement malveillant / bug) -> refus.
  IF (v_anciennes_ventes > 3 AND v_nouvelles_ventes = 0)
     OR (v_anciens_articles > 3 AND v_nouveaux_articles = 0) THEN
    RAISE EXCEPTION 'Sauvegarde refusee : perte de donnees detectee (securite)';
  END IF;

  UPDATE public.boutiques SET data = p_data, updated_at = now() WHERE id = v_boutique.id;
  RETURN true;
END;
$function$;
*/
