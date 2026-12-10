-- 039 : numéro RPPS des dentistes et de l'équipe (assistantes et assistants dentaires)
--   rpps : 11 chiffres, vide si non renseigné ou non concerné
-- À lancer dans l'éditeur SQL de Supabase : d'abord sur Evydent-Dev, puis sur Evydent-Prod à la validation.

alter table public.dentistes add column if not exists rpps text;
alter table public.equipe    add column if not exists rpps text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'dentistes_rpps_11') then
    alter table public.dentistes add constraint dentistes_rpps_11 check (rpps is null or rpps ~ '^[0-9]{11}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'equipe_rpps_11') then
    alter table public.equipe add constraint equipe_rpps_11 check (rpps is null or rpps ~ '^[0-9]{11}$');
  end if;
end $$;

insert into public.parametres(cle, valeur) values ('schema_version', '"039"')
  on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
