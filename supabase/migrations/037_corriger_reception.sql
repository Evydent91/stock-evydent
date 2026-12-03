-- =====================================================================
-- 037_corriger_reception.sql — Corriger la quantité reçue d'une ligne de commande
-- Suppose : 001 à 036 déjà appliquées.
-- Ce que fait cette migration :
--  1. corriger_reception(ligne, total) : on indique le total réellement reçu pour la ligne.
--     Plus que l'actuel : la différence est réceptionnée (comme recevoir_commande).
--     Moins : la différence sort de la réserve, sur les réceptions les plus récentes de la ligne
--     (mouvement « annulation » relié à la réception corrigée, motif « Correction de réception »),
--     le coût moyen est recalculé, la ligne repasse en reliquat si besoin.
--  2. annuler_reception tient compte d'une correction déjà faite sur la même réception
--     (on ne retire jamais deux fois la même quantité).
--  3. commande_lignes.rupture : quantité en rupture chez le fournisseur (lue sur la facture, ex. Megadental
--     « lignes en rupture provisoire »). Elle reste attendue ; « Tout reçu » ne la réceptionne pas.
--     Elle diminue toute seule quand ce qui reste à recevoir devient plus petit (déclencheur).
-- Rejouable : oui. Non destructive.
-- =====================================================================

alter table public.commande_lignes add column if not exists rupture numeric not null default 0;
create or replace function public._ligne_rupture() returns trigger language plpgsql as $$
begin
  new.rupture := greatest(0, least(coalesce(new.rupture, 0), coalesce(new.quantite, 0) - coalesce(new.recu, 0)));
  return new;
end $$;
drop trigger if exists ligne_rupture on public.commande_lignes;
create trigger ligne_rupture before insert or update on public.commande_lignes for each row execute function public._ligne_rupture();

