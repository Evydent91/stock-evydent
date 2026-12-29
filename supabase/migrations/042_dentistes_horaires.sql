-- =====================================================================
-- 042_dentistes_horaires.sql — Heures habituelles des dentistes
-- Suppose : 001 à 041 déjà appliquées.
--  1. dentistes.horaires : { "1": { "ad": "09:00", "af": "13:00", "pd": "14:00", "pf": "19:00" }, … } (1 = lundi … 5 = vendredi).
--     Vide = heures non renseignées (la personne placée avec ce dentiste garde les siennes).
--  2. mon_planning_donnees : renvoie aussi ces heures, et pour les collègues les jours « joker » et l'heure
--     d'arrivée selon le dentiste, pour que « Mon planning » du téléphone calcule comme l'ordinateur.
-- Rejouable : oui. Non destructive.
-- =====================================================================
alter table public.dentistes add column if not exists horaires jsonb not null default '{}'::jsonb;

create or replace function public.mon_planning_donnees(p_de date, p_a date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_moi bigint;
begin
  select id into v_moi from public.equipe where profil_id = auth.uid() and actif limit 1;
  if v_moi is null then raise exception 'Pas de fiche dans l’équipe'; end if;
  if not (public.est_gestion() or (public.est_actif() and public.planning_visible())) then raise exception 'Planning non affiché'; end if;
  if p_a < p_de or p_a - p_de > 400 then raise exception 'Période invalide'; end if;
  return jsonb_build_object(
    'moi', v_moi,
    'equipe', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'type', e.type, 'statut', e.statut, 'actif', e.actif, 'ordre', e.ordre, 'trame', e.trame, 'offs', e.offs,
        'regles', case when e.id = v_moi then e.regles else jsonb_strip_nulls(jsonb_build_object('repli', e.regles->'repli', 'joker', e.regles->'joker', 'hdent', e.regles->'hdent')) end))
      from public.equipe e where e.actif), '[]'::jsonb),
    'trames', coalesce((select jsonb_agg(jsonb_build_object('equipe_id', t.equipe_id, 'depuis', t.depuis, 'trame', t.trame) order by t.depuis)
      from public.equipe_trames t join public.equipe e on e.id = t.equipe_id and e.actif), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'equipe_id', p.equipe_id, 'jour', p.jour, 'demi', p.demi,
        'aff', case when p.equipe_id <> v_moi and p.aff in ('ARRET', 'FORMATION', 'ECOLE') then 'CP' else p.aff end,
        'debut', p.debut, 'fin', p.fin, 'heures', case when p.equipe_id = v_moi then p.heures end, 'modifie_le', p.modifie_le))
      from public.planning p where p.jour between p_de and p_a), '[]'::jsonb),
    'conges', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'equipe_id', c.equipe_id, 'dentiste_id', c.dentiste_id, 'du', c.du, 'au', c.au, 'statut', c.statut,
        'type', case when c.equipe_id = v_moi then c.type else 'CP' end, 'traite_le', c.traite_le, 'cree_le', c.cree_le))
      from public.conges c where c.statut = 'accepte' and c.au >= p_de and c.du <= p_a), '[]'::jsonb),
    'dentistes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', d.id, 'prenom', d.prenom, 'actif', d.actif, 'jours', d.jours, 'ordre', d.ordre, 'extra', d.extra,
        'horaires', d.horaires, 'present_du', d.present_du, 'present_au', d.present_au) order by d.ordre)
      from public.dentistes d), '[]'::jsonb)
  );
end $$;
revoke all on function public.mon_planning_donnees(date, date) from public, anon;
grant execute on function public.mon_planning_donnees(date, date) to authenticated;

insert into public.parametres(cle, valeur) values ('schema_version', '"042"')
  on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
