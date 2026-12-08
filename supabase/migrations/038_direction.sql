-- =====================================================================
-- 038_direction.sql — Evydent Direction : contrôle des plans de traitement et de la facturation
--                     des dentistes (site séparé /direction, prévu pour devenir un outil à part)
-- Suppose : 001 à 037 déjà appliquées (utilise seulement public.profils et auth.users).
-- Ce que fait cette migration :
--  1. Accès réservé : table direction_acces (comptes autorisés : direction = gère les accès et les réglages,
--     praticien = dentiste référent). Aucune politique sur direction_acces : fonctions seulement.
--  2. Tables du module, toutes préfixées direction_ (aucun lien avec les tables du stock, pour pouvoir
--     extraire l'outil plus tard sans rien déplacer) :
--       direction_praticiens       dentistes contrôlés (liste propre au module)
--       direction_dossiers         un dossier patient contrôlé (patient : 3 lettres du nom et du prénom
--                                  + date de naissance ; anomalies cochées + commentaires)
--       direction_comptes_rendus   présentation orale et mail du compte rendu (praticien + date de contrôle)
--       direction_parametres       réglages (signature du mail…)
--  3. Sécurité (RLS) : tout est lisible et modifiable seulement par les comptes de direction_acces
--     (et dont le profil Evydent est actif) ; praticiens et réglages modifiables par la direction seulement.
-- Rejouable : oui. Non destructive : rien n'est supprimé ni modifié dans les tables existantes.
-- À appliquer sur Evydent-Dev d'abord, puis sur Evydent-Prod après validation.
-- Après la migration, donner l'accès au premier compte (une fois, dans l'éditeur SQL, identifiant réel) :
--   insert into public.direction_acces (user_id, role)
--   select id, 'direction' from public.profils where identifiant = 'IDENTIFIANT'
--   on conflict (user_id) do update set role = excluded.role;
-- Les autres accès se donnent ensuite dans le site (Réglages › Accès).
-- =====================================================================

-- ---------- 1. Accès ----------
create table if not exists public.direction_acces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role    text not null default 'praticien' check (role in ('direction','praticien')),
  cree_le timestamptz not null default now()
);
alter table public.direction_acces enable row level security;

create or replace function public.direction_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.direction_acces a join public.profils p on p.id = a.user_id and p.actif
                 where a.user_id = auth.uid())
$$;
create or replace function public.direction_dirige() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.direction_acces a join public.profils p on p.id = a.user_id and p.actif
                 where a.user_id = auth.uid() and a.role = 'direction')
$$;
-- État pour l'écran d'accès : { acces, role }
create or replace function public.direction_etat() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when a.user_id is null or not coalesce(p.actif, false) then jsonb_build_object('acces', false)
    else jsonb_build_object('acces', true, 'role', a.role) end
  from (select 1) x left join public.direction_acces a on a.user_id = auth.uid()
  left join public.profils p on p.id = a.user_id