create or replace function public.corriger_reception(p_ligne bigint, p_total numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  li public.commande_lignes; c public.commandes; m record; d numeric; k numeric; deja numeric;
  r numeric; t numeric; cm numeric; manque boolean := false; n int := 0; v_statut text; v_ancien numeric;
begin
  if not public.est_gestion() then raise exception 'Réservé à la référente ou à la responsable'; end if;
  if p_total is null or p_total < 0 then raise exception 'Quantité invalide'; end if;
  select * into li from public.commande_lignes where id = p_ligne for update;
  if not found or li.article_id is null then raise exception 'Ligne de commande introuvable'; end if;
  select * into c from public.commandes where id = li.commande_id for update;
  v_ancien := li.recu;
  if p_total = li.recu then return jsonb_build_object('change', false); end if;
  if p_total > li.recu then
    return public.recevoir_commande(li.commande_id, jsonb_build_array(jsonb_build_object('ligne_id', li.id, 'quantite', p_total - li.recu, 'gratuit', 0)))
      || jsonb_build_object('change', true, 'ancien', v_ancien, 'nouveau', p_total);
  end if;
  d := li.recu - p_total;
  for m in select * from public.mouvements where commande_ligne_id = li.id and type = 'reception' and statut = 'ok' order by cree_le desc, id desc for update loop
    exit when d <= 1e-9;
    select coalesce(sum(-quantite), 0) into deja from public.mouvements where lie_a = m.id and type = 'annulation';
    k := least(d, (m.quantite - coalesce(m.gratuit, 0)) - deja);
    if k <= 1e-9 then continue; end if;
    r := public._stock(li.article_id, 0::smallint);
    if r < k - 1e-9 then manque := true; end if;
    t := public.stock_total(li.article_id);
    select cout_moyen into cm from public.articles where id = li.article_id for update;
    if t - k > 1e-9 then
      update public.articles set cout_moyen = greatest(0, round((t * coalesce(cm, 0) - k * coalesce(li.prix, 0)) / (t - k), 4)), modifie_le = now()
       where id = li.article_id;
    end if;
    update public.stocks set quantite = greatest(0, round(r - k, 4)), modifie_le = now()
     where article_id = li.article_id and emplacement = 0;
    insert into public.mouvements(type, lot, article_id, emplacement_de, quantite, gratuit, avant, apres, valeur, commande_id, commande_ligne_id, lie_a, motif)
    values ('annulation', m.lot, li.article_id, 0, -k, 0, r, greatest(0, round(r - k, 4)), -round(k * coalesce(li.prix, 0), 2), li.commande_id, li.id, m.id,
            'Correction de réception : ' || trim(to_char(p_total, 'FM999999990.##')) || ' reçu(s) au lieu de ' || trim(to_char(v_ancien, 'FM999999990.##')));
    d := d - k; n := n + 1;
  end loop;
  if d > 1e-9 then raise exception 'Correction impossible : les réceptions de cette ligne ne couvrent pas la quantité à retirer'; end if;
  update public.commande_lignes set recu = p_total where id = li.id;
  v_statut := public.statut_commande(li.commande_id);
  return jsonb_build_object('change', true, 'ancien', v_ancien, 'nouveau', p_total, 'statut', v_statut, 'reserve_insuffisante', manque);
end $$;
revoke all on function public.corriger_reception(bigint, numeric) from public, anon;
grant execute on function public.corriger_reception(bigint, numeric) to authenticated;

-- Annuler une réception : ne retire que ce qui n'a pas déjà été retiré par une correction
create or replace function public.annuler_reception(p_lot uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m record; li public.commande_lignes; r numeric; t numeric; cm numeric; q numeric; g numeric; deja numeric; tout numeric; v_cmd bigint; n int := 0; manque text := '';
begin
  if not public.est_gestion() then raise exception 'Réservé à la référente ou à la responsable'; end if;
  for m in select * from public.mouvements where lot = p_lot and type = 'reception' and statut = 'ok' for update loop
    select * into li from public.commande_lignes where id = m.commande_ligne_id for update;
    select coalesce(sum(-quantite), 0) into deja from public.mouvements where lie_a = m.id and type = 'annulation';
    g := coalesce(m.gratuit, 0); q := greatest(0, m.quantite - g - deja); tout := q + g; v_cmd := m.commande_id;
    r := public._stock(m.article_id, 0::smallint);
    if r < tout - 1e-9 then manque := manque || (select nom from public.articles where id = m.article_id) || ', '; end if;
    t := public.stock_total(m.article_id);
    select cout_moyen into cm from public.articles where id = m.article_id for update;
    if t - tout > 1e-9 then
      update public.articles set cout_moyen = greatest(0, round((t * coalesce(cm, 0) - q * coalesce(li.prix, 0)) / (t - tout), 4)), modifie_le = now()
       where id = m.article_id;
    end if;
    update public.stocks set quantite = greatest(0, round(r - tout, 4)), modifie_le = now()
     where article_id = m.article_id and emplacement = 0;
    if li.id is not null then
      update public.commande_lignes set recu = greatest(0, recu - q), gratuit = greatest(0, gratuit - g) where id = li.id;
    end if;
    update public.mouvements set statut = 'annule' where id = m.id;
    if tout > 0 then
      insert into public.mouvements(type, lot, article_id, emplacement_de, quantite, gratuit, avant, apres, valeur, commande_id, commande_ligne_id, lie_a, motif)
      values ('annulation', p_lot, m.article_id, 0, -tout, g, r, greatest(0, round(r - tout, 4)), -round(q * coalesce(li.prix, 0), 2), m.commande_id, m.commande_ligne_id, m.id, 'Annulation de réception');
    end if;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Réception introuvable ou déjà annulée'; end if;
  if v_cmd is not null then perform public.statut_commande(v_cmd); end if;
  return jsonb_build_object('lignes', n, 'reserve_insuffisante', nullif(rtrim(manque, ', '), ''));
end $$;

insert into public.parametres(cle, valeur) values ('schema_version', '"037"')
  on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();
