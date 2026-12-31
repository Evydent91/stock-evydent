-- =====================================================================
-- 043_inventaires_brouillons.sql — Bouton « Sauvegarder » de l'inventaire
-- Suppose : 001 à 042 déjà appliquées.
--  Une sauvegarde par personne et par emplacement : quantités comptées et motifs déjà choisis,
--  pour reprendre plus tard, y compris sur un autre appareil. Le stock ne change pas.
--  Chacun ne voit et ne modifie que ses propres sauvegardes.
-- Rejouable : oui. Non destructive.
-- =====================================================================
create table if not exists public.inventaires_brouillons (
  auteur      uuid        not null default auth.uid() references public.profils(id) on delete cascade,
  emplacement smallint    not null check (emplacement between 0 and 9),
  donnees     jsonb       not null default '{}'::jsonb,   -- { "<article_id>": "<quantité saisie>" }
  motifs      jsonb       not null default '{}'::jsonb,   -- { "<article_id>": "<motif>" }
  recap       boolean     not null default false,         -- comptage fini, motifs en cours
  maj         bigint      not null default 0,             -- heure de l'appareil (ms), pour comparer deux appareils
  modifie_le  timestamptz not null default now(),
  primary key (auteur, emplacement)
);
alter table public.inventaires_brouillons enable row level security;
revoke all on public.inventaires_brouillons from public, anon;
grant select, insert, update, delete on public.inventaires_brouillons to authenticated;

drop policy if exists inventaires_brouillons_perso on public.inventaires_brouillons;
create policy inventaires_brouillons_perso on public.inventaires_brouillons for all to authenticated
  using (auteur = auth.uid() and public.est_actif())
  with check (auteur = auth.uid() and public.est_actif());

create or replace function public.inventaires_brouillons_date() returns trigger
language plpgsql set search_path = public as $$
begin new.modifie_le := now(); return new; end $$;
drop trigger if exists inventaires_brouillons_date on public.inventaires_brouillons;
create trigger inventaires_brouillons_date before insert or update on public.inventaires_brouillons
  for each row execute function public.inventaires_brouillons_date();

insert into public.parametres(cle, valeur) values ('schema_version', '"043"')
  on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