$$;
-- Comptes Evydent actifs et leur accès (direction seulement)
create or replace function public.direction_comptes() returns table (id uuid, nom text, identifiant text, acces text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nom, p.identifiant, a.role from public.profils p left join public.direction_acces a on a.user_id = p.id
  where public.direction_dirige() and p.actif order by (a.role is null), p.nom
$$;
create or replace function public.direction_donner_acces(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.direction_dirige() then raise exception 'Réservé à la direction'; end if;
  if p_role not in ('direction','praticien') then raise exception 'Rôle inconnu'; end if;
  if p_user = auth.uid() and p_role <> 'direction' then raise exception 'Vous ne pouvez pas retirer vos propres droits'; end if;
  if not exists (select 1 from public.profils where id = p_user and actif) then raise exception 'Compte introuvable ou désactivé'; end if;
  insert into public.direction_acces (user_id, role) values (p_user, p_role)
    on conflict (user_id) do update set role = excluded.role;
end $$;
create or replace function public.direction_retirer_acces(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.direction_dirige() then raise exception 'Réservé à la direction'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas retirer votre propre accès'; end if;
  delete from public.direction_acces where user_id = p_user;
end $$;
revoke all on function public.direction_ok() from public, anon;
revoke all on function public.direction_dirige() from public, anon;
revoke all on function public.direction_etat() from public, anon;
revoke all on function public.direction_comptes() from public, anon;
revoke all on function public.direction_donner_acces(uuid, text) from public, anon;
revoke all on function public.direction_retirer_acces(uuid) from public, anon;
grant execute on function public.direction_ok() to authenticated;
grant execute on function public.direction_dirige() to authenticated;
grant execute on function public.direction_etat() to authenticated;
grant execute on function public.direction_comptes() to authenticated;
grant execute on function public.direction_donner_acces(uuid, text) to authenticated;
grant execute on function public.direction_retirer_acces(uuid) to authenticated;

-- ---------- 2. Tables ----------
create table if not exists public.direction_praticiens (
  id      bigint generated always as identity primary key,
  nom     text not null unique check (char_length(trim(nom)) between 2 and 80),
  actif   boolean not null default true,
  ordre   smallint not null default 0,
  cree_le timestamptz not null default now()
);
insert into public.direction_praticiens (nom, ordre) values
  ('Dr Jeremy Djian', 1), ('Dr Jordan Dray', 2), ('Dr Joao Mateus', 3), ('Dr Eyal Maarek', 4),
  ('Dr Bruno Santos', 5), ('Dr Angela Basilio', 6), ('Dr Johanna Partouche', 7), ('Dr Sacha Ayache', 8)
on conflict (nom) do nothing;

create table if not exists public.direction_dossiers (
  id            bigint generated always as identity primary key,
  praticien_id  bigint not null references public.direction_praticiens(id),
  date_visite   date not null,
  date_actes    date,
  date_controle date,                       -- vide = pas encore contrôlé
  nom3          text not null check (char_length(nom3) between 1 and 3),
  prenom3       text check (prenom3 is null or char_length(prenom3) <= 3),
  naissance     date,
  motif         text check (motif is null or char_length(motif) <= 120),
  anomalies     text[] not null default '{}', -- codes des points cochés (pre, per, post, devis, consent, prov, plan, fact, dep, surf, adr, obs, bilan, fnr, rnf, bu, autre)
  commentaires  jsonb not null default '{}'::jsonb, -- précisions par code (plan, fact, fnr, rnf, autre)
  commentaire   text check (commentaire is null or char_length(commentaire) <= 2000),
  source        text not null default 'manuel' check (source in ('manuel','doctolib','tableau')),
  cree_par      uuid default auth.uid() references auth.users(id) on delete set null,
  cree_le       timestamptz not null default now(),
  modifie_le    timestamptz not null default now()
);
create index if not exists direction_dossiers_prat_ctl on public.direction_dossiers (praticien_id, date_controle);
create index if not exists direction_dossiers_prat_vis on public.direction_dossiers (praticien_id, date_visite);

create or replace function public.direction_modifie() returns trigger
language plpgsql set search_path = public as $$ begin new.modifie_le = now(); return new; end $$;
drop trigger if exists direction_dossiers_modifie on public.direction_dossiers;
create trigger direction_dossiers_modifie before update on public.direction_dossiers
  for each row execute function public.direction_modifie();

create table if not exists public.direction_comptes_rendus (
  praticien_id  bigint not null references public.direction_praticiens(id),
  date_controle date not null,
  presente_le   timestamptz,
  mail_le       timestamptz,
  par           uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (praticien_id, date_controle)
);

create table if not exists public.direction_parametres (
  cle    text primary key,
  valeur jsonb
);
insert into public.direction_parametres (cle, valeur) values ('signature', '"Docteur Jeremy Djian"')
  on conflict (cle) do nothing;

-- ---------- 3. Sécurité ----------
alter table public.direction_praticiens enable row level security;
alter table public.direction_dossiers enable row level security;
alter table public.direction_comptes_rendus enable row level security;
alter table public.direction_parametres enable row level security;

drop policy if exists dr_lire on public.direction_praticiens;
create policy dr_lire on public.direction_praticiens for select to authenticated using (public.direction_ok());
drop policy if exists dr_ecrire on public.direction_praticiens;
create policy dr_ecrire on public.direction_praticiens for all to authenticated
  using (public.direction_dirige()) with check (public.direction_dirige());

drop policy if exists dr_tout on public.direction_dossiers;
create policy dr_tout on public.direction_dossiers for all to authenticated
  using (public.direction_ok()) with check (public.direction_ok());

drop policy if exists dr_tout on public.direction_comptes_rendus;
create policy dr_tout on public.direction_comptes_rendus for all to authenticated
  using (public.direction_ok()) with check (public.direction_ok());

drop policy if exists dr_lire on public.direction_parametres;
create policy dr_lire on public.direction_parametres for select to authenticated using (public.direction_ok());
drop policy if exists dr_ecrire on public.direction_parametres;
create policy dr_ecrire on public.direction_parametres for all to authenticated
  using (public.direction_dirige()) with check (public.direction_dirige());

revoke all on public.direction_acces from anon, authenticated;
revoke all on public.direction_praticiens, public.direction_dossiers, public.direction_comptes_rendus, public.direction_parametres from anon;
grant select, insert, update, delete on public.direction_praticiens, public.direction_dossiers, public.direction_comptes_rendus, public.direction_parametres to authenticated;

insert into public.parametres(cle, valeur) values ('schema_version', '"038"')
  on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
