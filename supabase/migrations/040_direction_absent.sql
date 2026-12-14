-- =====================================================================
-- 040_direction_absent.sql — Evydent Direction : patient non venu + heure d'arrivée Doctolib
-- Suppose : 038_direction.sql déjà appliquée.
-- Ce que fait cette migration :
--  1. direction_dossiers.absent : le patient était sur l'agenda mais ne s'est pas présenté.
--     Un dossier « non venu » n'est compté ni dans les taux, ni dans le compte rendu, ni dans le suivi.
--  2. direction_dossiers.arrivee : heure d'arrivée relevée dans la liste Doctolib (colonne « Arrivé à »),
--     vide si Doctolib n'en indique pas (le site signale alors « arrivée non notée »).
-- Rejouable : oui. Non destructive : deux colonnes ajoutées, rien n'est supprimé ni modifié.
-- =====================================================================
alter table public.direction_dossiers add column if not exists absent boolean not null default false;
alter table public.direction_dossiers add column if not exists arrivee text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'direction_dossiers_arrivee_check') then
    alter table public.direction_dossiers add constraint direction_dossiers_arrivee_check
      check (arrivee is null or arrivee ~ '^[0-9]{2}:[0-9]{2}$');
  end if;
end $$;

insert into public.parametres(cle, valeur) values ('schema_version', '"040"')
  on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
